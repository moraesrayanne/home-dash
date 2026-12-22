import { z } from 'zod';

/**
 * What the sky is doing. Heat and night are not conditions: they depend on the temperature and on
 * the sun, and are derived by `weatherLook`, so rain at night is still `rain`.
 */
export const WEATHER_CONDITIONS = [
  'clear',
  'partly_cloudy',
  'cloudy',
  'fog',
  'rain',
  'storm',
  'snow',
] as const;
export const WeatherConditionSchema = z.enum(WEATHER_CONDITIONS);
export type WeatherCondition = z.infer<typeof WeatherConditionSchema>;

export const HourlyForecastSchema = z.object({
  /** UTC instant of the full hour. */
  time: z.iso.datetime({ offset: true }),
  temperatureC: z.number(),
  condition: WeatherConditionSchema,
  /** Sun above the horizon at this hour. */
  isDay: z.boolean(),
  /** Chance of rain in the hour that ends at `time`, 0 to 100; null when unknown. */
  precipitationChance: z.number().min(0).max(100).nullable(),
});
export type HourlyForecast = z.infer<typeof HourlyForecastSchema>;

export const WeatherSchema = z.object({
  /** When the provider produced this reading (UTC instant). */
  updatedAt: z.iso.datetime({ offset: true }),
  current: z.object({
    temperatureC: z.number(),
    feelsLikeC: z.number(),
    condition: WeatherConditionSchema,
    isDay: z.boolean(),
    humidity: z.number().min(0).max(100),
    windKmh: z.number().nonnegative(),
  }),
  /** The current day at the location. */
  today: z.object({
    maxC: z.number(),
    minC: z.number(),
    /** UTC instants; null when the sun does not rise or set that day (polar latitudes). */
    sunrise: z.iso.datetime({ offset: true }).nullable(),
    sunset: z.iso.datetime({ offset: true }).nullable(),
  }),
  /** Twelve hours in order; the first is the current hour ("Agora"). */
  hourly: z.array(HourlyForecastSchema),
});
export type Weather = z.infer<typeof WeatherSchema>;

/** From this temperature on, a dry day is shown as intense heat. */
export const HEAT_FROM_C = 35;

/** The variations of the weather card (docs/design/tokens.md): a condition, or a derived one. */
export type WeatherLook = WeatherCondition | 'heat' | 'night' | 'night_rain';

/**
 * Which variation shows a reading, current or hourly. Rain, storm, fog and snow matter more than
 * the heat; at night only the skies that would draw a sun, and the rain, have their own variation.
 */
export function weatherLook(reading: {
  condition: WeatherCondition;
  isDay: boolean;
  temperatureC: number;
}): WeatherLook {
  const { condition, isDay, temperatureC } = reading;
  const sunny = condition === 'clear' || condition === 'partly_cloudy';
  if (!isDay) {
    if (sunny) return 'night';
    return condition === 'rain' ? 'night_rain' : condition;
  }
  const dry = sunny || condition === 'cloudy';
  return dry && temperatureC >= HEAT_FROM_C ? 'heat' : condition;
}
