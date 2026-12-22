import { fileURLToPath } from 'node:url';
import {
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  DEFAULT_SETTINGS,
  SESSION_COOKIE,
  type Settings,
} from '@hd/shared';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app/index.js';
import { openAndMigrate, schema, type DbHandle } from '../../platform/db/index.js';
import { WsHub, type HubSocket } from '../../platform/ws-hub/index.js';
import { AccountService } from '../auth/account-service.js';
import { Argon2Hasher } from '../auth/providers/argon2-hasher.js';
import { SqliteAccountStore } from '../auth/providers/sqlite-account-store.js';
import { SqliteSessionStore } from '../auth/providers/sqlite-session-store.js';
import { createAuth } from '../auth/routes.js';
import { SessionService } from '../auth/session-service.js';
import { settingsModule } from './routes.js';
import { SettingsService } from './settings-service.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const PASSWORD = 'synthetic passphrase for tests';

let handle: DbHandle;
let app: FastifyInstance;
let hub: WsHub;
let service: SettingsService;
let cookie: string;
let received: Array<{ type: string; payload: unknown }>;

const csrf = { [CSRF_HEADER]: CSRF_HEADER_VALUE };
const put = (payload: unknown, withSession = true) =>
  app.inject({
    method: 'PUT',
    url: '/api/settings',
    payload: payload as object,
    headers: { ...csrf, ...(withSession ? { cookie } : {}) },
  });
const get = (withSession = true) =>
  app.inject({ method: 'GET', url: '/api/settings', headers: withSession ? { cookie } : {} });

beforeEach(async () => {
  handle = openAndMigrate(':memory:', MIGRATIONS);
  const accounts = new AccountService(
    new SqliteAccountStore(handle.db),
    new Argon2Hasher({ memory: 64, passes: 1, parallelism: 1 }),
  );
  await accounts.createAccount(PASSWORD);
  const auth = createAuth({
    accounts,
    sessions: new SessionService(new SqliteSessionStore(handle.db), { idleDays: 30 }),
  });
  hub = new WsHub();
  service = new SettingsService(handle.db, {
    onChange: (s) => hub.broadcast('settings.updated', s),
  });
  app = await buildApp({
    version: '0.0.0-test',
    hub,
    modules: [auth.module, settingsModule(service, auth.requireSession)],
  });

  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/login',
    payload: { password: PASSWORD },
    headers: csrf,
  });
  const set = ([] as string[]).concat(login.headers['set-cookie'] ?? []);
  cookie = set.map((c) => c.split(';')[0]).find((c) => c?.startsWith(`${SESSION_COOKIE}=`))!;

  received = [];
  const tablet: HubSocket = {
    send: (data) => received.push(JSON.parse(data) as { type: string; payload: unknown }),
    close: () => undefined,
  };
  await hub.connect('tablet', tablet);
  received.length = 0; // drop the snapshot
});

afterEach(async () => {
  await app.close();
  handle.close();
});

describe('GET /api/settings', () => {
  it('requires a session', async () => {
    expect((await get(false)).statusCode).toBe(401);
  });

  it('returns the defaults, with no location, on a fresh database', async () => {
    const res = await get();
    expect(res.statusCode).toBe(200);
    const body = res.json<Settings>();
    expect(body).toEqual(DEFAULT_SETTINGS);
    expect(body.weather).toEqual({ city: null, latitude: null, longitude: null });
    expect(body.pc).toMatchObject({ cpuTempLimitC: 90, gpuTempLimitC: 83 });
  });

  it('never exposes the password hash or any key outside the settings', async () => {
    handle.db.insert(schema.settings).values({ key: 'zz.unrelated', value: '"x"' }).run();
    const hashRow = handle.db.select().from(schema.settings).all();
    expect(hashRow.some((r) => r.key === 'auth.password_hash')).toBe(true);

    const text = (await get()).body;
    expect(text).not.toContain('argon2');
    expect(text).not.toContain('password');
    expect(text).not.toContain('zz.unrelated');
    expect(Object.keys(JSON.parse(text) as object).sort()).toEqual([
      'idle',
      'intervals',
      'pc',
      'weather',
    ]);
  });

  it('falls back to the default when a stored value is corrupted', async () => {
    handle.db.insert(schema.settings).values({ key: 'pc.cpuTempLimitC', value: '9999' }).run();
    handle.db.insert(schema.settings).values({ key: 'pc.gpuTempLimitC', value: '{oops' }).run();
    expect((await get()).json<Settings>().pc).toMatchObject({
      cpuTempLimitC: 90,
      gpuTempLimitC: 83,
    });
  });
});

describe('PUT /api/settings', () => {
  it('requires a session', async () => {
    expect((await put({ pc: { cpuTempLimitC: 85 } }, false)).statusCode).toBe(401);
  });

  it('requires the CSRF header', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      payload: { pc: { cpuTempLimitC: 85 } },
      headers: { cookie },
    });
    expect(res.statusCode).toBe(403);
  });

  it('saves a subset, keeps the rest and returns every setting', async () => {
    const res = await put({
      weather: { city: 'Curitiba', latitude: -25.43, longitude: -49.27 },
      pc: { cpuTempLimitC: 85 },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json<Settings>();
    expect(body.weather).toEqual({ city: 'Curitiba', latitude: -25.43, longitude: -49.27 });
    expect(body.pc).toEqual({ cpuTempLimitC: 85, gpuTempLimitC: 83, alarmSound: false });
    expect(body.idle).toEqual(DEFAULT_SETTINGS.idle);
    expect((await get()).json<Settings>()).toEqual(body);
  });

  it('clears the location when both coordinates are null', async () => {
    await put({ weather: { city: 'Curitiba', latitude: -25.43, longitude: -49.27 } });
    const res = await put({ weather: { city: null, latitude: null, longitude: null } });
    expect(res.statusCode).toBe(200);
    expect(service.get().weather).toEqual(DEFAULT_SETTINGS.weather);
  });

  it('a partial update keeps the values saved before', async () => {
    await put({ pc: { cpuTempLimitC: 85, alarmSound: true } });
    await put({ pc: { gpuTempLimitC: 78 } });
    expect(service.get().pc).toEqual({ cpuTempLimitC: 85, gpuTempLimitC: 78, alarmSound: true });
  });

  it('makes the new limit visible to the server on the next read', async () => {
    await put({ pc: { gpuTempLimitC: 78 } });
    expect(service.get().pc.gpuTempLimitC).toBe(78);
  });

  it.each([
    ['temperature out of range', { pc: { cpuTempLimitC: 500 } }],
    ['temperature with the wrong type', { pc: { cpuTempLimitC: 'hot' } }],
    ['empty city', { weather: { city: '   ' } }],
    ['latitude without longitude', { weather: { latitude: 10 } }],
    ['only one null coordinate', { weather: { latitude: null, longitude: 10 } }],
    ['latitude out of range', { weather: { latitude: 120, longitude: 0 } }],
    ['interval too short', { intervals: { weatherSeconds: 1 } }],
    ['non-integer idle time', { idle: { timeoutSeconds: 60.5 } }],
    ['alarm that is not a boolean', { pc: { alarmSound: 'yes' } }],
    ['unknown group', { auth: { password_hash: 'x' } }],
    ['unknown key', { pc: { fanSpeed: 1 } }],
  ])('refuses %s and stores nothing', async (_name, body) => {
    const res = await put(body);
    expect(res.statusCode).toBe(400);
    expect(res.json<{ error: { code: string } }>().error.code).toBe('VALIDATION_ERROR');
    expect(service.get()).toEqual(DEFAULT_SETTINGS);
    expect(received).toHaveLength(0);
  });

  it('cannot overwrite the password hash', async () => {
    const before = handle.db.select().from(schema.settings).all();
    await put({ auth: { password_hash: 'x' } });
    await put({ 'auth.password_hash': 'x' });
    expect(handle.db.select().from(schema.settings).all()).toEqual(before);
  });

  it('broadcasts the change to connected tablets', async () => {
    await put({ idle: { timeoutSeconds: 120 } });
    expect(received).toHaveLength(1);
    expect(received[0]?.type).toBe('settings.updated');
    expect((received[0]?.payload as Settings).idle.timeoutSeconds).toBe(120);
  });
});
