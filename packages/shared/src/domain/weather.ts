import { z } from 'zod';

/** Coarse condition, enough to pick an icon. */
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
  /** UTC instant of the start of the hour. */
  time: z.iso.datetime({ offset: true }),
  temperatureC: z.number(),
  condition: WeatherConditionSchema,
  /** Chance of rain, 0 to 100. */
  precipitationChance: z.number().min(0).max(100),
});
export type HourlyForecast = z.infer<typeof HourlyForecastSchema>;

export const WeatherSchema = z.object({
  /** When the provider produced this reading (UTC instant). */
  updatedAt: z.iso.datetime({ offset: true }),
  current: z.object({
    temperatureC: z.number(),
    feelsLikeC: z.number(),
    condition: WeatherConditionSchema,
    humidity: z.number().min(0).max(100),
    windKmh: z.number().nonnegative(),
  }),
  /** Next hours, in order. */
  hourly: z.array(HourlyForecastSchema),
});
export type Weather = z.infer<typeof WeatherSchema>;
