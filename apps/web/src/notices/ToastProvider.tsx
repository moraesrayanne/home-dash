import { NoticePayloadSchema, type NoticePayload } from '@hd/shared';
import { createContext, useCallback, useContext, useMemo, useReducer, useRef } from 'react';
import type { ReactNode } from 'react';
import { useNoticeStream } from '../ws/index.js';
import { DEFAULT_DURATION_MS, EMPTY_QUEUE, queueReducer } from './queue.js';
import { ToastViewport } from './ToastViewport.js';

/** What a screen passes to `useNotify()`. Same shape as the server's `notice` message. */
export type NoticeInput = NoticePayload;

const NotifyContext = createContext<((notice: NoticeInput) => void) | null>(null);

/**
 * Owns the queue of toasts and draws them over the screen. Notices from the server arrive
 * through the WebSocket (when there is a `<WsProvider>` above); the app itself raises them
 * with `useNotify()` (a command that failed, a scene that ran).
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [queue, dispatch] = useReducer(queueReducer, EMPTY_QUEUE);
  const nextId = useRef(1);

  const notify = useCallback((notice: NoticeInput) => {
    // Same limits as the server contract, so a local notice cannot be sloppier than a remote one.
    const parsed = NoticePayloadSchema.safeParse(notice);
    if (!parsed.success) return;
    const { level, text, durationMs } = parsed.data;
    dispatch({
      type: 'push',
      toast: {
        id: nextId.current++,
        level,
        text,
        durationMs: durationMs ?? DEFAULT_DURATION_MS[level],
      },
    });
  }, []);

  useNoticeStream(notify);
  const dismiss = useCallback((id: number) => dispatch({ type: 'dismiss', id }), []);
  const value = useMemo(() => notify, [notify]);

  return (
    <NotifyContext.Provider value={value}>
      {children}
      <ToastViewport toasts={queue.visible} onDismiss={dismiss} />
    </NotifyContext.Provider>
  );
}

/** `notify({ level, text, durationMs? })`: shows a toast. Needs a `<ToastProvider>`. */
export function useNotify(): (notice: NoticeInput) => void {
  const notify = useContext(NotifyContext);
  if (notify === null) throw new Error('useNotify needs a <ToastProvider>');
  return notify;
}
