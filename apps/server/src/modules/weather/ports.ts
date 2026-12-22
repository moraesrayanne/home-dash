import type { Position, Weather } from '@hd/shared';

/** Where the forecast comes from (Open-Meteo, a fake...). */
export interface WeatherProvider {
  /** Current conditions, today, and 12 hours starting at the current one, at `position`. */
  getWeather(position: Position, signal?: AbortSignal): Promise<Weather>;
}

/** Where the name of a place comes from (Nominatim, a fake...). */
export interface PlaceNameProvider {
  /** The municipality at `position`; null where there is none, like at sea. */
  getPlaceName(position: Position, signal?: AbortSignal): Promise<string | null>;
}
