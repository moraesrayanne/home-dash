import { useMemo } from 'react';
import { useGoogleStatus } from '../accounts/index.js';
import { useTasks, type TaskActions } from '../tasks/index.js';
import { useDeviceWeather, type LocationStatus } from '../weather/index.js';
import { latestState, useOptionalWsState } from '../ws/index.js';
import {
  parseCalendar,
  resolveClimaState,
  resolveSeuDiaState,
  resolveTarefasState,
  type CardState,
  type HomeMode,
} from './cards/index.js';
import { useNow } from './use-now.js';
import { getHomeMode, type CardId, type CardStates } from './home-mode.js';

// Spotify and Sua casa have no integration yet (epics E13 and E11): they say so instead of loading
// forever. When the epic lands, its card gets its state here like the others.
const SOON: CardState = { status: 'soon' };

type HomeState = {
  states: CardStates;
  mode: HomeMode;
  location: LocationStatus;
  taskActions: TaskActions | undefined;
  onRetry: Partial<Record<CardId, () => void>>;
};

/** Status of the five cards and the whole-screen mode, from the WebSocket client and the weather. */
export function useHomeState(): HomeState {
  const ws = useOptionalWsState();
  const now = useNow();
  const { retry, ...weather } = useDeviceWeather();
  const tasks = useTasks();
  const google = useGoogleStatus();
  const connection = ws?.status ?? 'connecting';
  const messages = ws?.messages;
  const received = latestState(messages ?? {}, 'calendar.updated', 'calendar');
  const calendar = useMemo(() => parseCalendar(received), [received]);
  const states: CardStates = {
    seuDia: resolveSeuDiaState(calendar, google, connection),
    clima: resolveClimaState(weather, connection),
    spotify: SOON,
    casa: SOON,
    tarefas: resolveTarefasState(tasks.view, google, connection),
  };
  return {
    states,
    mode: getHomeMode(states, connection, now),
    location: weather.location,
    taskActions: tasks.actions,
    onRetry: { clima: retry },
  };
}
