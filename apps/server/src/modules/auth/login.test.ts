import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CSRF_HEADER, CSRF_HEADER_VALUE, SESSION_COOKIE } from '@hd/shared';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app/index.js';
import { openAndMigrate, schema, type DbHandle } from '../../platform/db/index.js';
import { createCapturedLogger, type CapturedLogger } from '../../platform/logger/index.js';
import { AccountService } from './account-service.js';
import { LoginLimiter, BASE_LOCK_MS, FREE_ATTEMPTS, GLOBAL_MAX } from './login-limiter.js';
import { Argon2Hasher } from './providers/argon2-hasher.js';
import { SqliteAccountStore } from './providers/sqlite-account-store.js';
import { SqliteSessionStore } from './providers/sqlite-session-store.js';
import { createAuth, type AuthOptions } from './routes.js';
import { MAX_SESSION_DAYS, SessionService, TOUCH_INTERVAL_MS } from './session-service.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const PASSWORD = 'synthetic passphrase for tests';
const WRONG = 'another synthetic passphrase';
const DAY = 24 * 60 * 60 * 1000;
const IDLE_DAYS = 30;

let handle: DbHandle;
let app: FastifyInstance;
let captured: CapturedLogger;
let now: number;
let accounts: AccountService;

interface Setup extends Partial<Pick<AuthOptions, 'secureCookie'>> {
  withAccount?: boolean;
  trustProxy?: boolean;
}

async function start({ withAccount = true, trustProxy, secureCookie }: Setup = {}): Promise<void> {
  handle = openAndMigrate(':memory:', MIGRATIONS);
  accounts = new AccountService(
    new SqliteAccountStore(handle.db),
    new Argon2Hasher({ memory: 64, passes: 1, parallelism: 1 }),
  );
  if (withAccount) await accounts.createAccount(PASSWORD);
  const auth = createAuth({
    accounts,
    sessions: new SessionService(new SqliteSessionStore(handle.db), {
      idleDays: IDLE_DAYS,
      now: () => now,
    }),
    limiter: new LoginLimiter(() => now),
    ...(secureCookie === undefined ? {} : { secureCookie }),
  });
  captured = createCapturedLogger();
  app = await buildApp({
    version: '0.0.0-test',
    logger: captured.logger,
    ...(trustProxy === undefined ? {} : { trustProxy }),
    modules: [
      auth.module,
      (a) => {
        a.get('/api/secret', { preHandler: auth.requireSession }, () => ({ ok: true }));
        a.post('/api/open-write', () => ({ ok: true }));
      },
    ],
  });
}

const csrf = { [CSRF_HEADER]: CSRF_HEADER_VALUE };

const login = (
  password = PASSWORD,
  extra: { ip?: string; headers?: Record<string, string>; deviceLabel?: string } = {},
): Promise<LightMyRequestResponse> =>
  app.inject({
    method: 'POST',
    url: '/api/auth/login',
    headers: { ...csrf, ...extra.headers },
    remoteAddress: extra.ip ?? '10.0.0.1',
    payload: { password, ...(extra.deviceLabel ? { deviceLabel: extra.deviceLabel } : {}) },
  });

const setCookie = (res: LightMyRequestResponse): string => {
  const header = res.headers['set-cookie'];
  return Array.isArray(header) ? header[0]! : (header ?? '');
};

const cookieOf = (res: LightMyRequestResponse): string => setCookie(res).split(';')[0]!;
const tokenOf = (res: LightMyRequestResponse): string =>
  cookieOf(res).slice(SESSION_COOKIE.length + 1);

const get = (url: string, cookie?: string): Promise<LightMyRequestResponse> =>
  app.inject({ method: 'GET', url, ...(cookie ? { headers: { cookie } } : {}) });

beforeEach(() => {
  now = Date.UTC(2026, 0, 1);
});

afterEach(async () => {
  await app.close();
  handle.close();
});

describe('login', () => {
  it('opens a session with a hardened cookie', async () => {
    await start();
    const res = await login(PASSWORD, { deviceLabel: 'Tablet da sala' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      authenticated: true,
      session: { deviceLabel: 'Tablet da sala', expiresAt: now + IDLE_DAYS * DAY },
    });

    const cookie = setCookie(res);
    expect(cookie).toMatch(new RegExp(`^${SESSION_COOKIE}=[A-Za-z0-9_-]{43};`));
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain(`Max-Age=${IDLE_DAYS * 24 * 3600}`);
    expect(cookie).not.toContain('Secure'); // plain HTTP in the test
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('adds Secure when forced, and when the proxy says the request was HTTPS', async () => {
    await start({ secureCookie: true });
    expect(setCookie(await login())).toContain('Secure');
    await app.close();
    handle.close();

    await start({ trustProxy: true });
    const viaProxy = await login(PASSWORD, { headers: { 'x-forwarded-proto': 'https' } });
    expect(setCookie(viaProxy)).toContain('Secure');
    expect(setCookie(await login())).not.toContain('Secure');
  });

  it('stores only the hash of the token', async () => {
    await start();
    const token = tokenOf(await login());
    const rows = handle.db.select().from(schema.sessions).all();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id).toBe(createHash('sha256').update(token).digest('hex'));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('answers the same to a wrong password and to a missing account', async () => {
    await start();
    const wrong = await login(WRONG);
    await app.close();
    handle.close();
    await start({ withAccount: false });
    const noAccount = await login(WRONG);

    expect(wrong.statusCode).toBe(401);
    expect(noAccount.statusCode).toBe(401);
    expect(noAccount.json()).toEqual(wrong.json());
    expect(wrong.headers['set-cookie']).toBeUndefined();
  });

  it('rejects an invalid body', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: csrf,
      payload: { password: '' },
    });
    expect(res.statusCode).toBe(400);
  });
});

describe('CSRF', () => {
  it('refuses a state-changing request without the header', async () => {
    await start();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { password: PASSWORD },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
  });

  it('covers routes of any module, but not safe methods', async () => {
    await start();
    expect((await app.inject({ method: 'POST', url: '/api/open-write' })).statusCode).toBe(403);
    expect(
      (await app.inject({ method: 'POST', url: '/api/open-write', headers: csrf })).statusCode,
    ).toBe(200);
    expect((await get('/api/health')).statusCode).toBe(200);
  });

  it('refuses an Origin that is not the host, and accepts the same origin', async () => {
    await start();
    const cross = await login(PASSWORD, { headers: { origin: 'https://evil.example' } });
    expect(cross.statusCode).toBe(403);
    const same = await login(PASSWORD, {
      headers: { origin: 'http://localhost:3000', host: 'localhost:3000' },
    });
    expect(same.statusCode).toBe(200);
  });
});

describe('attempt limit', () => {
  it('locks the IP after repeated errors, even for the right password', async () => {
    await start();
    for (let i = 0; i < FREE_ATTEMPTS; i++) expect((await login(WRONG)).statusCode).toBe(401);

    const blocked = await login(PASSWORD);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(blocked.headers['retry-after'])).toBe(BASE_LOCK_MS / 1000);
    expect(blocked.headers['set-cookie']).toBeUndefined();

    // Another address is not affected.
    expect((await login(PASSWORD, { ip: '10.0.0.2' })).statusCode).toBe(200);
  });

  it('unlocks after the delay and doubles it on the next round', async () => {
    await start();
    for (let i = 0; i < FREE_ATTEMPTS; i++) await login(WRONG);
    now += BASE_LOCK_MS + 1;

    // One more wrong guess after the lock: the delay doubles.
    expect((await login(WRONG)).statusCode).toBe(401);
    const blocked = await login(PASSWORD);
    expect(blocked.statusCode).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBe((BASE_LOCK_MS * 2) / 1000);

    now += BASE_LOCK_MS * 2 + 1;
    expect((await login(PASSWORD)).statusCode).toBe(200);
  });

  it('forgives earlier typos after a successful login', async () => {
    await start();
    for (let i = 0; i < FREE_ATTEMPTS - 1; i++) await login(WRONG);
    expect((await login(PASSWORD)).statusCode).toBe(200);
    for (let i = 0; i < FREE_ATTEMPTS - 1; i++) expect((await login(WRONG)).statusCode).toBe(401);
  });

  it('counts parallel guesses before any of them finishes', async () => {
    await start();
    const results = await Promise.all(Array.from({ length: 12 }, () => login(WRONG)));
    const statuses = results.map((r) => r.statusCode);
    expect(statuses.filter((s) => s === 401)).toHaveLength(FREE_ATTEMPTS);
    expect(statuses.filter((s) => s === 429)).toHaveLength(12 - FREE_ATTEMPTS);
  });

  it('has a global limit against attackers that change address', async () => {
    await start();
    for (let i = 0; i < GLOBAL_MAX; i++) {
      expect((await login(WRONG, { ip: `10.1.${i}.1` })).statusCode).toBe(401);
    }
    const blocked = await login(PASSWORD, { ip: '10.9.9.9' });
    expect(blocked.statusCode).toBe(429);
    now += 11 * 60_000;
    expect((await login(PASSWORD, { ip: '10.9.9.9' })).statusCode).toBe(200);
  });
});

describe('session lifetime', () => {
  it('persists across requests and is renewed by use', async () => {
    await start();
    const cookie = cookieOf(await login());
    expect((await get('/api/secret', cookie)).statusCode).toBe(200);

    now += 20 * DAY;
    const me = await get('/api/auth/me', cookie);
    expect(me.statusCode).toBe(200);
    expect(me.json().session.expiresAt).toBe(now + IDLE_DAYS * DAY);
    expect(setCookie(me)).toContain(`${SESSION_COOKIE}=`); // cookie sent again

    now += 20 * DAY; // 40 days after login, but only 20 after the last use
    expect((await get('/api/secret', cookie)).statusCode).toBe(200);
  });

  it('does not write on every request', async () => {
    await start();
    const cookie = cookieOf(await login());
    now += TOUCH_INTERVAL_MS - 1000;
    const quick = await get('/api/auth/me', cookie);
    expect(quick.headers['set-cookie']).toBeUndefined();
    expect(handle.db.select().from(schema.sessions).get()!.lastSeen).toBe(
      now - (TOUCH_INTERVAL_MS - 1000),
    );
  });

  it('expires after the idle time and the row is gone', async () => {
    await start();
    const cookie = cookieOf(await login());
    now += IDLE_DAYS * DAY + 1;
    const res = await get('/api/secret', cookie);
    expect(res.statusCode).toBe(401);
    expect(handle.db.select().from(schema.sessions).all()).toHaveLength(0);
  });

  it('ends at the absolute limit even if used every day', async () => {
    await start();
    const cookie = cookieOf(await login());
    for (let d = 0; d < MAX_SESSION_DAYS; d += 10) {
      now += 10 * DAY;
      expect((await get('/api/secret', cookie)).statusCode).toBe(200);
    }
    now += 10 * DAY;
    expect((await get('/api/secret', cookie)).statusCode).toBe(401);
  });

  it('survives a clock that went back', async () => {
    await start();
    const cookie = cookieOf(await login());
    now -= 3 * DAY;
    expect((await get('/api/secret', cookie)).statusCode).toBe(200);
  });
});

describe('protected routes, logout', () => {
  it('refuses a request without session or with a forged token', async () => {
    await start();
    const none = await get('/api/secret');
    expect(none.statusCode).toBe(401);
    expect(none.json().error.code).toBe('UNAUTHORIZED');
    expect((await get('/api/secret', `${SESSION_COOKIE}=forged`)).statusCode).toBe(401);
    expect((await get('/api/auth/me')).statusCode).toBe(401);
  });

  it('logout invalidates the session and clears the cookie', async () => {
    await start();
    const cookie = cookieOf(await login());
    const out = await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { ...csrf, cookie },
    });
    expect(out.statusCode).toBe(204);
    expect(setCookie(out)).toContain('Max-Age=0');
    expect((await get('/api/secret', cookie)).statusCode).toBe(401);
    expect(handle.db.select().from(schema.sessions).all()).toHaveLength(0);
  });

  it('logout works without a session', async () => {
    await start();
    const out = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: csrf });
    expect(out.statusCode).toBe(204);
  });

  it('logout-all ends every login, including other devices', async () => {
    await start();
    const tablet = cookieOf(await login(PASSWORD, { deviceLabel: 'Tablet' }));
    const phone = cookieOf(await login(PASSWORD, { deviceLabel: 'Celular' }));
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/logout-all',
      headers: { ...csrf, cookie: phone },
    });
    expect(res.json()).toEqual({ sessionsClosed: 2 });
    expect((await get('/api/secret', tablet)).statusCode).toBe(401);
    expect((await get('/api/secret', phone)).statusCode).toBe(401);
  });

  it('logout-all needs a session', async () => {
    await start();
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout-all', headers: csrf });
    expect(res.statusCode).toBe(401);
  });

  it('a password reset ends the sessions', async () => {
    await start();
    const cookie = cookieOf(await login());
    await accounts.resetPassword('a brand new synthetic passphrase');
    expect((await get('/api/secret', cookie)).statusCode).toBe(401);
  });
});

describe('headers and logs', () => {
  it('sets the basic security headers', async () => {
    await start();
    const res = await get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('never logs the password, the token or the cookie', async () => {
    await start();
    const ok = await login(PASSWORD);
    const token = tokenOf(ok);
    await login(WRONG);
    await get('/api/secret', cookieOf(ok));
    await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { ...csrf, cookie: cookieOf(ok) },
    });

    const output = captured.lines().join('\n');
    expect(output.length).toBeGreaterThan(0);
    for (const secret of [PASSWORD, WRONG, token, SESSION_COOKIE]) {
      expect(output).not.toContain(secret);
    }
    expect(output).toContain('login failed');
  });
});
