import type { Weather } from '@hd/shared';

/** Where the forecast comes from (Open-Meteo, a fake...). The location is the provider's config. */
export interface WeatherProvider {
  /** Current conditions plus the next 12 hours, one entry per hour. */
  getWeather(): Promise<Weather>;
}
