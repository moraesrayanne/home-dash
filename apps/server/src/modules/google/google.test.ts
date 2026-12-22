import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  GOOGLE_START_PATH,
  type GoogleStatus,
  SESSION_COOKIE,
} from '@hd/shared';
import type { FastifyInstance } from 'fastify';
import { HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../../app/index.js';
import { NotConfiguredError } from '../../core/index.js';
import { createAesGcmCipher } from '../../platform/crypto/index.js';
import { createCredentialStore, openAndMigrate, type DbHandle } from '../../platform/db/index.js';
import { createCapturedLogger, type CapturedLogger } from '../../platform/logger/index.js';
import { createFakeGoogle, mswServer } from '../../test/google-server.js';
import {
  AccountService,
  Argon2Hasher,
  createAuth,
  SessionService,
  SqliteAccountStore,
  SqliteSessionStore,
} from '../auth/index.js';
import { GoogleConnection, GoogleReauthRequiredError } from './google-connection.js';
import {
  GOOGLE_AUTHORIZATION_URL,
  GOOGLE_CALLBACK_PATH,
  GOOGLE_SCOPES,
  GoogleOAuthClient,
  GoogleOAuthError,
} from './google-oauth-client.js';
import { FLOW_TTL_MS } from './pending-flows.js';
import { FLOW_COOKIE, googleModule } from './routes.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const PUBLIC_URL = 'http://localhost:5173';
const HOST = 'localhost:5173';
const CLIENT = {
  clientId: 'synthetic-client-id',
  clientSecret: 'SECRET-client',
  publicUrl: PUBLIC_URL,
};
const HOUR = 60 * 60_000;
const csrf = { [CSRF_HEADER]: CSRF_HEADER_VALUE };

let handle: DbHandle;
let app: FastifyInstance;
let google: ReturnType<typeof createFakeGoogle>;
let connection: GoogleConnection;
let sessions: SessionService;
let log: CapturedLogger;
let changes: GoogleStatus[];
let cookie: string;
let now: number;
/** Everything the browser received: addresses, headers and bodies. */
let seenByBrowser: string[];

const newConnection = (client = CLIENT, key = 7) =>
  new GoogleConnection({
    setup: {
      client: new GoogleOAuthClient(client),
      credentials: createCredentialStore(handle.db, createAesGcmCipher(Buffer.alloc(32, key))),
    },
    logger: log.logger,
    onChange: (status) => changes.push(status),
    now: () => now,
  });

async function buildWith(target: GoogleConnection): Promise<FastifyInstance> {
  const accounts = new AccountService(
    new SqliteAccountStore(handle.db),
    new Argon2Hasher({ memory: 64, passes: 1, parallelism: 1 }),
  );
  const auth = createAuth({ accounts, sessions });
  const built = await buildApp({
    version: '0.0.0-test',
    logger: log.logger,
    modules: [
      auth.module,
      googleModule(target, {
        requireSession: auth.requireSession,
        isSessionActive: (id) => sessions.isActive(id),
        now: () => now,
      }),
    ],
  });
  built.addHook('onSend', (_request, reply, payload, done) => {
    seenByBrowser.push(JSON.stringify(reply.getHeaders()), String(payload));
    done(null, payload);
  });
  return built;
}

const cookiesOf = (headers: Record<string, unknown>) =>
  ([] as string[]).concat((headers['set-cookie'] as string | string[] | undefined) ?? []);

/** Opens the first page and returns what Google and the browser receive. */
async function start(headers: Record<string, string> = {}) {
  const response = await app.inject({
    method: 'GET',
    url: GOOGLE_START_PATH,
    headers: { host: HOST, cookie, ...headers },
  });
  const location = String(response.headers.location);
  const flow = cookiesOf(response.headers).find((c) => c.startsWith(`${FLOW_COOKIE}=`));
  const params = location.startsWith('https:')
    ? new URL(location).searchParams
    : new URLSearchParams();
  return {
    response,
    location,
    params,
    state: params.get('state') ?? '',
    flowCookie: flow?.split(';')[0] ?? '',
    flowAttributes: flow ?? '',
  };
}

/** The return from Google. Like a browser, it does not carry the Strict session cookie. */
async function comeBack(query: Record<string, string>, flowCookie: string) {
  const response = await app.inject({
    method: 'GET',
    url: `${GOOGLE_CALLBACK_PATH}?${new URLSearchParams(query)}`,
    headers: { host: HOST, cookie: flowCookie },
  });
  expect(response.statusCode).toBe(303);
  return String(response.headers.location);
}

async function connect(): Promise<string> {
  const { state, flowCookie } = await start();
  return comeBack({ state, code: 'SECRET-code' }, flowCookie);
}

const disconnect = (headers: Record<string, string> = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/connect/google/disconnect',
    headers: { ...csrf, cookie, ...headers },
  });

const refreshes = () =>
  google.token.mock.calls.filter(([form]) => form.get('grant_type') === 'refresh_token');

beforeAll(() => mswServer.listen({ onUnhandledFrame: 'error' }));
afterAll(() => mswServer.close());

beforeEach(async () => {
  now = Date.now();
  handle = openAndMigrate(':memory:', MIGRATIONS);
  log = createCapturedLogger();
  changes = [];
  seenByBrowser = [];
  google = createFakeGoogle();
  sessions = new SessionService(new SqliteSessionStore(handle.db), { idleDays: 30 });
  connection = newConnection();
  app = await buildWith(connection);
  cookie = `${SESSION_COOKIE}=${sessions.create('test').token}`;
});
afterEach(async () => {
  await app.close();
  handle.close();
  mswServer.resetHandlers();
});

describe('connecting', () => {
  it('sends the browser to Google with state, PKCE, offline access and the exact scopes', async () => {
    const { response, location, params, flowAttributes } = await start();
    expect(response.statusCode).toBe(303);
    expect(location.startsWith(`${GOOGLE_AUTHORIZATION_URL}?`)).toBe(true);
    expect(Object.fromEntries(params)).toEqual({
      client_id: CLIENT.clientId,
      redirect_uri: `${PUBLIC_URL}/api/connect/google/callback`,
      response_type: 'code',
      scope:
        'https://www.googleapis.com/auth/calendar.events.readonly ' +
        'https://www.googleapis.com/auth/calendar.calendarlist.readonly ' +
        'https://www.googleapis.com/auth/tasks',
      state: expect.stringMatching(/^[\w-]{43}$/),
      code_challenge: expect.stringMatching(/^[\w-]{43}$/),
      code_challenge_method: 'S256',
      access_type: 'offline',
      prompt: 'consent',
    });
    expect(flowAttributes).toContain('HttpOnly; SameSite=Lax');
    expect(flowAttributes).toContain('Path=/api/connect/google');
    expect(flowAttributes).not.toContain('Secure');
  });

  it('exchanges the code, keeps the refresh token encrypted and the access token in memory', async () => {
    const { state, flowCookie, params } = await start();
    expect(await comeBack({ state, code: 'SECRET-code' }, flowCookie)).toBe('/conexoes');

    const form = google.token.mock.calls[0]![0];
    expect(Object.fromEntries(form)).toEqual({
      grant_type: 'authorization_code',
      code: 'SECRET-code',
      code_verifier: expect.stringMatching(/^[\w-]{43}$/),
      redirect_uri: `${PUBLIC_URL}/api/connect/google/callback`,
      client_id: CLIENT.clientId,
      client_secret: CLIENT.clientSecret,
    });
    expect(createHash('sha256').update(form.get('code_verifier')!).digest('base64url')).toBe(
      params.get('code_challenge'),
    );

    expect(changes).toEqual(['connected']);
    expect(await connection.getAccessToken()).toBe('SECRET-access-1');
    expect(google.token).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(handle.sqlite.prepare('SELECT * FROM credentials').all())).not.toContain(
      'SECRET',
    );
    const stored = createCredentialStore(handle.db, createAesGcmCipher(Buffer.alloc(32, 7))).get(
      'google',
    );
    expect(stored).toMatchObject({ accessToken: '', refreshToken: 'SECRET-refresh-1' });
  });

  it('never takes the return address from the request', async () => {
    const { params } = await start({ 'x-forwarded-host': 'evil.example', origin: 'http://evil' });
    expect(params.get('redirect_uri')).toBe(`${PUBLIC_URL}/api/connect/google/callback`);
    const other = await start({ host: 'evil.example' });
    expect(other.location).toBe('/conexoes?google=wrong_address');
  });

  it('asks for the login without a session, and marks the cookie Secure over HTTPS', async () => {
    const anonymous = await start({ cookie: '' });
    expect(anonymous.location).toBe('/conexoes');
    expect(anonymous.flowCookie).toBe('');

    await app.close();
    app = await buildWith(newConnection({ ...CLIENT, publicUrl: 'https://panel.example.com' }));
    const secure = await start({ host: 'panel.example.com' });
    expect(secure.flowAttributes).toContain('; Secure');
  });

  it('tells a refusal, and nothing changes', async () => {
    const { state, flowCookie } = await start();
    const page = await comeBack({ state, error: 'access_denied' }, flowCookie);
    expect(page).toBe('/conexoes?google=denied');
    expect(google.token).not.toHaveBeenCalled();
    expect(connection.status()).toBe('disconnected');
  });

  it('refuses a state that is wrong, missing, repeated, late or from another browser', async () => {
    const invalid = '/conexoes?google=invalid_return';
    const code = 'SECRET-code';

    const wrong = await start();
    expect(await comeBack({ state: 'other', code }, wrong.flowCookie)).toBe(invalid);
    expect(await comeBack({ code }, wrong.flowCookie)).toBe(invalid);

    const elsewhere = await start();
    expect(await comeBack({ state: elsewhere.state, code }, '')).toBe(invalid);
    const stolen = await start();
    expect(await comeBack({ state: stolen.state, code }, wrong.flowCookie)).toBe(invalid);
    // Used up by the attempt above.
    expect(await comeBack({ state: stolen.state, code }, stolen.flowCookie)).toBe(invalid);

    const late = await start();
    now += FLOW_TTL_MS;
    expect(await comeBack({ state: late.state, code }, late.flowCookie)).toBe(invalid);
    expect(google.token).not.toHaveBeenCalled();

    const good = await start();
    expect(await comeBack({ state: good.state, code }, good.flowCookie)).toBe('/conexoes');
    expect(await comeBack({ state: good.state, code }, good.flowCookie)).toBe(invalid);
    expect(google.token).toHaveBeenCalledTimes(1);
    expect(connection.status()).toBe('connected');
  });

  it('refuses the return when the login that started it has ended', async () => {
    const { state, flowCookie } = await start();
    sessions.revokeAll();
    const page = await comeBack({ state, code: 'SECRET-code' }, flowCookie);
    expect(page).toBe('/conexoes?google=invalid_return');
    expect(google.token).not.toHaveBeenCalled();
  });

  it('says which permissions are missing and gives the partial access back', async () => {
    google.scope = GOOGLE_SCOPES.calendar_events;
    expect(await connect()).toBe(
      '/conexoes?google=missing_permissions&missing=calendar_list.tasks',
    );
    expect(connection.status()).toBe('disconnected');
    expect(google.revoke).toHaveBeenCalledTimes(1);
  });

  it('keeps a live connection when a new attempt goes wrong', async () => {
    await connect();
    google.scope = GOOGLE_SCOPES.tasks;
    expect(await connect()).toContain('missing_permissions');
    expect(google.revoke).not.toHaveBeenCalled();
    google.token.mockImplementationOnce(google.error('invalid_grant'));
    expect(await connect()).toBe('/conexoes?google=failed');
    expect(connection.status()).toBe('connected');
  });

  it.each([
    ['wrong credentials', () => google.error('invalid_client', 401)(), 'bad_credentials'],
    ['no network', () => HttpResponse.error(), 'failed'],
    ['an answer that is not JSON', () => new HttpResponse('SECRET-html'), 'failed'],
    ['no refresh token', () => google.grant(), 'failed'],
  ])('ends on the page with %s', async (_name, answer, code) => {
    google.token.mockImplementationOnce(answer);
    expect(await connect()).toBe(`/conexoes?google=${code}`);
    expect(connection.status()).toBe('disconnected');
  });
});

describe('access token', () => {
  beforeEach(async () => {
    await connect();
    changes = [];
  });

  it('is renewed by itself when it is about to expire', async () => {
    now += HOUR;
    expect(await connection.getAccessToken()).toBe('SECRET-access-2');
    expect(await connection.getAccessToken()).toBe('SECRET-access-2');
    expect(refreshes()).toHaveLength(1);
    expect(Object.fromEntries(refreshes()[0]![0])).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'SECRET-refresh-1',
      client_id: CLIENT.clientId,
      client_secret: CLIENT.clientSecret,
    });
    expect(changes).toEqual([]);
  });

  it('survives a restart of the server', async () => {
    const restarted = newConnection();
    expect(restarted.status()).toBe('connected');
    expect(await restarted.getAccessToken()).toBe('SECRET-access-2');
  });

  it('shares one renewal between simultaneous calls', async () => {
    now += HOUR;
    const tokens = await Promise.all([1, 2, 3].map(() => connection.getAccessToken()));
    expect(new Set(tokens)).toEqual(new Set(['SECRET-access-2']));
    expect(refreshes()).toHaveLength(1);
  });

  it('is renewed early when an API refuses it, but only if it is still the current one', async () => {
    connection.discardAccessToken('an older one');
    expect(await connection.getAccessToken()).toBe('SECRET-access-1');
    connection.discardAccessToken('SECRET-access-1');
    expect(await connection.getAccessToken()).toBe('SECRET-access-2');
  });

  it('uses a new refresh token when Google sends one', async () => {
    now += HOUR;
    google.token.mockImplementationOnce(() => google.grant({ refresh_token: 'SECRET-rotated' }));
    await connection.getAccessToken();
    now += HOUR;
    await connection.getAccessToken();
    expect(refreshes()[1]![0].get('refresh_token')).toBe('SECRET-rotated');
  });

  it('asks to connect again when revoked, without trying in a loop, even after a restart', async () => {
    now += HOUR;
    google.token.mockImplementation(google.error('invalid_grant'));
    const results = await Promise.allSettled([1, 2].map(() => connection.getAccessToken()));
    for (const result of results) {
      expect(result).toMatchObject({ reason: expect.any(GoogleReauthRequiredError) });
    }
    await expect(connection.getAccessToken()).rejects.toBeInstanceOf(GoogleReauthRequiredError);
    expect(refreshes()).toHaveLength(1);
    expect(changes).toEqual(['needs_reauth']);

    const restarted = newConnection();
    expect(restarted.status()).toBe('needs_reauth');
    await restarted.check();
    expect(refreshes()).toHaveLength(1);
  });

  it('connects again after a revocation', async () => {
    now += HOUR;
    google.token.mockImplementationOnce(google.error('invalid_grant'));
    await connection.check();
    expect(await connect()).toBe('/conexoes');
    expect(changes).toEqual(['needs_reauth', 'connected']);
    await expect(connection.getAccessToken()).resolves.toMatch(/^SECRET-access/);
  });

  it.each([
    ['network', () => HttpResponse.error()],
    ['http_503', () => google.error('invalid_grant', 503)()],
    ['http_429', () => google.error('rate_limited', 429)()],
    ['invalid_client', () => google.error('invalid_client', 401)()],
  ])('stays connected after a passing failure (%s)', async (code, answer) => {
    now += HOUR;
    google.token.mockImplementationOnce(answer);
    const error = await connection.getAccessToken().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GoogleOAuthError);
    expect(error).toMatchObject({ code });
    expect(connection.status()).toBe('connected');
    expect(await connection.getAccessToken()).toMatch(/^SECRET-access/);
  });

  it('asks to connect again when the encryption key changed', async () => {
    const other = newConnection(CLIENT, 8);
    expect(other.status()).toBe('needs_reauth');
    await expect(other.getAccessToken()).rejects.toBeInstanceOf(GoogleReauthRequiredError);
  });

  it('ignores a late answer about an account that was disconnected or replaced', async () => {
    now += HOUR;
    let answer!: (response: Response) => void;
    const hold = () => new Promise<Response>((resolve) => (answer = resolve));

    google.token.mockImplementationOnce(hold);
    const first = connection.getAccessToken();
    await expect.poll(() => refreshes().length).toBe(1);
    await connect();
    answer(google.error('invalid_grant')() as Response);
    await expect(first).resolves.toMatch(/^SECRET-access/);
    expect(connection.status()).toBe('connected');

    now += HOUR;
    google.token.mockImplementationOnce(hold);
    const second = connection.getAccessToken();
    second.catch(() => undefined);
    await expect.poll(() => refreshes().length).toBe(2);
    await connection.disconnect();
    answer(google.grant({ refresh_token: 'SECRET-late' }));
    await expect(second).rejects.toBeInstanceOf(NotConfiguredError);
    expect(connection.status()).toBe('disconnected');
  });
});

describe('disconnecting', () => {
  const rows = () => handle.sqlite.prepare('SELECT * FROM credentials').all();

  it('needs the login and the CSRF header', async () => {
    await connect();
    expect((await disconnect({ cookie: '' })).statusCode).toBe(401);
    expect((await disconnect({ [CSRF_HEADER]: '' })).statusCode).toBe(403);
    expect(connection.status()).toBe('connected');
  });

  it('erases the token and revokes it at Google', async () => {
    await connect();
    const response = await disconnect();
    expect(response.json()).toEqual({ revoked: true });
    expect(google.revoke.mock.calls[0]![0].get('token')).toBe('SECRET-refresh-1');
    expect(rows()).toEqual([]);
    expect(changes).toEqual(['connected', 'disconnected']);
    await expect(connection.getAccessToken()).rejects.toBeInstanceOf(NotConfiguredError);
  });

  it('erases the token even when Google does not answer, and says so', async () => {
    await connect();
    google.revoke.mockImplementationOnce(() => HttpResponse.error());
    expect((await disconnect()).json()).toEqual({ revoked: false });
    expect(rows()).toEqual([]);
  });

  it('counts a token that was already dead as revoked', async () => {
    await connect();
    google.revoke.mockImplementationOnce(google.error('invalid_token'));
    expect((await disconnect()).json()).toEqual({ revoked: true });
  });
});

describe('without the Google credentials', () => {
  it('works as "not configured" and calls nobody', async () => {
    const bare = new GoogleConnection({ setup: undefined });
    await app.close();
    app = await buildWith(bare);
    expect(bare.status()).toBe('not_configured');
    await bare.check();
    await expect(bare.getAccessToken()).rejects.toBeInstanceOf(NotConfiguredError);
    expect((await start()).location).toBe('/conexoes');
    expect((await disconnect()).statusCode).toBe(409);
  });
});

it('never shows a secret in the log, in an address of the panel or in an answer', async () => {
  const states: string[] = [];
  const run = async (query: Record<string, string>) => {
    const { state, flowCookie } = await start();
    states.push(state, flowCookie.split('=')[1]!);
    seenByBrowser = seenByBrowser.filter((text) => !text.includes(GOOGLE_AUTHORIZATION_URL));
    await comeBack({ state, ...query }, flowCookie);
  };
  await run({ error: 'SECRET-error' });
  google.token.mockImplementationOnce(google.error('invalid_client', 401));
  await run({ code: 'SECRET-code' });
  google.token.mockImplementationOnce(() => new HttpResponse('SECRET-html', { status: 500 }));
  await run({ code: 'SECRET-code' });
  await run({ code: 'SECRET-code' });
  now += HOUR;
  google.token.mockImplementationOnce(() => HttpResponse.json({ error: 'SECRET thing' }));
  await connection.check();
  google.token.mockImplementationOnce(google.error('invalid_grant'));
  await connection.check();
  await run({ code: 'SECRET-code' });
  google.revoke.mockImplementationOnce(google.error('server_error', 500));
  await disconnect();

  const lines = log.lines().join('\n');
  expect(lines).toContain('token renewal failed');
  expect(lines).toContain('invalid_client');
  for (const text of [lines, seenByBrowser.join('\n')]) {
    expect(text).not.toContain('SECRET');
    for (const state of states) expect(text).not.toContain(state);
  }
});
