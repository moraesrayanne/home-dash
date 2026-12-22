import { useMemo } from 'react';
import { useOptionalWsState, type DataMessage } from '../ws/index.js';
import { resolveClimaState, type CardState, type HomeMode } from './cards/index.js';
import { useNow } from './use-now.js';
import { getHomeMode, resolveCardState, type CardId, type CardStates } from './home-mode.js';

// Which hub message feeds each card whose content is not built yet: any message makes it `ready`.
// A card with real content reads the state of its integration instead, like Clima.
const MESSAGE_OF: Record<Exclude<CardId, 'clima'>, DataMessage['type']> = {
  seuDia: 'calendar.updated',
  spotify: 'player.updated',
  casa: 'device.updated',
  tarefas: 'tasks.updated',
};

/** Status of the five cards and the whole-screen mode, from the WebSocket client state. */
export function useHomeState(): { states: CardStates; mode: HomeMode } {
  const ws = useOptionalWsState();
  const now = useNow();
  const connection = ws?.status ?? 'connecting';
  const messages = ws?.messages;
  const of = (id: keyof typeof MESSAGE_OF): CardState => {
    const message = messages?.[MESSAGE_OF[id]];
    return resolveCardState(message !== undefined, message?.payload, connection);
  };
  const clima = useMemo(
    () => resolveClimaState(messages ?? {}, connection),
    [messages, connection],
  );
  const states: CardStates = {
    seuDia: of('seuDia'),
    clima,
    spotify: of('spotify'),
    casa: of('casa'),
    tarefas: of('tarefas'),
  };
  return { states, mode: getHomeMode(states, connection, now) };
}
