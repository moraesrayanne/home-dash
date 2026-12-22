import { IntegrationStateSchema, SettingsSchema, WeatherSchema, type Weather } from '@hd/shared';
import { latestState, type ConnectionStatus, type MessagesByType } from '../../../ws/index.js';
import type { CardState } from '../types.js';

export type ClimaData = {
  weather: Weather;
  /** The server could not refresh this value: the card tells when it is from. */
  stale: boolean;
  /** Name of the place; null when the location was saved without one. */
  city: string | null;
};

const WeatherStateSchema = IntegrationStateSchema.extend({ data: WeatherSchema.nullable() });

/**
 * State of the weather card. `empty` is "no location saved yet", which is a question and not a
 * failure. A value that belonged to the previous place was dropped by the server and the new one
 * is on its way: that is loading.
 */
export function resolveClimaState(
  messages: MessagesByType,
  connection: ConnectionStatus,
): CardState<ClimaData> {
  const waiting = { status: connection === 'offline' ? 'error' : 'loading' } as const;
  const received = latestState(messages, 'weather.updated', 'weather');
  if (received === undefined) return waiting;

  const parsed = WeatherStateSchema.safeParse(received);
  if (!parsed.success) return { status: 'error' };
  const { status, data, cause } = parsed.data;
  if (data === null) {
    if (cause === 'not_configured') return { status: 'empty' };
    return cause === 'source_changed' ? waiting : { status: 'error' };
  }

  const settings = SettingsSchema.safeParse(latestState(messages, 'settings.updated', 'settings'));
  return {
    status: 'ready',
    data: {
      weather: data,
      stale: status !== 'ok',
      city: settings.data?.weather.city ?? null,
    },
  };
}
