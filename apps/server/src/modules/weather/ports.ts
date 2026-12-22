import type { Position, Weather } from '@hd/shared';

/** Where the forecast comes from (Open-Meteo, a fake...). */
export interface WeatherProvider {
  /** Current conditions, today, and 12 hours starting at the current one, at `position`. */
  getWeather(position: Position, signal?: AbortSignal): Promise<Weather>;
}
