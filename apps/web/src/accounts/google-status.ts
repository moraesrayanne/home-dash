import { ConnectionsSchema, type GoogleStatus } from '@hd/shared';
import { latestState, type MessagesByType } from '../ws/index.js';

/** State of the Google account in the last messages, or `undefined` while the server has not said. */
export function googleStatusOf(messages: MessagesByType): GoogleStatus | undefined {
  const state = latestState(messages, 'connections.updated', 'connections');
  return ConnectionsSchema.safeParse(state).data?.google.status;
}
