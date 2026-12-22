import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { useNotify } from '../notices/index.js';
import { useWsClient } from '../ws/index.js';
import { createTaskStore, type TaskActions, type TaskStore, type TasksView } from './store.js';

const TasksContext = createContext<TaskStore | null>(null);

/**
 * Keeps the tasks above the tabs, so a tap not confirmed yet survives a change of tab.
 * Needs a `<WsProvider>` and a `<ToastProvider>` above.
 */
export function TasksProvider({ children }: { children: ReactNode }) {
  const client = useWsClient();
  const notify = useNotify();
  const store = useMemo(() => createTaskStore(client, notify), [client, notify]);
  useEffect(() => store.start(), [store]);
  return <TasksContext.Provider value={store}>{children}</TasksContext.Provider>;
}

const NOTHING: TasksView = {
  server: undefined,
  tasks: [],
  settling: false,
  undo: null,
  adding: 'idle',
  added: 0,
  said: '',
};
const INERT = { subscribe: () => () => {}, getView: () => NOTHING };

/** The tasks and what can be done with them; nothing received and no actions without a provider. */
export function useTasks(): { view: TasksView; actions: TaskActions | undefined } {
  const store = useContext(TasksContext);
  const source = store ?? INERT;
  return { view: useSyncExternalStore(source.subscribe, source.getView), actions: store?.actions };
}
