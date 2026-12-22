import { useEffect, useState } from 'react';
import { useOptionalWsState, type WsClientState } from '../ws/index.js';

/** A drop shorter than this shows nothing, so a blink of the network does not blink the screen. */
export const RECONNECTING_NOTICE_AFTER_MS = 3_000;

/**
 * Whether some screen has data to keep. The screens draw the messages of each module (see
 * `useHomeState`); the snapshot and the settings do not put anything on them yet.
 */
function hasData(messages: WsClientState['messages']): boolean {
  return Object.keys(messages).some((type) => type !== 'snapshot' && type !== 'settings.updated');
}

type ConnectionNoticeState = {
  notice: 'none' | 'reconnecting' | 'offline';
  /** True when what is on screen is the last data from before the drop. */
  stale: boolean;
};

/** What the panel says about the connection, the same on every tab. */
export function useConnectionNotice(): ConnectionNoticeState {
  const ws = useOptionalWsState();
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
  return { notice, stale: notice !== 'none' && ws !== null && hasData(ws.messages) };
}
