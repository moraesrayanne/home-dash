import { ConnectionsSchema, type GoogleStatus } from '@hd/shared';
import { useMemo } from 'react';
import { latestState, useOptionalWsState } from '../ws/index.js';

/** State of the Google account, or `undefined` while the server has not said. */
export function useGoogleStatus(): GoogleStatus | undefined {
  const messages = useOptionalWsState()?.messages;
  return useMemo(() => {
    const state = latestState(messages ?? {}, 'connections.updated', 'connections');
    return ConnectionsSchema.safeParse(state).data?.google.status;
  }, [messages]);
}
