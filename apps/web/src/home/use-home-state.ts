import { useDeviceWeather, type LocationStatus } from '../weather/index.js';
import { useOptionalWsState, type DataMessage } from '../ws/index.js';
import { resolveClimaState, type CardState, type HomeMode } from './cards/index.js';
import { useNow } from './use-now.js';
import { getHomeMode, resolveCardState, type CardId, type CardStates } from './home-mode.js';

// Which hub message feeds each card whose content is not built yet: any message makes it `ready`.
// Seu dia is not here: the server already sends the calendar, but the card that draws it comes in
// E6-04, which adds it. Clima is not here: its data is of this device and comes from a request (`weather/`).
const MESSAGE_OF: Record<Exclude<CardId, 'clima' | 'seuDia'>, DataMessage['type']> = {
  spotify: 'player.updated',
  casa: 'device.updated',
  tarefas: 'tasks.updated',
};

type HomeState = {
  states: CardStates;
  mode: HomeMode;
  location: LocationStatus;
  onRetry: Partial<Record<CardId, () => void>>;
};

/** Status of the five cards and the whole-screen mode, from the WebSocket client and the weather. */
export function useHomeState(): HomeState {
  const ws = useOptionalWsState();
  const now = useNow();
  const { retry, ...weather } = useDeviceWeather();
  const connection = ws?.status ?? 'connecting';
  const messages = ws?.messages;
  const of = (id: keyof typeof MESSAGE_OF): CardState => {
    const message = messages?.[MESSAGE_OF[id]];
    return resolveCardState(message !== undefined, message?.payload, connection);
  };
  const states: CardStates = {
    seuDia: resolveCardState(false, undefined, connection),
    clima: resolveClimaState(weather, connection),
    spotify: of('spotify'),
    casa: of('casa'),
    tarefas: of('tarefas'),
  };
  return {
    states,
    mode: getHomeMode(states, connection, now),
    location: weather.location,
    onRetry: { clima: retry },
  };
}
