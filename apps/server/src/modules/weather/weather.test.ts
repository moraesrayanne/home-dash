import { fileURLToPath } from 'node:url';
import {
  CSRF_HEADER,
  CSRF_HEADER_VALUE,
  SESSION_COOKIE,
  WEATHER_PATH,
  WeatherResponseSchema,
  type Position,
  type WeatherResponse,
} from '@hd/shared';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildApp } from '../../app/index.js';
import { openAndMigrate, schema, type DbHandle } from '../../platform/db/index.js';
import { createCapturedLogger, type CapturedLogger } from '../../platform/logger/index.js';
import { openMeteoResponse } from '../../test/open-meteo-response.js';
import {
  AccountService,
  Argon2Hasher,
  createAuth,
  SessionService,
  SqliteAccountStore,
  SqliteSessionStore,
} from '../auth/index.js';
import {
  FakePlaceNameProvider,
  FakeWeatherProvider,
  NominatimProvider,
  OpenMeteoProvider,
  PlaceNames,
  weatherModule,
  WeatherService,
} from './index.js';
import { LOOKUP_GAP_MS } from './place-names.js';
import {
  CALL_WINDOW_MS,
  MAX_CALLS,
  MAX_PLACES,
  RETRY_MS,
  type WeatherServiceOptions,
} from './weather-service.js';

const MIN = 60_000;
const INTERVAL = 15 * MIN;
// Synthetic positions, in the middle of the ocean.
const PLACE_A = { latitude: 0.1234, longitude: -20.5678 };
const PLACE_B = { latitude: 5.4321, longitude: -25.8765 };

let now: number;
let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;

const answer = () => Promise.resolve(Response.json(openMeteoResponse(new Date(now))));
const goDown = () => fetch.mockImplementation(() => Promise.reject(new TypeError('fetch failed')));
const latitudes = () =>
  fetch.mock.calls.map(([url]) => new URL(url as string).searchParams.get('latitude'));

const build = (options: Partial<WeatherServiceOptions> = {}) =>
  new WeatherService({
    provider: new OpenMeteoProvider({ fetch, now: () => new Date(now) }),
    simulated: false,
    intervalMs: () => INTERVAL,
    now: () => now,
    random: () => 0,
    ...options,
  });

beforeEach(() => {
  now = Date.parse('2026-12-22T15:00:00Z');
  fetch = vi.fn<typeof globalThis.fetch>(answer);
});

describe('WeatherService', () => {
  it('answers each place with its own weather', async () => {
    const service = build();
    const first = await service.get(PLACE_A);
    expect(first).toMatchObject({ status: 'ok', simulated: false, refreshInMs: INTERVAL });
    expect(first.data!.hourly).toHaveLength(12);
    fetch.mockImplementation(() => {
      const body = openMeteoResponse(new Date(now));
      body.current.temperature_2m = -3;
      return Promise.resolve(Response.json(body));
    });
    expect((await service.get(PLACE_B)).data!.current.temperatureC).toBe(-3);
    expect((await service.get(PLACE_A)).data).toEqual(first.data);
    expect(latitudes()).toEqual(['0.12', '5.43']);
  });

  it('asks the provider once for devices in the same place, together or one after the other', async () => {
    const service = build();
    const near = { latitude: 0.1199, longitude: -20.5701 }; // the same after rounding
    const [one, two] = await Promise.all([service.get(PLACE_A), service.get(near)]);
    expect(two).toEqual(one);
    now += 10 * MIN;
    expect((await service.get(near)).refreshInMs).toBe(5 * MIN);
    expect(fetch).toHaveBeenCalledTimes(1);

    now += 5 * MIN;
    await service.get(PLACE_A);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('follows a new interval', async () => {
    let interval = INTERVAL;
    const service = build({ intervalMs: () => interval });
    await service.get(PLACE_A);
    interval = MIN;
    now += MIN;
    await service.get(PLACE_A);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('without a position makes no request and says why', async () => {
    expect(await build().get(null)).toMatchObject({
      status: 'error',
      data: null,
      cause: 'not_configured',
      simulated: false,
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('simulated: answers with no position, and says so', async () => {
    const service = build({ provider: new FakeWeatherProvider(), simulated: true });
    expect(await service.get(null)).toMatchObject({ status: 'ok', simulated: true });
  });

  it('keeps the last value of that place when the API is down, and only of that place', async () => {
    const service = build();
    const good = await service.get(PLACE_A);
    goDown();
    now += INTERVAL;
    expect(await service.get(PLACE_A)).toMatchObject({
      status: 'stale',
      cause: 'provider_error',
      data: good.data,
      fetchedAt: good.fetchedAt,
    });
    expect(await service.get(PLACE_B)).toMatchObject({ status: 'error', data: null });
  });

  it('waits longer after each failure, then recovers', async () => {
    const service = build();
    goDown();
    expect((await service.get(PLACE_A)).refreshInMs).toBe(RETRY_MS);
    await service.get(PLACE_A); // too early: the API is left alone
    expect(fetch).toHaveBeenCalledTimes(1);
    now += RETRY_MS;
    expect((await service.get(PLACE_A)).refreshInMs).toBe(2 * RETRY_MS);

    fetch.mockImplementation(answer);
    now += 2 * RETRY_MS;
    const recovered = await service.get(PLACE_A);
    expect(recovered).toMatchObject({ status: 'ok', refreshInMs: INTERVAL });
    expect(recovered).not.toHaveProperty('cause');
  });

  it('refuses an invalid answer and keeps the last value', async () => {
    const service = build();
    const { data } = await service.get(PLACE_A);
    fetch.mockImplementation(() => Promise.resolve(Response.json({ current: {} })));
    now += INTERVAL;
    expect(await service.get(PLACE_A)).toMatchObject({ status: 'stale', data });
  });

  /** Never answers; ends only when aborted, like the real `fetch`. */
  const hang = () =>
    fetch.mockImplementation(
      (_url, init) =>
        new Promise((_, reject) => {
          init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason as Error));
        }),
    );

  it('times out', async () => {
    hang();
    expect(await build({ timeoutMs: 5 }).get(PLACE_A)).toMatchObject({
      status: 'error',
      cause: 'timeout',
    });
  });

  it('stop ends a request in progress', async () => {
    hang();
    const service = build();
    const pending = service.get(PLACE_A);
    await service.stop();
    expect(await pending).toMatchObject({ status: 'error', data: null });
  });

  it('forgets the place not used for longest when there are too many', async () => {
    const service = build();
    const at = (i: number): Position => ({ latitude: i, longitude: 0 });
    for (let i = 0; i < MAX_PLACES; i++) await service.get(at(i));
    await service.get(at(0)); // used again: now the oldest is 1
    await service.get(at(MAX_PLACES));
    fetch.mockClear();
    await service.get(at(0));
    expect(fetch).not.toHaveBeenCalled();
    await service.get(at(1));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('stops calling the API past the limit, keeps what it has, and resumes', async () => {
    const service = build();
    const { data } = await service.get(PLACE_A);
    for (let i = 1; i < MAX_CALLS; i++) {
      await service.get({ latitude: (i % 90) + 0.5, longitude: Math.floor(i / 90) + (i % 7) / 10 });
    }
    const calls = fetch.mock.calls.length;
    expect(calls).toBe(MAX_CALLS);
    expect(await service.get(PLACE_B)).toMatchObject({
      status: 'error',
      cause: 'rate_limited',
      refreshInMs: CALL_WINDOW_MS,
    });
    expect(fetch).toHaveBeenCalledTimes(calls);
    now += CALL_WINDOW_MS;
    expect(await service.get(PLACE_A)).toMatchObject({
      status: 'ok',
      data: { today: data!.today },
    });
  });

  it('a place already known is stale, not lost, past the limit', async () => {
    let interval = INTERVAL;
    const service = build({ intervalMs: () => interval });
    const { data } = await service.get(PLACE_A);
    interval = 0;
    for (let i = 1; i < MAX_CALLS; i++) await service.get(PLACE_A);
    expect(await service.get(PLACE_A)).toMatchObject({
      status: 'stale',
      cause: 'rate_limited',
      data,
    });
  });
});

describe('name of the place', () => {
  const lookUp = vi.fn<typeof globalThis.fetch>();
  const named = (options: Partial<WeatherServiceOptions> = {}) =>
    build({
      placeNames: new PlaceNames({
        provider: new NominatimProvider({ url: 'https://names.example.com/', fetch: lookUp }),
        now: () => now,
        random: () => 0,
      }),
      ...options,
    });
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  beforeEach(() => {
    lookUp.mockReset().mockImplementation((url) => {
      const lat = new URL(url as string).searchParams.get('lat');
      return Promise.resolve(Response.json({ address: { municipality: `Lugar ${lat}` } }));
    });
  });

  it('gives each place its own name, looked up once', async () => {
    const service = named();
    for (const place of [PLACE_A, PLACE_B]) {
      await service.get(place);
      await settle();
      now += LOOKUP_GAP_MS;
    }
    expect(await service.get(PLACE_A)).toMatchObject({ status: 'ok', placeName: 'Lugar 0.12' });
    expect(await service.get(PLACE_B)).toMatchObject({ status: 'ok', placeName: 'Lugar 5.43' });
    now += INTERVAL;
    expect((await service.get(PLACE_A)).placeName).toBe('Lugar 0.12');
    expect(lookUp).toHaveBeenCalledTimes(2);
  });

  it('a slow name does not hold the weather, and the device is told to ask again soon', async () => {
    let arrive: (response: Response) => void;
    lookUp.mockImplementation(() => new Promise((resolve) => (arrive = resolve)));
    const service = named();
    const first = await service.get(PLACE_A);
    expect(first).toMatchObject({ status: 'ok', refreshInMs: LOOKUP_GAP_MS });
    expect(first).not.toHaveProperty('placeName');
    arrive!(Response.json({ address: { municipality: 'Lugar' } }));
    await settle();
    expect(await service.get(PLACE_A)).toMatchObject({ placeName: 'Lugar', refreshInMs: INTERVAL });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('a source that is down costs only the name', async () => {
    lookUp.mockRejectedValue(new TypeError('fetch failed'));
    const service = named();
    await service.get(PLACE_A);
    await settle();
    const answered = await service.get(PLACE_A);
    expect(answered).toMatchObject({ status: 'ok', refreshInMs: INTERVAL });
    expect(answered).not.toHaveProperty('placeName');
  });

  it('is not looked up without a position; simulated, it is there at once', async () => {
    await named().get(null);
    expect(lookUp).not.toHaveBeenCalled();
    const service = build({
      provider: new FakeWeatherProvider(),
      simulated: true,
      placeNames: new PlaceNames({ provider: new FakePlaceNameProvider() }),
    });
    expect((await service.get(null)).placeName).toBe('Belo Horizonte');
  });
});

describe('POST /api/weather', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let cookie: string;
  let captured: CapturedLogger;

  beforeEach(async () => {
    handle = openAndMigrate(
      ':memory:',
      fileURLToPath(new URL('../../../drizzle', import.meta.url)),
    );
    const sessions = new SessionService(new SqliteSessionStore(handle.db), { idleDays: 30 });
    const auth = createAuth({
      accounts: new AccountService(
        new SqliteAccountStore(handle.db),
        new Argon2Hasher({ memory: 64, passes: 1, parallelism: 1 }),
      ),
      sessions,
    });
    cookie = `${SESSION_COOKIE}=${sessions.create('Celular').token}`;
    captured = createCapturedLogger();
    const { logger } = captured;
    const placeNames = new PlaceNames({
      provider: {
        getPlaceName: ({ latitude }) =>
          latitude < 1
            ? Promise.resolve('Cidade Inventada')
            : Promise.reject(new Error('at 5.43,-25.88')),
      },
      logger,
      now: () => now,
    });
    app = await buildApp({
      version: '0.0.0-test',
      logger,
      modules: [auth.module, weatherModule(build({ logger, placeNames }), auth.requireSession)],
    });
  });
  afterEach(async () => {
    await app.close();
    handle.close();
  });

  const post = (payload: object, headers: Record<string, string> = { cookie }) =>
    app.inject({
      method: 'POST',
      url: WEATHER_PATH,
      payload,
      headers: { [CSRF_HEADER]: CSRF_HEADER_VALUE, ...headers },
    });

  it('requires a session and the CSRF header', async () => {
    expect((await post({ position: PLACE_A }, {})).statusCode).toBe(401);
    const res = await app.inject({
      method: 'POST',
      url: WEATHER_PATH,
      payload: { position: PLACE_A },
      headers: { cookie },
    });
    expect(res.statusCode).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('answers with the weather of the position', async () => {
    const res = await post({ position: PLACE_A });
    expect(res.statusCode).toBe(200);
    const body = WeatherResponseSchema.parse(res.json<WeatherResponse>());
    expect(body).toMatchObject({ status: 'ok', data: { today: { maxC: 28, minC: 17 } } });
  });

  it.each([
    ['no position', {}],
    ['half a position', { position: { latitude: 1 } }],
    ['a position out of range', { position: { latitude: 91.77, longitude: 0 } }],
    ['text', { position: { latitude: '1', longitude: '2' } }],
  ])('refuses %s without quoting it', async (_name, body) => {
    const res = await post(body);
    expect(res.statusCode).toBe(400);
    expect(res.body).not.toContain('91.77');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('never logs or stores the position, even when the provider quotes it', async () => {
    await post({ position: PLACE_A });
    now += LOOKUP_GAP_MS;
    expect((await post({ position: PLACE_A })).json<WeatherResponse>().placeName).toBe(
      'Cidade Inventada',
    );
    fetch.mockImplementation(() => Promise.reject(new Error('at 5.4321,-25.8765')));
    expect((await post({ position: PLACE_B })).json<WeatherResponse>().status).toBe('error');
    await post({ position: { latitude: 91.77, longitude: 0 } });

    // The times of a request are random decimals: they could look like a coordinate.
    const logs = JSON.stringify(captured.records().map((r) => ({ ...r, responseTime: 0 })));
    expect(logs).toContain('weather failed');
    expect(logs).toContain('place name fetched');
    expect(logs).toContain('place name failed');
    expect(logs).not.toMatch(/Inventada|0\.12|20\.5|5\.43|25\.8|91\.77|21\.4/);
    expect(handle.db.select().from(schema.cache).all()).toEqual([]);
    expect(handle.db.select().from(schema.settings).all()).toEqual([]);
  });
});
