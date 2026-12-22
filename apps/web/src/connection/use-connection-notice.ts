import { useEffect, useState } from 'react';
import { useHasWeather } from '../weather/index.js';
import { latestState, useOptionalWsState, type WsClientState } from '../ws/index.js';

/** A drop shorter than this shows nothing, so a blink of the network does not blink the screen. */
export const RECONNECTING_NOTICE_AFTER_MS = 3_000;

const WITHOUT_DATA = new Set([
  'snapshot',
  'settings.updated',
  'connections.updated',
  // Looked at by its content.
  'calendar.updated',
]);

const carriesData = (state: unknown): boolean =>
  typeof state === 'object' && state !== null && 'data' in state && Boolean(state.data);

/**
 * Whether some screen has data to keep, besides the weather. The screens draw the messages of each
 * module (see `useHomeState`) and the calendar and tasks of the snapshot; the rest of the snapshot, the settings
 * and the connected accounts do not put anything on them.
 */
function hasData(messages: WsClientState['messages']): boolean {
  if (carriesData(messages.snapshot?.payload['tasks'])) return true;
  if (carriesData(latestState(messages, 'calendar.updated', 'calendar'))) return true;
  return Object.keys(messages).some((type) => !WITHOUT_DATA.has(type));
}

type ConnectionNoticeState = {
  notice: 'none' | 'reconnecting' | 'offline';
  /** True when what is on screen is the last data from before the drop. */
  stale: boolean;
};

/** What the panel says about the connection, the same on every tab. */
export function useConnectionNotice(): ConnectionNoticeState {
  const ws = useOptionalWsState();
  const hasWeather = useHasWeather();
  const reconnecting = ws?.status === 'reconnecting';
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    if (!reconnecting) return;
    const timer = setTimeout(() => setWaited(true), RECONNECTING_NOTICE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setWaited(false);
    };
  }, [reconnecting]);

  const notice =
    ws?.status === 'offline' ? 'offline' : reconnecting && waited ? 'reconnecting' : 'none';
  const kept = hasWeather || (ws !== null && hasData(ws.messages));
  return { notice, stale: notice !== 'none' && kept };
}
