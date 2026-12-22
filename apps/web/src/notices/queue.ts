import type { NoticeLevel } from '@hd/shared';

/** How many toasts are on screen at once; the rest wait their turn. */
export const MAX_VISIBLE = 3;
/** How many wait. Past this the least important (and then the newest) are dropped. */
export const MAX_WAITING = 8;

/** Time on screen when the server does not say, by level. Errors stay longer to be read. */
export const DEFAULT_DURATION_MS: Record<NoticeLevel, number> = {
  info: 4_000,
  success: 4_000,
  warn: 6_000,
  error: 8_000,
};

/** Higher goes first in the queue. */
export const PRIORITY: Record<NoticeLevel, number> = { error: 3, warn: 2, success: 1, info: 0 };

export type Toast = { id: number; level: NoticeLevel; text: string; durationMs: number };

export type QueueState = { visible: Toast[]; waiting: Toast[] };
export type QueueAction = { type: 'push'; toast: Toast } | { type: 'dismiss'; id: number };

export const EMPTY_QUEUE: QueueState = { visible: [], waiting: [] };

const same = (a: Toast, b: Toast) => a.level === b.level && a.text === b.text;

/**
 * Rules: an identical toast already shown or waiting is ignored; a free slot shows it at once;
 * when full, it waits behind equal or higher priority toasts; and a more important one than
 * everything shown replaces the oldest of the least important (so an error is never stuck
 * behind "Luz ligada").
 */
export function queueReducer(state: QueueState, action: QueueAction): QueueState {
  if (action.type === 'dismiss') {
    const visible = state.visible.filter((t) => t.id !== action.id);
    const waiting = state.waiting.filter((t) => t.id !== action.id);
    if (visible.length === state.visible.length && waiting.length === state.waiting.length) {
      return state;
    }
    const room = MAX_VISIBLE - visible.length;
    return { visible: [...visible, ...waiting.slice(0, room)], waiting: waiting.slice(room) };
  }

  const { toast } = action;
  if ([...state.visible, ...state.waiting].some((t) => same(t, toast))) return state;
  if (state.visible.length < MAX_VISIBLE) {
    return { ...state, visible: [...state.visible, toast] };
  }

  const lowest = Math.min(...state.visible.map((t) => PRIORITY[t.level]));
  if (PRIORITY[toast.level] > lowest) {
    const evict = state.visible.find((t) => PRIORITY[t.level] === lowest)!;
    return { ...state, visible: [...state.visible.filter((t) => t !== evict), toast] };
  }

  const at = state.waiting.findIndex((t) => PRIORITY[t.level] < PRIORITY[toast.level]);
  const waiting =
    at === -1
      ? [...state.waiting, toast]
      : [...state.waiting.slice(0, at), toast, ...state.waiting.slice(at)];
  return { ...state, waiting: waiting.slice(0, MAX_WAITING) };
}
