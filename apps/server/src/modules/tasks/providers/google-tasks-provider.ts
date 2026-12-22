import { getDayKey, getDayStart, TASK_TITLE_MAX, type Task } from '@hd/shared';
import { z } from 'zod';
import { AppError } from '../../../app/errors.js';
import { NotConfiguredError, ReauthRequiredError } from '../../../core/index.js';
import { GoogleApiError, GoogleOAuthError, type GoogleApi } from '../../google/index.js';
import { TaskWriteError, type TaskProvider } from '../ports.js';

/**
 * Google Tasks API v1, with the scope `tasks`:
 * https://developers.google.com/workspace/tasks/reference/rest/v1/tasklists/list
 * https://developers.google.com/workspace/tasks/reference/rest/v1/tasks
 */
export const GOOGLE_TASK_LISTS_URL = 'https://tasks.googleapis.com/tasks/v1/users/@me/lists';
export const googleTasksUrl = (listId: string): string =>
  `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`;

/** Far above any real answer; stops an endless chain of pages. */
const MAX_PAGES = 20;
/** The card gives up on a command after 10 s: the answer should come before that. */
const WRITE_TIMEOUT_MS = 8_000;

/** Items are checked one by one, so a strange one does not cost the rest. */
const PageSchema = z.object({
  items: z.array(z.unknown()).default([]),
  nextPageToken: z.string().min(1).optional(),
});
type Page = z.infer<typeof PageSchema>;

const ListSchema = z.object({ id: z.string().min(1) });

const GoogleTaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().optional(),
  status: z.enum(['needsAction', 'completed']),
  completed: z.iso.datetime({ offset: true }).optional(),
  due: z.string().optional(),
  parent: z.string().optional(),
  position: z.string().default(''),
  deleted: z.boolean().default(false),
});
type GoogleTask = z.infer<typeof GoogleTaskSchema>;

/** Asked by name, so notes and links never get here. */
const TASK_FIELDS = 'id,title,status,completed,due,parent,position,deleted';

/** Only counts and codes: never a title or an id. */
export interface TasksLogger {
  warn(obj: object, msg: string): void;
}

export interface GoogleTasksProviderOptions {
  /** The list chosen in the settings. Null, or one that is gone: the first of the account. */
  listId: () => string | null;
  logger?: TasksLogger;
  now?: () => Date;
  writeTimeoutMs?: number;
}

export class GoogleTasksProvider implements TaskProvider {
  private readonly now: () => Date;

  constructor(
    private readonly api: Pick<GoogleApi, 'get' | 'write'>,
    private readonly options: GoogleTasksProviderOptions,
  ) {
    this.now = options.now ?? (() => new Date());
  }

  async listTasks(signal?: AbortSignal): Promise<Task[]> {
    const listId = await this.findList(signal);
    if (listId === undefined) return [];
    const today = getDayStart(getDayKey(this.now())).getTime();

    const open = await this.readTasks(listId, { showCompleted: 'false' }, signal);
    // Read last, so that a task completed between the two answers is not missed.
    const completed = await this.readTasks(
      listId,
      {
        showCompleted: 'true',
        // Whatever is completed in Google's own apps is `hidden`, and not only what was cleared.
        showHidden: 'true',
        // Google does not say whether the limit is included, so it is checked again below.
        completedMin: new Date(today - 1000).toISOString(),
      },
      signal,
    );

    const done = completed
      .filter((t) => t.status === 'completed' && completedAt(t) >= today)
      .sort((a, b) => completedAt(b) - completedAt(a));
    const doneIds = new Set(done.map((t) => t.id));
    const pending = open.filter((t) => t.status === 'needsAction' && !doneIds.has(t.id));
    return [...inUserOrder(pending), ...done].flatMap((t) => toTask(t) ?? []);
  }

  addTask(title: string, signal?: AbortSignal): Promise<Task> {
    return this.write(signal, async (listId, limited) => {
      const url = new URL(googleTasksUrl(listId));
      url.searchParams.set('fields', TASK_FIELDS);
      const created = await this.api.write('POST', url, { title }, GoogleTaskSchema, limited);
      return toTask(created) ?? { id: created.id, title, done: false };
    });
  }

  setDone(id: string, done: boolean, signal?: AbortSignal): Promise<Task> {
    return this.write(signal, async (listId, limited) => {
      const url = new URL(`${googleTasksUrl(listId)}/${encodeURIComponent(id)}`);
      url.searchParams.set('fields', TASK_FIELDS);
      // `completed` is the time of completion: Google fills it in and takes it out.
      const status = done ? 'completed' : 'needsAction';
      const updated = await this.api.write('PATCH', url, { status }, GoogleTaskSchema, limited);
      const task = updated.deleted ? undefined : toTask(updated);
      if (!task) throw new AppError('NOT_FOUND');
      if (task.done !== done) throw new TaskWriteError('failed', false);
      return task;
    });
  }

  /** Runs one write on the list of the panel, within the time limit, and sorts out its errors. */
  private async write<T>(
    signal: AbortSignal | undefined,
    send: (listId: string, signal: AbortSignal) => Promise<T>,
  ): Promise<T> {
    const deadline = AbortSignal.timeout(this.options.writeTimeoutMs ?? WRITE_TIMEOUT_MS);
    const limited = signal ? AbortSignal.any([signal, deadline]) : deadline;
    let sending = false;
    try {
      const listId = await this.findList(limited);
      if (listId === undefined) throw new TaskWriteError('failed', false);
      sending = true;
      return await send(listId, limited);
    } catch (err) {
      if (limited.aborted) throw new TaskWriteError('failed', sending);
      throw sortOut(err, sending);
    }
  }

  private async findList(signal?: AbortSignal): Promise<string | undefined> {
    const chosen = this.options.listId();
    const url = new URL(GOOGLE_TASK_LISTS_URL);
    url.searchParams.set('maxResults', '1000');
    url.searchParams.set('fields', 'nextPageToken,items/id');
    let first: string | undefined;
    for await (const { items } of this.pages(url, signal)) {
      const ids = items.flatMap((item) => ListSchema.safeParse(item).data?.id ?? []);
      first ??= ids[0];
      if (chosen !== null && ids.includes(chosen)) return chosen;
      if (chosen === null && first !== undefined) return first;
    }
    return first;
  }

  private async readTasks(
    listId: string,
    params: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<GoogleTask[]> {
    const url = new URL(googleTasksUrl(listId));
    url.searchParams.set('maxResults', '100');
    // Tasks given to the user in Docs and Chat: Google shows them in the same list.
    url.searchParams.set('showAssigned', 'true');
    url.searchParams.set('fields', `nextPageToken,items(${TASK_FIELDS})`);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);

    const tasks: GoogleTask[] = [];
    let invalid = 0;
    for await (const { items } of this.pages(url, signal)) {
      for (const item of items) {
        const parsed = GoogleTaskSchema.safeParse(item);
        if (!parsed.success) invalid += 1;
        else if (!parsed.data.deleted) tasks.push(parsed.data);
      }
    }
    if (invalid > 0) this.options.logger?.warn({ key: 'tasks', invalid }, 'items not understood');
    return tasks;
  }

  /** A page may be empty and still have a next one: only the token tells the end. */
  private async *pages(url: URL, signal?: AbortSignal): AsyncGenerator<Page> {
    for (let page = 0; page < MAX_PAGES; page++) {
      const body = await this.api.get(url, PageSchema, signal);
      yield body;
      if (body.nextPageToken === undefined) return;
      url.searchParams.set('pageToken', body.nextPageToken);
    }
    throw new GoogleApiError('too_many_pages');
  }
}

const completedAt = ({ completed }: GoogleTask): number => (completed ? Date.parse(completed) : 0);

/**
 * `position` only compares tasks under the same parent: each task is followed by its subtasks.
 * A subtask whose parent is not open goes to the end.
 */
function inUserOrder(tasks: readonly GoogleTask[]): GoogleTask[] {
  const ids = new Set(tasks.map((t) => t.id));
  const sorted = [...tasks].sort((a, b) =>
    a.position < b.position ? -1 : a.position > b.position ? 1 : 0,
  );
  const withSubtasks = (task: GoogleTask): GoogleTask[] => [
    task,
    ...sorted.filter((t) => t.parent === task.id).flatMap(withSubtasks),
  ];
  const top = sorted.filter((t) => t.parent === undefined);
  const orphans = sorted.filter((t) => t.parent !== undefined && !ids.has(t.parent));
  return [...top, ...orphans].flatMap(withSubtasks);
}

/** Undefined for a task without a title: a blank line in Google, with nothing to read or tick. */
function toTask({ id, title, status, due }: GoogleTask): Task | undefined {
  // `\p{C}`: line breaks, other control characters and invisible marks.
  const clean = [...(title ?? '').replace(/[\s\p{C}]+/gu, ' ').trim()];
  if (clean.length === 0) return undefined;
  // Google keeps only the day, written as midnight UTC.
  const day = z.iso.date().safeParse(due?.slice(0, 10));
  return {
    id,
    title:
      clean.length > TASK_TITLE_MAX
        ? `${clean.slice(0, TASK_TITLE_MAX - 1).join('')}…`
        : clean.join(''),
    done: status === 'completed',
    ...(day.success ? { due: day.data } : {}),
  };
}

/** `sending`: the write itself was on its way, not the search for the list before it. */
function sortOut(err: unknown, sending: boolean): unknown {
  if (
    err instanceof AppError ||
    err instanceof TaskWriteError ||
    err instanceof NotConfiguredError ||
    err instanceof ReauthRequiredError
  ) {
    return err;
  }
  // The token could not be renewed: nothing was sent.
  if (err instanceof GoogleOAuthError) {
    return new TaskWriteError(isNetwork(err.code) ? 'offline' : 'failed', false);
  }
  if (!(err instanceof GoogleApiError)) return new TaskWriteError('failed', sending);
  if (sending && (err.code === 'http_404' || err.code === 'http_410')) {
    return new AppError('NOT_FOUND');
  }
  const reason =
    err.code === 'rate_limited' ? 'rate_limited' : isNetwork(err.code) ? 'offline' : 'failed';
  return new TaskWriteError(reason, sending && err.uncertain);
}

const isNetwork = (code: string): boolean => code === 'network' || code === 'timeout';
