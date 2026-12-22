import { CARD_IDS, type CardStates } from './home-mode.js';
import type { CardState, CardStatus, ClimaData, HomeMode } from './cards/index.js';
import type { TaskActions } from '../tasks/index.js';
import type { LocationStatus } from '../weather/index.js';
import { DIA_SAMPLES } from './day-samples.js';
import { TAREFAS_SAMPLES } from './task-samples.js';
import { climaSample, WEATHER_SAMPLE_NAMES } from './weather-samples.js';

// Development only: `/?estado=<nome>` draws a whole-screen state of the design without a server,
// to look at it in the browser. No data, only the status of each card, except the ones with
// content, which have invented data (`clima-chuva`, `dia-normal`, `tarefas-muitas`, ...). Not used in production (HomeScreen checks
// `import.meta.env.DEV`, so the bundler drops it).
type Preview = { states: CardStates; mode: HomeMode; location?: LocationStatus };
/** The taps do nothing in a preview: they must not reach a real server. */
type InertPreview = Preview & { taskActions: TaskActions | undefined };

const HOUR_MS = 3_600_000;

const all = (status: CardStatus, clima: CardState<ClimaData>): CardStates =>
  ({ ...Object.fromEntries(CARD_IDS.map((id) => [id, { status }])), clima }) as CardStates;

export function readPreview(search: string, now = Date.now()): InertPreview | null {
  const preview = findPreview(search, now);
  return preview && { ...preview, taskActions: undefined };
}

function findPreview(search: string, now: number): Preview | null {
  const name = new URLSearchParams(search).get('estado');
  const day = (clima: CardState<ClimaData>): Preview => ({
    states: {
      ...all('ready', clima),
      spotify: { status: 'soon' },
      casa: { status: 'soon' },
      seuDia: DIA_SAMPLES['normal']!,
      tarefas: TAREFAS_SAMPLES['normal']!(now),
    },
    mode: 'day',
  });

  const sample = WEATHER_SAMPLE_NAMES.find((id) => name === `clima-${id}`);
  if (sample) return day({ status: 'ready', data: climaSample(sample, now) });

  const tarefas = name?.startsWith('tarefas-') && TAREFAS_SAMPLES[name.slice('tarefas-'.length)];
  if (tarefas) {
    const { states, mode } = day({ status: 'ready', data: climaSample('sol', now) });
    return { states: { ...states, tarefas: tarefas(now) }, mode };
  }

  const seuDia = name?.startsWith('dia-') && DIA_SAMPLES[name.slice('dia-'.length)];
  if (seuDia) {
    const { states, mode } = day({ status: 'ready', data: climaSample('sol', now) });
    return { states: { ...states, seuDia }, mode };
  }

  switch (name) {
    case 'carregando':
      return { states: all('loading', { status: 'loading' }), mode: 'loading' };
    case 'sem-internet':
      return { states: all('error', { status: 'error' }), mode: 'offline' };
    case 'dia-livre':
      return {
        states: {
          ...all('empty', { status: 'ready', data: climaSample('parcial', now) }),
          seuDia: DIA_SAMPLES['vazio']!,
        },
        mode: 'day',
      };
    case 'dia-cheio': {
      const { states, mode } = day({ status: 'ready', data: climaSample('sol', now) });
      return {
        states: {
          ...states,
          seuDia: DIA_SAMPLES['muitos']!,
          tarefas: TAREFAS_SAMPLES['muitas']!(now),
        },
        mode,
      };
    }
    case 'noite': {
      const { states } = day({ status: 'ready', data: climaSample('noite', now) });
      return { states: { ...states, seuDia: DIA_SAMPLES['fim']! }, mode: 'night' };
    }
    case 'um-com-erro':
      return day({ status: 'error' });
    case 'clima-simulado':
      return day({ status: 'ready', data: climaSample('sol', now, { simulated: true }) });
    case 'clima-local-aguardando':
      return { ...day({ status: 'empty' }), location: 'asking' };
    case 'clima-local-indisponivel':
      return { ...day({ status: 'empty' }), location: 'unavailable' };
    case 'clima-local-pedindo':
      return { ...day({ status: 'empty' }), location: 'requesting' };
    case 'clima-local-bloqueado':
      return { ...day({ status: 'empty' }), location: 'denied' };
    case 'clima-antigo':
      return day({
        status: 'ready',
        data: climaSample('noite-com-chuva', now, { stale: true, ageMs: 3 * HOUR_MS }),
      });
    default:
      return null;
  }
}
