import type { Weather } from '@hd/shared';
import type { DeviceWeather } from '../../../weather/index.js';
import type { ConnectionStatus } from '../../../ws/index.js';
import type { CardState } from '../types.js';

export type ClimaData = {
  weather: Weather;
  /** The city where the device is, when the server knows it. */
  placeName?: string | undefined;
  /** The server could not refresh this value: the card tells when it is from. */
  stale: boolean;
  /** Invented by a simulated server: the card says so instead of crediting the sources. */
  simulated: boolean;
};

/**
 * State of the weather card. `empty` is "no position of this device", which asks for something
 * from the user and is not a failure.
 */
export function resolveClimaState(
  { location, answer, failed }: DeviceWeather,
  connection: ConnectionStatus,
): CardState<ClimaData> {
  if (answer?.data) {
    const { data: weather, placeName, status, simulated } = answer;
    return { status: 'ready', data: { weather, placeName, stale: status !== 'ok', simulated } };
  }
  if (location !== 'locating' && location !== 'on') return { status: 'empty' };
  return { status: answer || failed || connection === 'offline' ? 'error' : 'loading' };
}
