import { getZonedParts, type DateInput } from '@hd/shared';
import type { ConnectionStatus } from '../ws/index.js';
import type { ClimaData } from './cards/clima/clima-state.js';
import type { SeuDiaData } from './cards/seu-dia/seu-dia-state.js';
import type { TarefasData } from './cards/tarefas/tarefas-state.js';
import type { CardState, HomeMode } from './cards/types.js';

// Night mode of the Início (InicioFull_Noite): from 21:00 until 04:59 in America/Sao_Paulo.
// Provisional: the maintainer may change it; the design only shows 22:40. Change it only here.
export const NIGHT_LIMITS = { from: 21, until: 5 } as const;

export function isNight(input: DateInput): boolean {
  const { hour } = getZonedParts(input);
  return hour >= NIGHT_LIMITS.from || hour < NIGHT_LIMITS.until;
}

export const CARD_IDS = ['seuDia', 'clima', 'spotify', 'casa', 'tarefas'] as const;
export type CardId = (typeof CARD_IDS)[number];

export type CardStates = Record<Exclude<CardId, 'seuDia' | 'clima' | 'tarefas'>, CardState> & {
  seuDia: CardState<SeuDiaData>;
  clima: CardState<ClimaData>;
  tarefas: CardState<TarefasData>;
};

/**
 * Status of one card from what the hub sent. With data it is `ready` (also while the socket is
 * down: the screen keeps the last data). Without data it is `error` once the connection is
 * given up (`offline`) and `loading` while there is still hope of getting it.
 */
export function resolveCardState(
  hasData: boolean,
  data: unknown,
  connection: ConnectionStatus,
): CardState {
  if (hasData) return { status: 'ready', data };
  return { status: connection === 'offline' ? 'error' : 'loading' };
}

/** Which whole-screen variation applies (precedence: no internet, all loading, night, day). */
export function getHomeMode(
  states: CardStates,
  connection: ConnectionStatus,
  now: DateInput,
): HomeMode {
  const all = CARD_IDS.map((id) => states[id].status);
  if (connection === 'offline' && all.every((s) => s !== 'ready')) return 'offline';
  if (all.every((s) => s === 'loading')) return 'loading';
  return isNight(now) ? 'night' : 'day';
}
