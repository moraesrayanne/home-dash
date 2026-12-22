import { CARD_IDS, type CardId, type CardStates } from './home-mode.js';
import type { CardStatus, HomeMode } from './cards/index.js';

// Development only: `/?estado=<nome>` draws a whole-screen state of the design without a server,
// to look at it in the browser. No data: only the status of each card. Not used in production
// (HomeScreen checks `import.meta.env.DEV`, so the bundler drops it).
const ALL = (status: CardStatus): CardStates =>
  Object.fromEntries(CARD_IDS.map((id) => [id, { status }])) as CardStates;

const PRESETS: Record<string, { states: CardStates; mode: HomeMode }> = {
  carregando: { states: ALL('loading'), mode: 'loading' },
  'sem-internet': { states: ALL('error'), mode: 'offline' },
  'dia-livre': { states: ALL('empty'), mode: 'day' },
  'dia-cheio': { states: ALL('ready'), mode: 'day' },
  noite: { states: ALL('ready'), mode: 'night' },
  'um-com-erro': {
    states: { ...ALL('ready'), clima: { status: 'error' } } as Record<
      CardId,
      { status: CardStatus }
    >,
    mode: 'day',
  },
};

export function readPreview(search: string): { states: CardStates; mode: HomeMode } | null {
  const name = new URLSearchParams(search).get('estado');
  return name ? (PRESETS[name] ?? null) : null;
}
