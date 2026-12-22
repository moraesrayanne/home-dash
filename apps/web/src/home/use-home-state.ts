import { useOptionalWsState, type DataMessage } from '../ws/index.js';
import { useNow } from './use-now.js';
import {
  CARD_IDS,
  getHomeMode,
  resolveCardState,
  type CardId,
  type CardStates,
} from './home-mode.js';
import type { HomeMode } from './cards/index.js';

// Which hub message feeds which card.
const MESSAGE_OF: Record<CardId, DataMessage['type']> = {
  seuDia: 'calendar.updated',
  clima: 'weather.updated',
  spotify: 'player.updated',
  casa: 'device.updated',
  tarefas: 'tasks.updated',
};

/** Status of the five cards and the whole-screen mode, from the WebSocket client state. */
export function useHomeState(): { states: CardStates; mode: HomeMode } {
  const ws = useOptionalWsState();
  const now = useNow();
  const connection = ws?.status ?? 'connecting';
  const states = Object.fromEntries(
    CARD_IDS.map((id) => {
      const message = ws?.messages[MESSAGE_OF[id]];
      return [id, resolveCardState(message !== undefined, message?.payload, connection)];
    }),
  ) as CardStates;
  return { states, mode: getHomeMode(states, connection, now) };
}
