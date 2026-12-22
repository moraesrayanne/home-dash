import { fileURLToPath } from 'node:url';
import type { IntegrationState, Weather } from '@hd/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCacheStore } from '../../platform/cache/index.js';
import { openAndMigrate, type DbHandle } from '../../platform/db/index.js';
import { IntegrationRunner } from '../../platform/scheduler/index.js';
import { FakeTimers } from '../../test/fake-timers.js';
import { openMeteoResponse } from '../../test/open-meteo-response.js';
import { SettingsService } from '../settings/index.js';
import { OpenMeteoProvider, refreshWeatherOnChange, weatherIntegration } from './index.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const MIN = 60_000;
// The fake clock starts in 1970: the forecast sees it from a date the API could answer for.
const wallClock = () => new Date(Date.parse('2026-12-22T15:00:00Z') + clock.now());
const CITY_A = { city: 'Cidade A', latitude: 10.1234, longitude: 20.5678 };
const CITY_B = { city: 'Cidade B', latitude: -30.4321, longitude: 40.8765 };

type State = IntegrationState<Weather>;

let handle: DbHandle;
let clock: FakeTimers;
let settings: SettingsService;
let runner: IntegrationRunner;
let sent: State[];
let logs: unknown[];
let fetch: ReturnType<typeof vi.fn<typeof globalThis.fetch>>;

const answer = () => Promise.resolve(Response.json(openMeteoResponse(wallClock())));
const latitudes = () =>
  fetch.mock.calls.map(([url]) => new URL(url as string).searchParams.get('latitude'));

function build() {
  const provider = new OpenMeteoProvider({
    location: () => settings.get().weather,
    fetch,
    now: wallClock,
  });
  return new IntegrationRunner({
    integrations: [
      weatherIntegration(provider, () => settings.get().intervals.weatherSeconds * 1000),
    ],
    cache: createCacheStore(handle.db),
    hub: {
      broadcast: (type, payload) => {
        expect(type).toBe('weather.updated');
        return sent.push(payload as State);
      },
      clients: () => [],
    },
    logger: { info: (...args) => logs.push(args), warn: (...args) => logs.push(args) },
    now: clock.now,
    timers: clock,
    random: () => 0,
  });
}

beforeEach(() => {
  handle = openAndMigrate(':memory:', MIGRATIONS);
  clock = new FakeTimers();
  sent = [];
  logs = [];
  fetch = vi.fn<typeof globalThis.fetch>(answer);
  settings = new SettingsService(handle.db, {
    onChange: (current, previous) => refreshWeatherOnChange(runner, current, previous),
  });
  runner = build();
});
afterEach(async () => {
  await runner.stop();
  handle.close();
});

async function startAt(city: typeof CITY_A) {
  settings.update({ weather: city });
  await clock.flush();
  sent.length = 0;
  runner.start();
  await clock.advance(0);
}

describe('weather integration', () => {
  it('publishes the full weather and polls every 15 minutes', async () => {
    await startAt(CITY_A);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ status: 'ok', data: { today: { maxC: 28, minC: 17 } } });
    expect(sent[0]!.data!.hourly).toHaveLength(12);

    await clock.advance(15 * MIN - 1);
    expect(fetch).toHaveBeenCalledTimes(1);
    await clock.advance(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('makes no request without a location, says so and does not back off', async () => {
    runner.start();
    await clock.advance(60 * MIN);
    expect(fetch).not.toHaveBeenCalled();
    expect(runner.get('weather')).toEqual({
      status: 'error',
      fetchedAt: null,
      data: null,
      cause: 'not_configured',
    });
    expect(sent).toHaveLength(5); // at 0, 15, 30, 45 and 60 minutes
  });

  it('starts showing the weather as soon as a location is saved', async () => {
    runner.start();
    await clock.advance(MIN);
    settings.update({ weather: CITY_A });
    await clock.flush();
    expect(sent.at(-1)).toMatchObject({ status: 'ok' });
  });

  it('keeps the last value when the API goes down, also after a restart', async () => {
    await startAt(CITY_A);
    const good = sent[0]!.data;
    fetch.mockImplementation(() => Promise.reject(new TypeError('fetch failed')));
    await clock.advance(15 * MIN);
    expect(sent.at(-1)).toMatchObject({ status: 'stale', cause: 'provider_error', data: good });

    await runner.stop();
    runner = build();
    expect(runner.get('weather')?.data).toEqual(good);
  });

  it('keeps the last value when the answer is invalid', async () => {
    await startAt(CITY_A);
    const good = sent[0]!.data;
    fetch.mockImplementation(() => Promise.resolve(Response.json({ current: {} })));
    await clock.advance(15 * MIN);
    expect(sent.at(-1)).toMatchObject({ status: 'stale', data: good });
  });

  it('times out after 10 seconds', async () => {
    fetch.mockImplementation(() => new Promise(() => undefined));
    await startAt(CITY_A);
    await clock.advance(10_000);
    expect(sent.at(-1)).toMatchObject({ status: 'error', cause: 'timeout' });
  });

  it('drops the old city at once and fetches the new one', async () => {
    await startAt(CITY_A);
    settings.update({ weather: CITY_B });
    expect(sent.at(-1)).toMatchObject({ status: 'error', data: null, cause: 'source_changed' });
    expect(createCacheStore(handle.db).get('weather')).toBeUndefined();
    await clock.flush();
    expect(sent.at(-1)).toMatchObject({ status: 'ok' });
    expect(latitudes()).toEqual(['10.12', '-30.43']);

    // One schedule only: the polling was not doubled.
    await clock.advance(15 * MIN);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('never shows the old city when the API is down for the new one', async () => {
    await startAt(CITY_A);
    fetch.mockImplementation(() => Promise.reject(new TypeError('fetch failed')));
    settings.update({ weather: CITY_B });
    await clock.flush();
    expect(sent.at(-1)).toMatchObject({ status: 'error', data: null, cause: 'provider_error' });
  });

  it('discards the answer for the old city that arrives late', async () => {
    let late!: (response: Response) => void;
    fetch.mockImplementationOnce(() => new Promise((resolve) => (late = resolve)));
    await startAt(CITY_A);
    settings.update({ weather: CITY_B });
    late(Response.json(openMeteoResponse(wallClock())));
    await clock.flush();
    expect(sent.map((s) => s.cause ?? s.status)).toEqual(['source_changed', 'ok']);
    expect(latitudes()).toEqual(['10.12', '-30.43']);
  });

  it('drops the weather when the location is removed', async () => {
    await startAt(CITY_A);
    settings.update({ weather: { city: null, latitude: null, longitude: null } });
    await clock.flush();
    expect(sent.at(-1)).toMatchObject({ data: null, cause: 'not_configured' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('applies a new interval and ignores unrelated changes', async () => {
    await startAt(CITY_A);
    settings.update({ weather: { city: 'Outro nome' }, idle: { timeoutSeconds: 60 } });
    await clock.flush();
    expect(fetch).toHaveBeenCalledTimes(1);

    settings.update({ intervals: { weatherSeconds: 60 } });
    await clock.flush();
    expect(fetch).toHaveBeenCalledTimes(2);
    await clock.advance(MIN);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('never logs the location or the answer', async () => {
    await startAt(CITY_A);
    fetch.mockImplementation(() => Promise.reject(new Error('at 10.1234')));
    settings.update({ weather: CITY_B });
    await clock.advance(30 * MIN);
    const text = JSON.stringify(logs);
    expect(text).toContain('weather');
    expect(text).not.toMatch(/10\.12|20\.5|30\.43|40\.8|Cidade|21\.4/);
  });
});
