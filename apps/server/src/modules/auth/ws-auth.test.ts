import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { SESSION_COOKIE } from '@hd/shared';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../../app/index.js';
import { openAndMigrate, schema, type DbHandle } from '../../platform/db/index.js';
import { createCapturedLogger, type CapturedLogger } from '../../platform/logger/index.js';
import { AgentTokenService } from './agent-token-service.js';
import { NetworkMatcher } from './networks.js';
import { SqliteAgentTokenStore } from './providers/sqlite-agent-token-store.js';
import { SqliteSessionStore } from './providers/sqlite-session-store.js';
import { SessionService } from './session-service.js';
import { createWsGuards } from './ws-auth.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));

let handle: DbHandle;
let app: FastifyInstance;
let captured: CapturedLogger;
let sessions: SessionService;
let agentTokens: AgentTokenService;
let port: number;
const sockets: WebSocket[] = [];

async function start(agentNetworks: string[] = ['127.0.0.0/8']): Promise<void> {
  handle = openAndMigrate(':memory:', MIGRATIONS);
  sessions = new SessionService(new SqliteSessionStore(handle.db), { idleDays: 30 });
  agentTokens = new AgentTokenService(new SqliteAgentTokenStore(handle.db));
  captured = createCapturedLogger();
  app = await buildApp({
    version: '0.0.0-test',
    logger: captured.logger,
    wsAuth: createWsGuards({ sessions, agentTokens, agentNetworks }),
  });
  await app.listen({ port: 0, host: '127.0.0.1' });
  port = (app.server.address() as AddressInfo).port;
}

type Outcome = { opened: true } | { opened: false; status: number; body: string };

/** Tries to open a socket; resolves with the HTTP answer when the upgrade is refused. */
function attempt(path: string, headers: Record<string, string> = {}): Promise<Outcome> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, { headers });
    sockets.push(ws);
    ws.on('open', () => resolve({ opened: true }));
    ws.on('unexpected-response', (_req, res) => {
      let body = '';
      res.on('data', (chunk: Buffer) => (body += chunk.toString()));
      res.on('end', () => resolve({ opened: false, status: res.statusCode ?? 0, body }));
    });
    ws.on('error', () => undefined);
  });
}

const cookie = (token: string) => ({ cookie: `${SESSION_COOKIE}=${token}` });
const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

beforeEach(() => start());
afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  await app.close();
  handle.close();
});

describe('/ws (tablet and web)', () => {
  it('refuses a connection without a session with 401', async () => {
    const out = await attempt('/ws');
    expect(out).toMatchObject({ opened: false, status: 401 });
    expect(JSON.parse((out as { body: string }).body)).toMatchObject({
      error: { code: 'UNAUTHORIZED' },
    });
  });

  it('refuses an unknown session token', async () => {
    expect(await attempt('/ws', cookie('not-a-real-token'))).toMatchObject({ status: 401 });
  });

  it('refuses a revoked session', async () => {
    const { token } = sessions.create('Tablet');
    sessions.revokeAll();
    expect(await attempt('/ws', cookie(token))).toMatchObject({ status: 401 });
  });

  it('connects with a valid session', async () => {
    const { token } = sessions.create('Tablet');
    expect(await attempt('/ws', cookie(token))).toEqual({ opened: true });
  });

  it('accepts the same-site origin and refuses a foreign one, even with a valid session', async () => {
    const { token } = sessions.create('Tablet');
    expect(await attempt('/ws', { ...cookie(token), origin: `http://127.0.0.1:${port}` })).toEqual({
      opened: true,
    });
    expect(
      await attempt('/ws', { ...cookie(token), origin: 'https://evil.example' }),
    ).toMatchObject({
      opened: false,
      status: 403,
    });
    expect(await attempt('/ws', { ...cookie(token), origin: 'null' })).toMatchObject({
      status: 403,
    });
  });

  it('does not let the session token reach /ws/agent, nor the agent token reach /ws', async () => {
    const { token } = sessions.create('Tablet');
    const agent = agentTokens.create();
    expect(await attempt('/ws/agent', cookie(token))).toMatchObject({ status: 401 });
    expect(await attempt('/ws', cookie(agent))).toMatchObject({ status: 401 });
    expect(await attempt('/ws', bearer(agent))).toMatchObject({ status: 401 });
  });

  it('ignores ?kind=agent: the endpoint fixes the kind', async () => {
    const { token } = sessions.create('Tablet');
    expect(await attempt('/ws?kind=agent', {})).toMatchObject({ status: 401 });
    expect(await attempt('/ws?kind=agent', cookie(token))).toEqual({ opened: true });
  });
});

describe('/ws/agent (PC agent)', () => {
  it('refuses without a token with 401', async () => {
    expect(await attempt('/ws/agent')).toMatchObject({ opened: false, status: 401 });
  });

  it('refuses a wrong token, a malformed header and a token before any was created', async () => {
    expect(await attempt('/ws/agent', bearer('whatever'))).toMatchObject({ status: 401 });
    const token = agentTokens.create();
    expect(await attempt('/ws/agent', bearer(`${token}x`))).toMatchObject({ status: 401 });
    expect(await attempt('/ws/agent', { authorization: token })).toMatchObject({ status: 401 });
    expect(await attempt('/ws/agent', { authorization: `Basic ${token}` })).toMatchObject({
      status: 401,
    });
  });

  it('connects with the right token from an allowed network', async () => {
    const token = agentTokens.create();
    expect(await attempt('/ws/agent', bearer(token))).toEqual({ opened: true });
  });

  it('stops accepting the old token after rotation', async () => {
    const old = agentTokens.create();
    const next = agentTokens.create();
    expect(await attempt('/ws/agent', bearer(old))).toMatchObject({ status: 401 });
    expect(await attempt('/ws/agent', bearer(next))).toEqual({ opened: true });
  });

  it('refuses a right token coming from outside the allowed networks with 403', async () => {
    await app.close();
    handle.close();
    await start(['100.64.0.0/10']);
    const token = agentTokens.create();
    expect(await attempt('/ws/agent', bearer(token))).toMatchObject({ opened: false, status: 403 });
  });
});

describe('secrets', () => {
  it('never writes a session token, a cookie or an agent token to the log', async () => {
    const { token: sessionToken } = sessions.create('Tablet');
    const agentToken = agentTokens.create();
    await attempt('/ws', cookie('wrong-session-token-value'));
    await attempt('/ws', cookie(sessionToken));
    await attempt('/ws/agent', bearer('wrong-agent-token-value'));
    await attempt('/ws/agent', bearer(agentToken));
    const log = captured.lines().join('\n');
    for (const secret of [
      sessionToken,
      agentToken,
      'wrong-session-token-value',
      'wrong-agent-token-value',
    ]) {
      expect(log).not.toContain(secret);
    }
    expect(log.length).toBeGreaterThan(10);
  });

  it('keeps only the hash of the agent token', () => {
    const token = agentTokens.create();
    const stored = handle.db.select().from(schema.agentTokens).all();
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(stored).toHaveLength(1);
  });
});

describe('NetworkMatcher', () => {
  const tailscale = new NetworkMatcher(['100.64.0.0/10', 'fd7a:115c:a1e0::/48']);

  it('matches the Tailscale ranges, including IPv4 mapped on IPv6', () => {
    expect(tailscale.contains('100.101.102.103')).toBe(true);
    expect(tailscale.contains('::ffff:100.101.102.103')).toBe(true);
    expect(tailscale.contains('fd7a:115c:a1e0:ab12::1')).toBe(true);
  });

  it('rejects everything else', () => {
    for (const ip of ['100.128.0.1', '10.0.0.1', '127.0.0.1', '8.8.8.8', '::1', 'garbage', '']) {
      expect(tailscale.contains(ip)).toBe(false);
    }
  });

  it('throws on a malformed range', () => {
    expect(() => new NetworkMatcher(['100.64.0.0/40'])).toThrow();
    expect(() => new NetworkMatcher(['nope'])).toThrow();
  });
});
