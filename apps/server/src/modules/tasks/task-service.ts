import {
  type NoticePayload,
  type Task,
  type TaskAdd,
  TasksStateSchema,
  type TaskToggle,
} from '@hd/shared';
import { AppError } from '../../app/errors.js';
import { NotConfiguredError, ReauthRequiredError } from '../../core/index.js';
import type { IntegrationRunner, IntegrationSpec } from '../../platform/scheduler/index.js';
import type { HubClient } from '../../platform/ws-hub/index.js';
import { TaskWriteError, type TaskProvider } from './ports.js';
import { fitTasks, withAdded, withDone } from './task-list.js';

export const TASKS_KEY = 'tasks';

/** Three calls in a row, maybe more than one page each. */
const READ_TIMEOUT_MS = 45_000;
/** How long the result of a `commandId` is remembered. */
const COMMAND_MEMORY_MS = 10 * 60_000;
/** Without a `commandId`, the same title again this soon is a double tap. */
const DOUBLE_TAP_MS = 3_000;

export const NOTICES = {
  gone: 'Essa tarefa não está mais na lista.',
  notConfigured: 'Conecte a conta do Google para mudar as tarefas.',
  needsReauth: 'Reconecte a conta do Google. A mudança não foi salva.',
  offline: 'Sem conexão com o Google. A mudança não foi salva.',
  rateLimited: 'O Google recebeu pedidos demais. Tente de novo em alguns minutos.',
  toggleFailed: 'Não foi possível salvar a tarefa. Tente de novo.',
  addFailed: 'Não foi possível criar a tarefa. Tente de novo.',
  addUncertain: 'Não deu para confirmar se a tarefa foi criada. Confira a lista antes de repetir.',
  listChanged: 'A lista de tarefas mudou antes de confirmar. Confira se a mudança foi salva.',
} as const;

interface Read {
  /** Moment in `clock` when the read began. */
  at: number;
  tasks: Task[];
}

/** A task being written. `wanted` follows the latest request while a write is on its way. */
interface Toggle {
  wanted: boolean;
  clients: Set<HubClient>;
}

interface AddCommand {
  state: 'pending' | 'created' | 'uncertain';
  clients: Set<HubClient>;
  expiresAt: number;
}

export interface TaskServiceOptions {
  provider: TaskProvider;
  intervalMs: () => number;
  /** The list chosen when the server starts. */
  listId?: string | null;
  /** A function because the runner is built with the integration of this service. */
  runner: () => Pick<IntegrationRunner, 'get' | 'update' | 'runNow' | 'restart'>;
  /** Tells something to the tablet that asked. */
  notify: (client: HubClient, notice: NoticePayload) => void;
  /** Only counts and reasons: never a title or an id. */
  logger?: { warn(obj: object, msg: string): void };
  now?: () => number;
}

/**
 * The tasks of the panel: the reads of the runner and the commands of the tablets.
 *
 * `base` is what the provider is known to have. The published list is `base` plus the toggles
 * still being written, so giving up on one is just publishing again without it. A read that began
 * before a write ended may not know about it: what was written goes over that read.
 */
export class TaskService {
  private base: Task[] | null = null;
  private readonly toggles = new Map<string, Toggle>();
  private readonly commands = new Map<string, AddCommand>();
  /** What was written, until a read that began later brings it. */
  private readonly written = new Map<string, { at: number; done: boolean }>();
  private readonly added = new Map<string, { at: number; task: Task }>();
  /** Counts events, to tell which came first. */
  private clock = 0;
  private lastReadAt = 0;
  /** Aborted when the account or the list changes: nothing of the previous one may go on. */
  private source = new AbortController();
  private listId: string | null;
  private readonly now: () => number;

  constructor(private readonly options: TaskServiceOptions) {
    this.listId = options.listId ?? null;
    this.now = options.now ?? Date.now;
  }

  integration(): IntegrationSpec<Read> {
    return {
      key: TASKS_KEY,
      message: 'tasks.updated',
      intervalMs: this.options.intervalMs,
      timeoutMs: READ_TIMEOUT_MS,
      fetch: async (signal) => {
        const at = ++this.clock;
        this.lastReadAt = at;
        return { at, tasks: await this.options.provider.listTasks(signal) };
      },
      accept: (read) => this.accept(read),
      onForget: () => this.forget(),
    };
  }

  /** Another list in the settings: the previous one leaves the screen at once. */
  onListChosen(listId: string | null): void {
    if (listId === this.listId) return;
    this.listId = listId;
    void this.options.runner().restart(TASKS_KEY);
  }

  /** Returns at once; the outcome is the list published to everyone and maybe a notice. */
  toggle(client: HubClient, { id, done }: TaskToggle): void {
    const pending = this.toggles.get(id);
    if (pending) {
      pending.wanted = done;
      pending.clients.add(client);
      this.publish();
      return;
    }
    const task = this.load()?.find((t) => t.id === id);
    if (!task) {
      this.tell([client], NOTICES.gone);
    } else if (task.done !== done) {
      const toggle: Toggle = { wanted: done, clients: new Set([client]) };
      this.toggles.set(id, toggle);
      void this.writeToggle(id, toggle);
    }
    this.publish();
  }

  /** Returns at once. The task shows up when the provider confirms it, already with its real id. */
  add(client: HubClient, { title, commandId }: TaskAdd): void {
    for (const [key, { expiresAt }] of this.commands) {
      if (expiresAt <= this.now()) this.commands.delete(key);
    }
    const key = commandId === undefined ? `title:${title}` : `id:${commandId}`;
    const known = this.commands.get(key);
    if (known) {
      if (known.state === 'pending') known.clients.add(client);
      else if (known.state === 'created') this.publish();
      else this.tell([client], NOTICES.addUncertain);
      return;
    }
    const command: AddCommand = {
      state: 'pending',
      clients: new Set([client]),
      expiresAt: Number.POSITIVE_INFINITY,
    };
    this.commands.set(key, command);
    const memoryMs = commandId === undefined ? DOUBLE_TAP_MS : COMMAND_MEMORY_MS;
    void this.writeAdd(title, command).then((state) => {
      // It certainly was not created: the same command may be sent again.
      if (state === 'failed') this.commands.delete(key);
      else Object.assign(command, { state, expiresAt: this.now() + memoryMs });
    });
  }

  private async writeToggle(id: string, toggle: Toggle): Promise<void> {
    const { signal } = this.source;
    for (;;) {
      const { wanted } = toggle;
      let failure: unknown;
      try {
        await this.options.provider.setDone(id, wanted, signal);
      } catch (err) {
        failure = err ?? new Error('unknown');
      }
      if (signal.aborted) {
        this.tell(toggle.clients, NOTICES.listChanged);
        return;
      }
      if (failure === undefined) {
        this.written.set(id, { at: ++this.clock, done: wanted });
        if (this.base) this.base = withDone(this.base, id, wanted);
        // The user changed their mind on the way: the last request is still to be written.
        if (toggle.wanted !== wanted) continue;
        this.toggles.delete(id);
        this.publish();
        return;
      }

      const uncertain = isUncertain(failure);
      this.logFailure('toggle', failure);
      if (toggle.wanted !== wanted) {
        // What failed is not wanted anymore. Without a doubt about it, there may be nothing to do.
        const actual = this.base?.find((t) => t.id === id)?.done;
        if (uncertain || actual !== toggle.wanted) continue;
        this.toggles.delete(id);
        this.publish();
        return;
      }
      this.toggles.delete(id);
      if (isNotFound(failure)) this.base = this.base?.filter((t) => t.id !== id) ?? null;
      this.publish();
      this.tell(toggle.clients, noticeOf(failure, NOTICES.toggleFailed));
      if (uncertain || isNotFound(failure)) await this.refresh();
      return;
    }
  }

  private async writeAdd(
    title: string,
    { clients }: AddCommand,
  ): Promise<'created' | 'uncertain' | 'failed'> {
    const { signal } = this.source;
    try {
      const task = await this.options.provider.addTask(title, signal);
      // Created, but in a list that is not the one on screen anymore.
      if (signal.aborted) return 'created';
      this.added.set(task.id, { at: ++this.clock, task });
      const tasks = this.load();
      if (tasks) {
        this.base = withAdded(tasks, task);
        this.publish();
      } else {
        void this.refresh();
      }
      return 'created';
    } catch (err) {
      const uncertain = isUncertain(err);
      this.logFailure('add', err);
      if (signal.aborted) {
        this.tell(clients, NOTICES.listChanged);
      } else {
        this.publish();
        this.tell(clients, uncertain ? NOTICES.addUncertain : noticeOf(err, NOTICES.addFailed));
        // If it was created after all, it shows up.
        if (uncertain) void this.refresh();
      }
      return uncertain ? 'uncertain' : 'failed';
    }
  }

  private accept({ at, tasks }: Read): Task[] {
    let base = tasks;
    for (const [id, added] of this.added) {
      if (added.at < at) this.added.delete(id);
      else base = withAdded(base, added.task);
    }
    for (const [id, written] of this.written) {
      if (written.at < at) this.written.delete(id);
      else base = withDone(base, id, written.done);
    }
    this.base = base;
    const shown = this.shown(base);
    const dropped = base.length - shown.length;
    if (dropped > 0) this.options.logger?.warn({ key: TASKS_KEY, dropped }, 'task list too long');
    return shown;
  }

  private shown(base: Task[]): Task[] {
    let tasks = base;
    for (const [id, { wanted }] of this.toggles) tasks = withDone(tasks, id, wanted);
    return fitTasks(tasks);
  }

  private publish(): void {
    const base = this.load();
    if (base) this.options.runner().update(TASKS_KEY, this.shown(base));
  }

  /** Right after a restart of the server there is only what the cache kept. */
  private load(): Task[] | null {
    this.base ??=
      TasksStateSchema.shape.data.safeParse(this.options.runner().get(TASKS_KEY)?.data).data ??
      null;
    return this.base;
  }

  /** Reads what the provider has from now on: a read already on its way may be too old. */
  private async refresh(): Promise<void> {
    const asked = ++this.clock;
    await this.options.runner().runNow(TASKS_KEY);
    if (this.lastReadAt < asked) await this.options.runner().runNow(TASKS_KEY);
  }

  private forget(): void {
    this.source.abort();
    this.source = new AbortController();
    this.base = null;
    this.toggles.clear();
    this.written.clear();
    this.added.clear();
  }

  private tell(clients: Iterable<HubClient>, text: string): void {
    for (const client of clients) this.options.notify(client, { level: 'error', text });
  }

  private logFailure(command: 'toggle' | 'add', err: unknown): void {
    const reason =
      err instanceof TaskWriteError ? err.reason : err instanceof Error ? err.name : 'unknown';
    this.options.logger?.warn(
      { key: TASKS_KEY, command, reason, uncertain: isUncertain(err) },
      'task not written',
    );
  }
}

/** An error nobody foresaw counts as uncertain: better to ask than to create twice. */
function isUncertain(err: unknown): boolean {
  if (err instanceof TaskWriteError) return err.uncertain;
  return !(
    err instanceof AppError ||
    err instanceof NotConfiguredError ||
    err instanceof ReauthRequiredError
  );
}

const isNotFound = (err: unknown): boolean => err instanceof AppError && err.code === 'NOT_FOUND';

function noticeOf(err: unknown, fallback: string): string {
  if (err instanceof NotConfiguredError) return NOTICES.notConfigured;
  if (err instanceof ReauthRequiredError) return NOTICES.needsReauth;
  if (isNotFound(err)) return NOTICES.gone;
  if (err instanceof TaskWriteError && err.reason === 'rate_limited') return NOTICES.rateLimited;
  if (err instanceof TaskWriteError && err.reason === 'offline') return NOTICES.offline;
  return fallback;
}
