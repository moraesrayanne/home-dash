import { IntegrationStateSchema, TaskSchema, type NoticePayload, type Task } from '@hd/shared';
import { z } from 'zod';
import { googleStatusOf } from '../accounts/google-status.js';
import { latestState, type Command, type WsClient } from '../ws/index.js';

/** Without an answer for this long, the screen goes back to what the server last said. */
export const CONFIRM_MS = 10_000;
/** How long "Desfazer" stays on screen. After that, tapping the done task still reopens it. */
export const UNDO_MS = 6_000;
/** A second tap on the same task within this time is the same tap. */
export const DOUBLE_TAP_MS = 500;
/** A tapped row waits this long before moving, so that no other row slides under the finger. */
export const HOLD_MS = 700;

const TasksStateSchema = IntegrationStateSchema.extend({ data: z.array(TaskSchema).nullable() });
export type TasksState = z.infer<typeof TasksStateSchema>;

/**
 * `offline`: nothing was sent. `failed`: no confirmation, but it keeps watching, because a late one
 * still turns it into `idle` and makes `added` grow.
 */
export type Adding = 'idle' | 'sending' | 'offline' | 'failed';

export type TasksView = {
  /** Last state of the integration; `invalid` when it does not follow the contract. */
  server: TasksState | 'invalid' | undefined;
  /** The list to draw: open tasks first, with what was tapped already applied. */
  tasks: Task[];
  /** A row that was just tapped has not moved to its new place yet. */
  settling: boolean;
  /** The task that "Desfazer" would reopen. */
  undo: Task | null;
  adding: Adding;
  /** Grows with every task whose creation was confirmed. */
  added: number;
  /** What the last tap did, for the screen reader. */
  said: string;
};

export type TaskActions = {
  toggle(id: string, done: boolean): void;
  undo(): void;
  dismissUndo(): void;
  /** False, with a notice, when nothing can be written now. */
  canWrite(): boolean;
  add(title: string): void;
  /** Stops following the creation. It does not cancel what was already sent. */
  forgetAdd(): void;
};

/**
 * One command on its way. At most one per task: a change of mind waits in `want` for the answer,
 * so the answer to the first command is never taken for the answer to the second.
 */
type Flight = {
  want: boolean;
  sent: boolean;
  /** The connection dropped after sending: the next snapshot tells what really happened. */
  dropped: boolean;
  /** The server listed the task unchanged since: an old list or a refusal. */
  unchanged: boolean;
  /** The server raised an error since. With `unchanged`, it is a refusal. */
  error: boolean;
  timer: ReturnType<typeof setTimeout>;
};

const MESSAGES = {
  offline: 'Sem conexão com o servidor. As tarefas não podem ser alteradas agora.',
  account: 'Conecte o Google de novo para alterar as tarefas.',
  toggle: 'O servidor não confirmou a mudança na tarefa. Confira a lista e tente de novo.',
};

const sameTitle = (a: string, b: string) =>
  a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();

export type TaskStore = ReturnType<typeof createTaskStore>;

/** Tasks as the screen shows them: the last list of the server plus the taps not confirmed yet. */
export function createTaskStore(client: WsClient, notify: (notice: NoticePayload) => void) {
  const listeners = new Set<() => void>();
  const flights = new Map<string, Flight>();
  /** Position (done or not) of the rows that were just tapped and have not moved yet. */
  const held = new Map<string, boolean>();
  let raw: unknown;
  let server: TasksView['server'];
  let undo: TasksView['undo'] = null;
  let creation: { title: string; known: Set<string>; status: Exclude<Adding, 'idle'> } | null =
    null;
  let added = 0;
  let said = '';
  let lastTap: { id: string; at: number } | null = null;
  let holdTimer: ReturnType<typeof setTimeout> | undefined;
  let undoTimer: ReturnType<typeof setTimeout> | undefined;
  let addTimer: ReturnType<typeof setTimeout> | undefined;
  let view: TasksView = { server, tasks: [], settling: false, undo, adding: 'idle', added, said };

  const serverTasks = () => (server && server !== 'invalid' && server.data) || [];
  const isDone = (task: Task) => flights.get(task.id)?.want ?? task.done;

  const publish = () => {
    const shown = serverTasks().map((task) => ({ ...task, done: isDone(task) }));
    const last = (task: Task) => held.get(task.id) ?? task.done;
    const tasks = [...shown.filter((t) => !last(t)), ...shown.filter(last)];
    const settling = held.size > 0;
    view = { server, tasks, settling, undo, adding: creation?.status ?? 'idle', added, said };
    listeners.forEach((listener) => listener());
  };

  const send = (command: Command) => client.send(command);
  const warn = (text: string) => notify({ level: 'warn', text });

  const setUndo = (task: Task | null) => {
    clearTimeout(undoTimer);
    undo = task;
    if (task) undoTimer = setTimeout(() => (setUndo(null), publish()), UNDO_MS);
  };

  const land = (id: string) => {
    clearTimeout(flights.get(id)?.timer);
    flights.delete(id);
  };

  /** The command did not work: back to what the server says. */
  const revert = (id: string, tell: boolean) => {
    const flight = flights.get(id);
    if (!flight) return;
    land(id);
    if (undo?.id === id) setUndo(null);
    // A change of mind that asked for what the server already has is not a failure.
    if (tell && flight.want === flight.sent) warn(MESSAGES.toggle);
  };

  const launch = (id: string, done: boolean): boolean => {
    if (!send({ type: 'task.toggle', payload: { id, done } })) return false;
    land(id);
    flights.set(id, {
      want: done,
      sent: done,
      dropped: false,
      unchanged: false,
      error: false,
      timer: setTimeout(() => (revert(id, true), publish()), CONFIRM_MS),
    });
    return true;
  };

  const receiveList = (fromSnapshot: boolean) => {
    const byId = new Map(serverTasks().map((task) => [task.id, task]));
    for (const [id, flight] of [...flights]) {
      const task = byId.get(id);
      if (!task) land(id);
      else if (task.done === flight.sent) {
        const { want } = flight;
        land(id);
        if (want !== task.done && !launch(id, want)) warn(MESSAGES.offline);
      } else if (flight.dropped && fromSnapshot) revert(id, true);
      else {
        flight.unchanged = true;
        if (flight.error) revert(id, false);
      }
    }
    if (undo && !byId.has(undo.id)) setUndo(null);

    const wanted = creation;
    if (wanted) {
      const isNew = (t: Task) => !wanted.known.has(t.id) && sameTitle(t.title, wanted.title);
      if (serverTasks().some(isNew)) {
        clearTimeout(addTimer);
        creation = null;
        added += 1;
        said = `Tarefa adicionada: ${wanted.title}`;
      }
    }
  };

  const failAdd = () => {
    clearTimeout(addTimer);
    if (creation) creation = { ...creation, status: 'failed' };
  };

  const sync = () => {
    const { status, messages } = client.getState();
    if (status !== 'online') flights.forEach((flight) => (flight.dropped = true));
    const next = latestState(messages, 'tasks.updated', 'tasks');
    if (next === raw) return;
    raw = next;
    server =
      next === undefined
        ? undefined
        : (TasksStateSchema.safeParse(next).data ?? ('invalid' as const));
    receiveList(messages.snapshot?.payload['tasks'] === next);
    publish();
  };

  const onNotice = (notice: NoticePayload) => {
    if (notice.level !== 'error') return;
    for (const [id, flight] of [...flights]) {
      flight.error = true;
      if (flight.unchanged) revert(id, false);
    }
    if (creation?.status === 'sending') failAdd();
    publish();
  };

  const actions: TaskActions = {
    canWrite() {
      const { status, messages } = client.getState();
      const google = googleStatusOf(messages);
      const refusal =
        status !== 'online'
          ? MESSAGES.offline
          : google === 'needs_reauth' || google === 'disconnected'
            ? MESSAGES.account
            : null;
      if (refusal) warn(refusal);
      return refusal === null;
    },
    toggle(id, done) {
      const task = serverTasks().find((t) => t.id === id);
      const now = Date.now();
      if (!task || isDone(task) === done) return;
      if (lastTap?.id === id && now - lastTap.at < DOUBLE_TAP_MS) return;
      if (!actions.canWrite()) return;

      const flight = flights.get(id);
      if (flight) flight.want = done;
      else if (!launch(id, done)) return warn(MESSAGES.offline);

      lastTap = { id, at: now };
      if (!held.has(id)) held.set(id, !done);
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => (held.clear(), publish()), HOLD_MS);
      said = `${done ? 'Concluída' : 'Reaberta'}: ${task.title}`;
      if (done) setUndo({ ...task, done });
      else if (undo?.id === id) setUndo(null);
      publish();
    },
    undo() {
      if (!undo) return;
      lastTap = null; // a quick "Desfazer" is not a double tap on the row
      actions.toggle(undo.id, false);
    },
    dismissUndo() {
      setUndo(null);
      publish();
    },
    add(title) {
      if (creation?.status === 'sending') return;
      // A retry keeps the first list: the first attempt may still show up late.
      const known =
        creation && sameTitle(creation.title, title)
          ? creation.known
          : new Set(serverTasks().map((t) => t.id));
      const sent = send({ type: 'task.add', payload: { title } });
      creation = { title, known, status: sent ? 'sending' : 'offline' };
      clearTimeout(addTimer);
      if (sent) addTimer = setTimeout(() => (failAdd(), publish()), CONFIRM_MS);
      publish();
    },
    forgetAdd() {
      clearTimeout(addTimer);
      creation = null;
      publish();
    },
  };

  return {
    actions,
    getView: () => view,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Follows the connection until the returned function is called. */
    start() {
      const stopState = client.subscribe(sync);
      const stopNotices = client.onNotice(onNotice);
      sync();
      return () => {
        stopState();
        stopNotices();
        [...flights.keys()].forEach(land);
        [holdTimer, undoTimer, addTimer].forEach(clearTimeout);
        held.clear();
        undo = null;
        creation = null;
        publish();
      };
    },
  };
}
