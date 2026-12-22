import type { DataMessage, MessagesByType } from './client.js';

/**
 * Newest payload of one kind of data. It comes in its own message (`weather.updated`) and, after
 * every connection, inside the `snapshot` under a key (`weather`). A page that has just loaded
 * may only have the snapshot. Both times are from the clock of the server.
 */
export function latestState(
  messages: MessagesByType,
  type: Exclude<DataMessage['type'], 'snapshot'>,
  key: string,
): unknown {
  const update = messages[type];
  const { snapshot } = messages;
  const kept = snapshot?.payload[key];
  if (!update) return kept;
  if (!snapshot || kept === undefined) return update.payload;
  return snapshot.ts > update.ts ? kept : update.payload;
}
