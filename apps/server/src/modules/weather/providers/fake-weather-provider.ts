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
    // Sun from 09:00 to 21:00 UTC (06:00 to 18:00 in Brasilia).
    const isDay = (time: number) => Math.abs(new Date(time).getUTCHours() - 14.5) < 6;
    const midnight = Math.floor((now.getTime() - 3 * HOUR) / (24 * HOUR)) * 24 * HOUR + 3 * HOUR;
    const hourly: HourlyForecast[] = Array.from({ length: 12 }, (_, i) => {
      const time = hourStart + i * HOUR;
      const hour = new Date(time).getUTCHours();
      return {
        time: new Date(time).toISOString(),
        temperatureC: 22 + Math.round(6 * Math.sin(((hour - 9) / 24) * 2 * Math.PI)),
        condition: CONDITIONS[Math.floor(time / HOUR / 3) % CONDITIONS.length]!,
        isDay: isDay(time),
        precipitationChance: (hour * 7) % 60,
      };
    });
    return Promise.resolve({
      updatedAt: now.toISOString(),
      current: {
        temperatureC: 24,
        feelsLikeC: 25,
        condition: 'partly_cloudy',
        isDay: isDay(now.getTime()),
        humidity: 60,
        windKmh: 12,
      },
      today: {
        maxC: 28,
        minC: 16,
        sunrise: new Date(midnight + 6 * HOUR).toISOString(),
        sunset: new Date(midnight + 18 * HOUR).toISOString(),
      },
      hourly,
    });
  }
}
