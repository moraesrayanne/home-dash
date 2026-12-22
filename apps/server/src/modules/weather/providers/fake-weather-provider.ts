import type { HourlyForecast, Weather, WeatherCondition } from '@hd/shared';
import type { WeatherProvider } from '../ports.js';

const HOUR = 3_600_000;
const CONDITIONS: WeatherCondition[] = ['clear', 'partly_cloudy', 'cloudy', 'rain'];

export interface FakeWeatherOptions {
  /** Clock; the forecast is a pure function of it. */
  now?: () => Date;
}

/** A gentle synthetic forecast, the same for the same clock. */
export class FakeWeatherProvider implements WeatherProvider {
  private readonly now: () => Date;

  constructor(options: FakeWeatherOptions = {}) {
    this.now = options.now ?? (() => new Date());
  }

  getWeather(): Promise<Weather> {
    const now = this.now();
    const hourStart = Math.floor(now.getTime() / HOUR) * HOUR;
    const hourly: HourlyForecast[] = Array.from({ length: 12 }, (_, i) => {
      const time = hourStart + (i + 1) * HOUR;
      const hour = new Date(time).getUTCHours();
      return {
        time: new Date(time).toISOString(),
        temperatureC: 22 + Math.round(6 * Math.sin(((hour - 9) / 24) * 2 * Math.PI)),
        condition: CONDITIONS[Math.floor(time / HOUR / 3) % CONDITIONS.length]!,
        precipitationChance: (hour * 7) % 60,
      };
    });
    return Promise.resolve({
      updatedAt: now.toISOString(),
      current: {
        temperatureC: 24,
        feelsLikeC: 25,
        condition: 'partly_cloudy',
        humidity: 60,
        windKmh: 12,
      },
      hourly,
    });
  }
}
