// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { MessagesByType } from './client.js';
import { latestState } from './latest-state.js';

const update = (payload: unknown, ts: number) => ({
  type: 'player.updated' as const,
  payload,
  ts,
});
const snapshot = (payload: Record<string, unknown>, ts: number) => ({
  type: 'snapshot' as const,
  payload,
  ts,
});
const of = (messages: MessagesByType) => latestState(messages, 'player.updated', 'tasks');

describe('latestState', () => {
  it('is undefined before anything arrives', () => {
    expect(of({})).toBeUndefined();
    expect(of({ snapshot: snapshot({ calendar: 1 }, 1) })).toBeUndefined();
  });

  it('reads the snapshot of a page that has just loaded', () => {
    expect(of({ snapshot: snapshot({ tasks: 'kept' }, 1) })).toBe('kept');
  });

  it('prefers whichever the server sent last', () => {
    const kept = (ts: number) => snapshot({ tasks: 'kept' }, ts);
    expect(of({ snapshot: kept(1), 'player.updated': update('new', 2) })).toBe('new');
    expect(of({ snapshot: kept(2), 'player.updated': update('new', 2) })).toBe('new');
    expect(of({ snapshot: kept(3), 'player.updated': update('old', 2) })).toBe('kept');
  });

  it('keeps the last update when a newer snapshot says nothing about it', () => {
    expect(of({ snapshot: snapshot({}, 3), 'player.updated': update('last', 2) })).toBe('last');
  });
});
