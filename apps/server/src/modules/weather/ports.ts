import type { Weather } from '@hd/shared';

/** Where the forecast comes from (Open-Meteo, a fake...). The location is the provider's config. */
export interface WeatherProvider {
  /** Current conditions, today, and 12 hours starting at the current one. */
  getWeather(signal?: AbortSignal): Promise<Weather>;
}
