import type { AddressInfo } from 'node:net';
import { WS_CLOSE } from '@hd/shared';
import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { buildApp } from '../../app/index.js';
import { type HubClient, WsHub, type WsHubOptions } from './index.js';

const open: WebSocket[] = [];
let app: FastifyInstance | undefined;

afterEach(async () => {
  for (const ws of open.splice(0)) ws.terminate();
  await app?.close();
  app = undefined;
});

async function start(options: WsHubOptions = {}) {
  const hub = new WsHub(options);
  app = await buildApp({ version: 't', hub, wsAuth: { tablet: () => {}, agent: () => {} } });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = app.server.address() as AddressInfo;
  return { hub, url: `ws://127.0.0.1:${port}/ws` };
}

type Msg = { type: string; payload: unknown; ts: number };

/** Connects and collects every message from the first frame on. */
function connect(url: string) {
  const ws = new WebSocket(url);
  open.push(ws);
  const inbox: Msg[] = [];
  const waiters: Array<() => void> = [];
  ws.on('message', (d) => {
    inbox.push(JSON.parse(d.toString()) as Msg);
    waiters.splice(0).forEach((w) => w());
  });
  const closed = new Promise<{ code: number }>((resolve) =>
    ws.on('close', (code) => resolve({ code })),
  );
  const next = async (type?: string): Promise<Msg> => {
    for (;;) {
      const i = inbox.findIndex((m) => type === undefined || m.type === type);
      if (i >= 0) return inbox.splice(i, 1)[0]!;
      await new Promise<void>((r) => waiters.push(r));
    }
  };
  const opened = new Promise<void>((r) => ws.on('open', () => r()));
  return { ws, inbox, next, closed, opened };
}

const send = (ws: WebSocket, type: string, payload: unknown = {}) =>
  ws.send(JSON.stringify({ type, payload, ts: Date.now() }));
const until = async (cond: () => boolean) => {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(cond()).toBe(true);
};

describe('ws hub over a real socket', () => {
  it('sends the snapshot as soon as a tablet connects', async () => {
    const { url } = await start({ snapshot: () => ({ tasks: [{ id: 't1' }] }) });
    const c = connect(url);
    const msg = await c.next('snapshot');
    expect(msg.payload).toEqual({ tasks: [{ id: 't1' }] });
    expect(typeof msg.ts).toBe('number');
  });

  it('does not send a snapshot to the agent', async () => {
    const { hub, url } = await start({ snapshot: () => ({ a: 1 }) });
    const c = connect(`${url}/agent`);
    await c.opened;
    await until(() => hub.clients('agent').length === 1);
    send(c.ws, 'ping');
    expect((await c.next()).type).toBe('pong');
  });

  it('broadcasts a module update to every tablet, not to the agent', async () => {
    const { hub, url } = await start();
    const a = connect(url);
    const b = connect(url);
    const agent = connect(`${url}/agent`);
    await Promise.all([a.next('snapshot'), b.next('snapshot'), agent.opened]);
    await until(() => hub.size === 3);

    expect(hub.broadcast('player.updated', { items: [] })).toBe(2);
    expect((await a.next('player.updated')).payload).toEqual({ items: [] });
    expect((await b.next('player.updated')).type).toBe('player.updated');
    expect(agent.inbox).toHaveLength(0);
  });

  it('sends a notice only to the client that asked', async () => {
    const { hub, url } = await start();
    const a = connect(url);
    const b = connect(url);
    await Promise.all([a.next('snapshot'), b.next('snapshot')]);
    const [first] = hub.clients('tablet');
    expect(hub.notify(first!, { level: 'error', text: 'Falhou' })).toBe(true);
    await until(() => a.inbox.length + b.inbox.length === 1);
    hub.disconnect(first!);
    expect(hub.notify(first!, { level: 'error', text: 'Falhou' })).toBe(false);
  });

  it('sends pc.metrics only to tablets that have the pc screen open', async () => {
    const { hub, url } = await start();
    const onPc = connect(url);
    const onHome = connect(url);
    await Promise.all([onPc.next('snapshot'), onHome.next('snapshot')]);
    send(onPc.ws, 'view.changed', { view: 'pc' });
    send(onHome.ws, 'view.changed', { view: 'home' });
    await until(() => hub.clients('tablet').every((c) => c.view !== null));

    expect(hub.broadcast('pc.metrics', { cpu: 10 })).toBe(1);
    expect((await onPc.next('pc.metrics')).payload).toEqual({ cpu: 10 });
    expect(onHome.inbox).toHaveLength(0);
    expect(hub.broadcast('pc.status', { online: true })).toBe(2);
  });

  it('answers ping with pong and pings quiet clients', async () => {
    const { hub, url } = await start();
    const c = connect(url);
    await c.next('snapshot');
    send(c.ws, 'ping');
    expect((await c.next('pong')).payload).toEqual({});
    hub.sweep();
    expect((await c.next('ping')).type).toBe('ping');
  });

  it('removes a client that stays silent past the timeout', async () => {
    let now = 1_000;
    const { hub, url } = await start({ now: () => now, pingTimeoutMs: 100 });
    const c = connect(url);
    await c.next('snapshot');
    now += 500;
    hub.sweep();
    expect((await c.closed).code).toBe(WS_CLOSE.pingTimeout);
    expect(hub.size).toBe(0);
  });

  it('closes the connection on a message outside the schema, keeping the server up', async () => {
    const logs: object[] = [];
    const { hub, url } = await start({
      logger: { info: () => undefined, warn: (o) => logs.push(o) },
    });
    const bad = connect(url);
    const good = connect(url);
    await Promise.all([bad.next('snapshot'), good.next('snapshot')]);

    bad.ws.send(
      JSON.stringify({ type: 'task.add', payload: { title: 'SEGREDO', extra: 1, n: 1 }, ts: 'x' }),
    );
    expect((await bad.closed).code).toBe(WS_CLOSE.invalidMessage);
    await until(() => hub.size === 1);

    expect(JSON.stringify(logs)).not.toContain('SEGREDO');
    expect(logs[0]).toMatchObject({ reason: 'invalid', type: 'task.add' });

    send(good.ws, 'ping');
    expect((await good.next('pong')).type).toBe('pong');
  });

  it('refuses text that is not JSON and oversized messages', async () => {
    const { url } = await start();
    const a = connect(url);
    await a.next('snapshot');
    a.ws.send('hello');
    expect((await a.closed).code).toBe(WS_CLOSE.invalidMessage);

    const b = connect(url);
    await b.next('snapshot');
    b.ws.send('x'.repeat(200 * 1024));
    // ws answers 1009 (message too big); some stacks only surface 1006 on the client.
    expect([1009, 1006]).toContain((await b.closed).code);
  });

  it('passes valid commands to the injected handler', async () => {
    const seen: Array<[HubClient['kind'], string]> = [];
    const { url } = await start({ onMessage: (c, m) => void seen.push([c.kind, m.type]) });
    const c = connect(url);
    await c.next('snapshot');
    send(c.ws, 'task.toggle', { id: 't1', done: true });
    await until(() => seen.length === 1);
    expect(seen[0]).toEqual(['tablet', 'task.toggle']);
  });

  it('forgets a client that disconnects', async () => {
    const { hub, url } = await start();
    const c = connect(url);
    await c.next('snapshot');
    expect(hub.size).toBe(1);
    c.ws.close();
    await until(() => hub.size === 0);
    expect(hub.broadcast('player.updated', {})).toBe(0);
  });

  it('closes a client whose snapshot fails', async () => {
    const { hub, url } = await start({
      snapshot: () => {
        throw new Error('boom');
      },
      logger: { info: () => undefined, warn: () => undefined },
    });
    const c = connect(url);
    expect((await c.closed).code).toBe(1011);
    expect(hub.size).toBe(0);
  });
});
