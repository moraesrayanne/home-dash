import { CARD_IDS, type CardStates } from './home-mode.js';
import type { CardState, CardStatus, ClimaData, DeviceLocation, HomeMode } from './cards/index.js';
import { climaSample, WEATHER_SAMPLE_NAMES } from './weather-samples.js';

// Development only: `/?estado=<nome>` draws a whole-screen state of the design without a server,
// to look at it in the browser. No data, only the status of each card, except the weather, which
// has invented readings (`clima-chuva`, ...). Not used in production (HomeScreen checks
// `import.meta.env.DEV`, so the bundler drops it).
type Preview = { states: CardStates; mode: HomeMode; location?: DeviceLocation };

const HOUR_MS = 3_600_000;

const all = (status: CardStatus, clima: CardState<ClimaData>): CardStates =>
  ({ ...Object.fromEntries(CARD_IDS.map((id) => [id, { status }])), clima }) as CardStates;

export function readPreview(search: string, now = Date.now()): Preview | null {
  const name = new URLSearchParams(search).get('estado');
  const day = (clima: CardState<ClimaData>): Preview => ({
    states: all('ready', clima),
    mode: 'day',
  });

  const sample = WEATHER_SAMPLE_NAMES.find((id) => name === `clima-${id}`);
  if (sample) return day({ status: 'ready', data: climaSample(sample, now) });

  switch (name) {
    case 'carregando':
      return { states: all('loading', { status: 'loading' }), mode: 'loading' };
    case 'sem-internet':
      return { states: all('error', { status: 'error' }), mode: 'offline' };
    case 'dia-livre':
      return {
        states: all('empty', { status: 'ready', data: climaSample('parcial', now) }),
        mode: 'day',
      };
    case 'dia-cheio':
      return day({ status: 'ready', data: climaSample('sol', now) });
    case 'noite':
      return { ...day({ status: 'ready', data: climaSample('noite', now) }), mode: 'night' };
    case 'um-com-erro':
      return day({ status: 'error' });
    case 'clima-sem-local':
      return { ...day({ status: 'empty' }), location: { status: 'off', turnOn: () => {} } };
    case 'clima-local-pedindo':
      return { ...day({ status: 'empty' }), location: { status: 'requesting', turnOn: () => {} } };
    case 'clima-local-bloqueado':
      return { ...day({ status: 'empty' }), location: { status: 'denied', turnOn: () => {} } };
    case 'clima-antigo':
      return day({
        status: 'ready',
        data: climaSample('noite-com-chuva', now, {
          stale: true,
          city: null,
          ageMs: 3 * HOUR_MS,
        }),
      });
    default:
      return null;
  }
}
