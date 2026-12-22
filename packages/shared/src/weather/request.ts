import { z } from 'zod';
import { WeatherSchema } from '../domain/weather.js';
import { IntegrationStateSchema } from '../ws/integration.js';

/**
 * Weather of the place where a device is (E8-04). Each device asks for its own, with the position
 * in the body: an address ends up in logs and in the browser history.
 */
export const WEATHER_PATH = '/api/weather';

export const PositionSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type Position = z.infer<typeof PositionSchema>;

// `+ 0` turns -0 into 0, so both sides of the line are the same place.
const twoDecimals = (value: number) => Math.round(value * 100) / 100 + 0;

/** Two decimal places, about 1 km: enough for the weather, and not the exact address. */
export function roundPosition({ latitude, longitude }: Position): Position {
  return { latitude: twoDecimals(latitude), longitude: twoDecimals(longitude) };
}

/**
 * Body of `POST /api/weather`. A device sends null first, before it asks for the permission: a
 * simulated server answers with its fake weather, and a real one says `not_configured`.
 */
export const WeatherRequestSchema = z.object({ position: PositionSchema.nullable() }).strict();
export type WeatherRequest = z.infer<typeof WeatherRequestSchema>;

/** Name of a city as it goes to the screen. */
export const PlaceNameSchema = z.string().trim().min(1).max(100);

export const WeatherResponseSchema = IntegrationStateSchema.extend({
  data: WeatherSchema.nullable(),
  /** The municipality of the position. Absent while it is not known, or where there is none. */
  placeName: PlaceNameSchema.optional(),
  /** The server runs with invented data: no position is needed and the card says so. */
  simulated: z.boolean(),
  /** When it is worth asking again: before that the answer would be this same one. */
  refreshInMs: z.number().int().nonnegative(),
});
export type WeatherResponse = z.infer<typeof WeatherResponseSchema>;
