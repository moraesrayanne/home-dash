import type { Weather, WeatherCondition } from '@hd/shared';
import { z } from 'zod';
import { NotConfiguredError } from '../../../core/index.js';
import type { WeatherProvider } from '../ports.js';
import { conditionFromWmo } from '../wmo.js';

const ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
const HOUR_S = 3600;
const HOURS = 12;

const LocationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

/** With `timeformat=unixtime` every time is in seconds, UTC. */
const unixSeconds = z.number().int().nonnegative();
const flag = z.union([z.literal(0), z.literal(1)]).transform((v) => v === 1);

/** Only what is used; the API may add fields. */
const ResponseSchema = z.object({
  current: z.object({
    time: unixSeconds,
    temperature_2m: z.number(),
    apparent_temperature: z.number(),
    relative_humidity_2m: z.number().min(0).max(100),
    wind_speed_10m: z.number().nonnegative(),
    weather_code: z.number().int(),
    is_day: flag,
  }),
  hourly: z.object({
    time: z.array(unixSeconds),
    temperature_2m: z.array(z.number()),
    weather_code: z.array(z.number().int()),
    is_day: z.array(flag),
    precipitation_probability: z.array(z.number().min(0).max(100).nullable()),
  }),
  daily: z.object({
    time: z.array(unixSeconds),
    temperature_2m_max: z.array(z.number()),
    temperature_2m_min: z.array(z.number()),
    sunrise: z.array(unixSeconds.nullable()),
    sunset: z.array(unixSeconds.nullable()),
  }),
});
type Response = z.infer<typeof ResponseSchema>;

/** The message never carries the URL, the coordinates or the response. */
export class OpenMeteoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OpenMeteoError';
  }
}

export interface OpenMeteoOptions {
  /** Read on every fetch, so a new location needs no restart. */
  location: () => { latitude: number | null; longitude: number | null };
  /** Told about a code outside the WMO table; the reading is shown as cloudy. */
  onUnknownCode?: (code: number) => void;
  fetch?: typeof globalThis.fetch;
  now?: () => Date;
}

/** Forecast from the public Open-Meteo API: no key, non-commercial use, attribution required. */
export class OpenMeteoProvider implements WeatherProvider {
  private readonly fetch: typeof globalThis.fetch;
  private readonly now: () => Date;

  constructor(private readonly options: OpenMeteoOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
    this.now = options.now ?? (() => new Date());
  }

  async getWeather(signal?: AbortSignal): Promise<Weather> {
    const location = LocationSchema.safeParse(this.options.location());
    if (!location.success) throw new NotConfiguredError('no valid location for the weather');

    const response = await this.fetch(buildUrl(location.data), {
      // A redirect would hand the location to another host.
      redirect: 'error',
      ...(signal ? { signal } : {}),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new OpenMeteoError(`Open-Meteo answered ${response.status}`);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch (err) {
      signal?.throwIfAborted();
      // The parser message quotes the text it failed on: it is not passed along.
      if (err instanceof SyntaxError) throw new OpenMeteoError('response is not JSON');
      throw err;
    }
    const parsed = ResponseSchema.safeParse(body);
    if (!parsed.success) throw new OpenMeteoError('response does not match the schema');
    return this.toWeather(parsed.data);
  }

  private toWeather({ current, hourly, daily }: Response): Weather {
    const now = this.now().getTime() / 1000;

    // The API starts at the local midnight: skip the hours that are already over.
    const first = hourly.time.findIndex((time) => time + HOUR_S > now);
    // Days start at the local midnight of the location, whatever the time zone of the server.
    const today = daily.time.findLastIndex((time) => time <= now);
    if (first < 0 || today < 0) throw new OpenMeteoError('response does not cover the current day');

    const at = <T>(values: readonly T[], index: number): T => {
      if (index >= values.length) throw new OpenMeteoError('response has missing values');
      return values[index] as T;
    };
    const sunrise = at(daily.sunrise, today);
    const sunset = at(daily.sunset, today);
    // Near the poles the API answers equal times (no sunrise) or a whole day (no sunset).
    const daylight = sunrise === null || sunset === null ? 0 : sunset - sunrise;
    const hasSun = daylight > 0 && daylight < 24 * HOUR_S;

    return {
      updatedAt: iso(current.time),
      current: {
        temperatureC: current.temperature_2m,
        feelsLikeC: current.apparent_temperature,
        condition: this.condition(current.weather_code),
        isDay: current.is_day,
        humidity: current.relative_humidity_2m,
        windKmh: current.wind_speed_10m,
      },
      today: {
        maxC: at(daily.temperature_2m_max, today),
        minC: at(daily.temperature_2m_min, today),
        sunrise: hasSun ? iso(sunrise!) : null,
        sunset: hasSun ? iso(sunset!) : null,
      },
      hourly: Array.from({ length: HOURS }, (_, offset) => {
        const i = first + offset;
        return {
          time: iso(at(hourly.time, i)),
          temperatureC: at(hourly.temperature_2m, i),
          condition: this.condition(at(hourly.weather_code, i)),
          isDay: at(hourly.is_day, i),
          precipitationChance: at(hourly.precipitation_probability, i),
        };
      }),
    };
  }

  /** An unknown code must not cost the temperature: cloudy is the least misleading guess. */
  private condition(code: number): WeatherCondition {
    const condition = conditionFromWmo(code);
    if (condition) return condition;
    this.options.onUnknownCode?.(code);
    return 'cloudy';
  }
}

const iso = (seconds: number): string => new Date(seconds * 1000).toISOString();

function buildUrl({ latitude, longitude }: { latitude: number; longitude: number }): string {
  const params = new URLSearchParams({
    // Two decimals are about 1 km: enough for a forecast without giving away an address.
    latitude: latitude.toFixed(2),
    longitude: longitude.toFixed(2),
    current:
      'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
    hourly: 'temperature_2m,weather_code,is_day,precipitation_probability',
    daily: 'temperature_2m_max,temperature_2m_min,sunrise,sunset',
    timezone: 'auto',
    timeformat: 'unixtime',
    wind_speed_unit: 'kmh',
    // Today and tomorrow: the 12 hours may cross midnight.
    forecast_days: '2',
  });
  return `${ENDPOINT}?${params}`;
}
