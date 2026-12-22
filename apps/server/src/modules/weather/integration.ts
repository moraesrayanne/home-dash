import type { Settings, Weather } from '@hd/shared';
import type { IntegrationRunner, IntegrationSpec } from '../../platform/scheduler/index.js';
import type { WeatherProvider } from './ports.js';

const KEY = 'weather';

/** Polls the forecast and publishes it as `weather.updated`. The interval is read on every use. */
export function weatherIntegration(
  provider: WeatherProvider,
  intervalMs: () => number,
): IntegrationSpec<Weather> {
  return {
    key: KEY,
    message: 'weather.updated',
    fetch: (signal) => provider.getWeather(signal),
    get intervalMs() {
      return intervalMs();
    },
    timeoutMs: 10_000,
  };
}

/** Applies a settings change without a restart. Renaming the city alone fetches nothing. */
export function refreshWeatherOnChange(
  runner: Pick<IntegrationRunner, 'invalidate' | 'runNow'>,
  current: Settings,
  previous: Settings,
): void {
  const moved =
    current.weather.latitude !== previous.weather.latitude ||
    current.weather.longitude !== previous.weather.longitude;
  if (moved) void runner.invalidate(KEY);
  // Running now also schedules the next run with the new interval.
  else if (current.intervals.weatherSeconds !== previous.intervals.weatherSeconds)
    void runner.runNow(KEY);
}
