import { describe, expect, it, vi } from 'vitest';
import { openMeteoResponse } from '../../../test/open-meteo-response.js';
import { describeWeatherProviderContract } from '../../../test/provider-contracts.js';
import { OpenMeteoProvider, type OpenMeteoOptions } from './open-meteo-provider.js';

const NOW = new Date('2026-12-22T15:30:00Z'); // 12:30 in Brasilia
const PLACE = { latitude: 12.3456, longitude: -65.4321 };

function setup(
  body: unknown = openMeteoResponse(NOW),
  { now = NOW, ...options }: Partial<Omit<OpenMeteoOptions, 'now'>> & { now?: Date } = {},
) {
  const fetch = vi.fn<typeof globalThis.fetch>(() =>
    Promise.resolve(typeof body === 'string' ? new Response(body) : Response.json(body)),
  );
  const provider = new OpenMeteoProvider({
    location: () => PLACE,
    fetch,
    now: () => now,
    ...options,
  });
  return { provider, fetch };
}

describeWeatherProviderContract('open-meteo', () => setup().provider, NOW);

describe('OpenMeteoProvider', () => {
  it('maps the current conditions and the day', async () => {
    const weather = await setup().provider.getWeather();
    expect(weather.updatedAt).toBe('2026-12-22T15:30:00.000Z');
    expect(weather.current).toEqual({
      temperatureC: 21.4,
      feelsLikeC: 22.1,
      condition: 'partly_cloudy',
      isDay: true,
      humidity: 64,
      windKmh: 7.5,
    });
    expect(weather.today).toEqual({
      maxC: 28,
      minC: 17,
      sunrise: '2026-12-22T09:00:00.000Z',
      sunset: '2026-12-22T21:00:00.000Z',
    });
    expect(weather.hourly[0]).toEqual({
      time: '2026-12-22T15:00:00.000Z',
      temperatureC: 12,
      condition: 'rain',
      isDay: true,
      precipitationChance: 24,
    });
    expect(weather.hourly.map((h) => h.isDay)).toEqual([
      ...Array<boolean>(6).fill(true),
      ...Array<boolean>(6).fill(false),
    ]);
  });

  it('sends only the rounded coordinates and never follows a redirect', async () => {
    const { provider, fetch } = setup();
    const { signal } = new AbortController();
    await provider.getWeather(signal);
    const [input, init] = fetch.mock.calls[0]!;
    const url = new URL(input as string);
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(url.searchParams.get('latitude')).toBe('12.35');
    expect(url.searchParams.get('longitude')).toBe('-65.43');
    expect([...url.searchParams.keys()].sort()).toEqual([
      'current',
      'daily',
      'forecast_days',
      'hourly',
      'latitude',
      'longitude',
      'timeformat',
      'timezone',
      'wind_speed_unit',
    ]);
    expect(init).toEqual({ redirect: 'error', signal });
  });

  it('crosses midnight and keeps today until the local day ends', async () => {
    const now = new Date('2026-12-23T02:59:00Z'); // 23:59 on the 22nd in Brasilia
    const weather = await setup(openMeteoResponse(now), { now }).provider.getWeather();
    expect(weather.hourly[0]!.time).toBe('2026-12-23T02:00:00.000Z');
    expect(weather.hourly.map((h) => h.temperatureC)).toEqual(
      Array.from({ length: 12 }, (_, i) => 23 + i),
    );
    expect(weather.today.maxC).toBe(28);
  });

  it('uses the new day when the answer was built just before midnight', async () => {
    const built = new Date('2026-12-23T02:59:59Z');
    const now = new Date('2026-12-23T03:00:01Z');
    const weather = await setup(openMeteoResponse(built), { now }).provider.getWeather();
    expect(weather.hourly[0]!.time).toBe('2026-12-23T03:00:00.000Z');
    expect(weather.today).toMatchObject({ maxC: 30, sunrise: '2026-12-23T09:00:00.000Z' });
  });

  it('follows a location with a half-hour offset', async () => {
    const weather = await setup(openMeteoResponse(NOW, 5.5)).provider.getWeather();
    expect(weather.hourly[0]!.time).toBe('2026-12-22T15:30:00.000Z');
    expect(weather.hourly).toHaveLength(12);
  });

  it('shows an unknown code as cloudy and reports it', async () => {
    const body = openMeteoResponse(NOW);
    body.current.weather_code = 42;
    const onUnknownCode = vi.fn();
    const weather = await setup(body, { onUnknownCode }).provider.getWeather();
    expect(weather.current).toMatchObject({ condition: 'cloudy', temperatureC: 21.4 });
    expect(onUnknownCode.mock.calls).toEqual([[42]]);
  });

  it('accepts an unknown chance of rain', async () => {
    const body = openMeteoResponse(NOW);
    body.hourly.precipitation_probability[12] = null;
    expect((await setup(body).provider.getWeather()).hourly[0]!.precipitationChance).toBeNull();
  });

  it.each([
    ['no sunrise', 0, 0],
    ['no sunset', 0, 24 * 3600],
    ['missing times', null, null],
  ])('has no sun times with %s', async (_name, sunrise, sunset) => {
    const body = openMeteoResponse(NOW);
    const midnight = body.daily.time[0]!;
    body.daily.sunrise[0] = sunrise === null ? null : midnight + sunrise;
    body.daily.sunset[0] = sunset === null ? null : midnight + sunset;
    const { today } = await setup(body).provider.getWeather();
    expect(today).toMatchObject({ sunrise: null, sunset: null });
  });

  it.each([
    ['missing', { latitude: null, longitude: null }],
    ['half missing', { latitude: 10, longitude: null }],
    ['out of range', { latitude: 91, longitude: 0 }],
    ['not a number', { latitude: Number.NaN, longitude: 0 }],
  ])('makes no request with a location that is %s', async (_name, location) => {
    const { provider, fetch } = setup(undefined, { location: () => location });
    await expect(provider.getWeather()).rejects.toMatchObject({ name: 'NotConfiguredError' });
    expect(fetch).not.toHaveBeenCalled();
  });

  const valid = openMeteoResponse(NOW);
  it.each<[string, unknown]>([
    ['text that is not JSON', '<html>secret-marker</html>'],
    ['an empty object', {}],
    ['a temperature as text', { ...valid, current: { ...valid.current, temperature_2m: '21' } }],
    [
      'too few hours',
      { ...valid, hourly: { ...valid.hourly, time: valid.hourly.time.slice(0, 20) } },
    ],
    ['lists of different sizes', { ...valid, hourly: { ...valid.hourly, temperature_2m: [1] } }],
    ['another day', openMeteoResponse(new Date('2026-12-01T12:00:00Z'))],
  ])('refuses %s without quoting it', async (_name, body) => {
    const error = await setup(body)
      .provider.getWeather()
      .then(
        () => undefined,
        (e: unknown) => e as Error,
      );
    expect(error?.name).toBe('OpenMeteoError');
    expect(error?.message).not.toContain('secret-marker');
  });

  it('refuses an HTTP error without exposing the location or the reason', async () => {
    const fetch = vi.fn(() =>
      Promise.resolve(Response.json({ error: true, reason: 'secret-marker' }, { status: 400 })),
    );
    await expect(setup(undefined, { fetch }).provider.getWeather()).rejects.toMatchObject({
      name: 'OpenMeteoError',
      message: 'Open-Meteo answered 400',
    });
  });
});
