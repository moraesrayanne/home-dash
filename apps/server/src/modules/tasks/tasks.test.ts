import { fileURLToPath } from 'node:url';
import {
  type NoticePayload,
  ServerMessageSchema,
  type Task,
  type TasksState,
  TASK_TITLE_MAX,
} from '@hd/shared';
import { HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCacheStore, noCache } from '../../platform/cache/index.js';
import { createAesGcmCipher } from '../../platform/crypto/index.js';
import { createCredentialStore, openAndMigrate, type DbHandle } from '../../platform/db/index.js';
import { createCapturedLogger, type CapturedLogger } from '../../platform/logger/index.js';
import { IntegrationRunner } from '../../platform/scheduler/index.js';
import { type HubClient, WsHub } from '../../platform/ws-hub/index.js';
import { FakeTimers } from '../../test/fake-timers.js';
import { googleError } from '../../test/google-calendar-server.js';
import { createFakeGoogle, mswServer } from '../../test/google-server.js';
import { createFakeGoogleTasks, type FakeTask } from '../../test/google-tasks-server.js';
import { describeTaskProviderContract } from '../../test/provider-contracts.js';
import {
  followGoogleAccount,
  GoogleApi,
  GoogleConnection,
  GoogleOAuthClient,
} from '../google/index.js';
import type { TaskProvider } from './ports.js';
import { FakeTaskProvider } from './providers/fake-task-provider.js';
import { GoogleTasksProvider } from './providers/google-tasks-provider.js';
import { NOTICES, TASKS_KEY, TaskService } from './task-service.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const MIN = 60_000;
const WRITE_TIMEOUT_MS = 300;

const open = (id: string, extra: Partial<FakeTask> = {}): FakeTask => ({
  id,
  title: `Tarefa ${id}`,
  status: 'needsAction',
  position: id,
  ...extra,
});
const completed = (id: string, at: string, extra: Partial<FakeTask> = {}): FakeTask =>
  open(id, { status: 'completed', completed: at, ...extra });

interface Tablet {
  client: HubClient;
  /** Every list published, in order. */
  lists: () => string[];
  notices: () => NoticePayload[];
  send: (type: string, payload: object) => Promise<void>;
}

let handle: DbHandle;
let log: CapturedLogger;
let google: ReturnType<typeof createFakeGoogle>;
let api: ReturnType<typeof createFakeGoogleTasks>;
let connection: GoogleConnection;
let clock: FakeTimers;
let runner: IntegrationRunner;
let provider: GoogleTasksProvider;
let service: TaskService;
let hub: WsHub;
/** 12:30 in Sao Paulo. */
let now: Date;
let listId: string | null;

beforeAll(() => mswServer.listen({ onUnhandledFrame: 'error' }));
afterAll(() => mswServer.close());

function build(tasks: TaskProvider, cache = createCacheStore(handle.db)) {
  service = new TaskService({
    provider: tasks,
    intervalMs: () => 2 * MIN,
    runner: () => runner,
    notify: (client, notice) => void hub.notify(client, notice),
    logger: log.logger,
    now: clock.now,
  });
  hub = new WsHub({
    now: clock.now,
    snapshot: () => runner.snapshot(),
    onMessage: (client, message) => {
      if (message.type === 'task.toggle') service.toggle(client, message.payload);
      else if (message.type === 'task.add') service.add(client, message.payload);
    },
  });
  runner = new IntegrationRunner({
    integrations: [service.integration()],
    cache,
    hub,
    logger: log.logger,
    now: clock.now,
    timers: clock,
    random: () => 0,
  });
}

beforeEach(() => {
  now = new Date('2026-12-22T15:30:00Z');
  listId = null;
  handle = openAndMigrate(':memory:', MIGRATIONS);
  log = createCapturedLogger();
  google = createFakeGoogle();
  api = createFakeGoogleTasks(() => now);
  api.tasks['list-1'] = [open('a'), open('b'), completed('c', '2026-12-22T12:00:00.000Z')];
  clock = new FakeTimers();
  connection = new GoogleConnection({
    setup: {
      client: new GoogleOAuthClient({
        clientId: 'synthetic-client-id',
        clientSecret: 'SECRET-client',
        publicUrl: 'http://localhost:5173',
      }),
      credentials: createCredentialStore(handle.db, createAesGcmCipher(Buffer.alloc(32, 7))),
    },
    logger: log.logger,
    onChange: (status) => followGoogleAccount(runner, [TASKS_KEY], status),
  });
  provider = new GoogleTasksProvider(new GoogleApi(connection), {
    listId: () => listId,
    logger: log.logger,
    now: () => now,
    writeTimeoutMs: WRITE_TIMEOUT_MS,
  });
  build(provider);
});

afterEach(async () => {
  await runner.stop();
  handle.close();
  mswServer.resetHandlers();
  vi.restoreAllMocks();
});

const connect = () => connection.connect('code', 'verifier');
const state = () => runner.get(TASKS_KEY) as TasksState | undefined;
const cached = () => createCacheStore(handle.db).get(TASKS_KEY)?.value;
/** Short form of a list: `a b | c`, the done ones after the bar. */
const brief = (tasks: Task[] | null | undefined) => {
  const ids = (done: boolean) =>
    (tasks ?? [])
      .filter((t) => t.done === done)
      .map((t) => t.id)
      .join(' ');
  return `${ids(false)} | ${ids(true)}`.trim();
};
const shown = () => brief(state()?.data);
const inGoogle = (id: string) => api.tasks['list-1']!.find((t) => t.id === id);

/** Real HTTP (intercepted) takes more than the fake clock knows: joins the run in progress. */
const settle = () => runner.runNow(TASKS_KEY);
async function startConnected() {
  await connect();
  runner.start();
  await settle();
  api.calls.length = 0;
}

async function tablet(): Promise<Tablet> {
  const frames: string[] = [];
  const client = await hub.connect('tablet', {
    send: (data) => frames.push(data),
    close: () => undefined,
  });
  const messages = () => frames.map((frame) => ServerMessageSchema.parse(JSON.parse(frame)));
  return {
    client,
    lists: () =>
      messages().flatMap((m) => (m.type === 'tasks.updated' ? [brief(m.payload.data)] : [])),
    notices: () => messages().flatMap((m) => (m.type === 'notice' ? [m.payload] : [])),
    send: (type, payload) => hub.receive(client, JSON.stringify({ type, payload, ts: 1 })),
  };
}

/** Holds the requests that match until the test lets them go. */
function hold(where: 'before' | 'after', matches: (method: string, url: URL) => boolean) {
  const waiting: Array<(answer?: Response) => void> = [];
  api[where] = ({ method, url }) =>
    matches(method, url)
      ? new Promise((resolve) => waiting.push((answer) => resolve(answer)))
      : undefined;
  return {
    arrived: (count = 1) => vi.waitFor(() => expect(waiting).toHaveLength(count)),
    release: (index = 0, answer?: Response) => waiting[index]!(answer),
    stop: () => (api[where] = undefined),
  };
}
const isWrite = (method: string) => method !== 'GET';
const NO_INTERNET = Object.assign(new Error('SECRET-host'), {
  code: 'ENOTFOUND',
  syscall: 'getaddrinfo',
});

describeTaskProviderContract('google', () => ({
  // Each test of the contract gets a fresh account.
  async listTasks() {
    await connect();
    return provider.listTasks();
  },
  async addTask(title) {
    await connect();
    return provider.addTask(title);
  },
  async setDone(id, done) {
    await connect();
    return provider.setDone(id, done);
  },
}));

describe('tasks of Google', () => {
  beforeEach(connect);
  const list = () => provider.listTasks();

  it('sends only id, title, state and day', async () => {
    api.tasks['list-1'] = [
      open('a', {
        title: '  Pagar\n a conta  ',
        due: '2026-12-30T00:00:00.000Z',
        notes: 'SECRET-notes',
        links: [{ link: 'https://example.com/SECRET' }],
        webViewLink: 'https://example.com/SECRET',
      }),
      open('b', { title: 'x'.repeat(900) }),
    ];
    const [a, b] = await list();
    expect(a).toEqual({ id: 'a', title: 'Pagar a conta', done: false, due: '2026-12-30' });
    expect(b!.title).toHaveLength(TASK_TITLE_MAX);
    for (const { url } of api.calls)
      expect(url.searchParams.get('fields')).not.toMatch(/note|link/i);
  });

  it('follows the order of the user, with the subtasks after their task', async () => {
    api.tasks['list-1'] = [
      open('sub-2', { parent: 'first', position: '2' }),
      open('second', { position: '5' }),
      open('orphan', { parent: 'completed-one', position: '0' }),
      open('first', { position: '3' }),
      open('sub-1', { parent: 'first', position: '1' }),
    ];
    expect((await list()).map((t) => t.id)).toEqual([
      'first',
      'sub-1',
      'sub-2',
      'second',
      'orphan',
    ]);
  });

  it('leaves out what was deleted, has no title or makes no sense', async () => {
    api.tasks['list-1'] = [
      open('deleted', { deleted: true }),
      open('blank', { title: '  ' }),
      { id: 'none', status: 'needsAction' },
      { id: 'SECRET-odd', status: 'paused' as never },
      open('a'),
    ];
    expect(brief(await list())).toBe('a |');
    expect(log.lines().join()).toContain('"invalid":1');
    expect(log.lines().join()).not.toContain('SECRET');
  });

  it('brings what was done today in Sao Paulo, hidden or not, the latest first', async () => {
    api.tasks['list-1'] = [
      completed('yesterday', '2026-12-22T02:59:59.000Z'),
      completed('midnight', '2026-12-22T03:00:00.000Z'),
      completed('phone', '2026-12-22T14:00:00.000Z', { hidden: true }),
      completed('morning', '2026-12-22T11:00:00.000Z'),
    ];
    expect(brief(await list())).toBe('| phone morning midnight');
    now = new Date('2026-12-23T02:59:00Z');
    expect(await list()).toHaveLength(3);
    now = new Date('2026-12-23T03:00:00Z');
    expect(await list()).toEqual([]);
  });

  it('does not repeat a task completed between the two answers', async () => {
    api.before = ({ url }) => {
      if (url.searchParams.get('showCompleted') !== 'true') return undefined;
      Object.assign(inGoogle('a')!, { status: 'completed', completed: now.toISOString() });
      return undefined;
    };
    expect(brief(await list())).toBe('b | a c');
  });

  it('follows every page, and gives up on pages that never end', async () => {
    api.pageSize = 2;
    api.tasks['list-1'] = ['a', 'b', 'c', 'd', 'e'].map((id) => open(id));
    expect(brief(await list())).toBe('a b c d e |');
    api.calls.length = 0;
    api.before = ({ url }) =>
      url.pathname.endsWith('/tasks')
        ? HttpResponse.json({ items: [], nextPageToken: 'again' })
        : undefined;
    await expect(list()).rejects.toMatchObject({ code: 'too_many_pages' });
    expect(api.calls).toHaveLength(21);
  });

  it('reads the chosen list, or the first one when it is gone', async () => {
    api.pageSize = 1;
    api.listIds = ['list-1', 'list-2'];
    api.tasks['list-2'] = [open('z')];
    expect(brief(await list())).toContain('a b');
    listId = 'list-2';
    expect(brief(await list())).toBe('z |');
    expect((await provider.addTask('Nova')).title).toBe('Nova');
    expect(api.tasks['list-2']).toHaveLength(2);
    listId = 'deleted-list';
    api.pageSize = 100;
    expect(brief(await list())).toContain('a b');
    api.listIds = [];
    expect(await list()).toEqual([]);
  });
});

describe('the tasks of the panel', () => {
  it('publishes a valid message, caches it and puts it in the snapshot', async () => {
    const { lists } = await tablet();
    await startConnected();
    expect(lists()).toEqual(['a b | c']);
    expect(state()).toMatchObject({ status: 'ok' });
    expect(cached()).toEqual(state()!.data);
    expect((await runner.snapshot())[TASKS_KEY]).toEqual(state());
  });

  it('reads again every 2 minutes', async () => {
    await startConnected();
    api.tasks['list-1']!.push(open('new'));
    await clock.advance(2 * MIN);
    await vi.waitFor(() => expect(shown()).toBe('a b new | c'));
  });

  it('goes from not_configured to the list and back with the account', async () => {
    runner.start();
    await settle();
    expect(state()).toMatchObject({ status: 'error', cause: 'not_configured', data: null });
    expect(api.calls).toHaveLength(0);
    await connect();
    await settle();
    expect(shown()).toBe('a b | c');
    const disconnected = connection.disconnect();
    expect(state()).toBeUndefined();
    expect(cached()).toBeUndefined();
    await disconnected;
    await settle();
    expect(state()).toMatchObject({ cause: 'not_configured', data: null });
  });

  it('keeps the last list with needs_reauth after a revocation', async () => {
    await startConnected();
    google.token.mockImplementation(google.error('invalid_grant'));
    api.before = () => googleError(401, 'authError');
    await settle();
    expect(state()).toMatchObject({ status: 'stale', cause: 'needs_reauth' });
    expect(shown()).toBe('a b | c');
  });

  it.each([
    ['quota', () => googleError(429, 'rateLimitExceeded')],
    ['network', () => HttpResponse.error()],
  ])('keeps the last list as stale on a failure (%s), without insisting', async (_n, answer) => {
    await startConnected();
    api.before = answer;
    await settle();
    expect(state()).toMatchObject({ status: 'stale', cause: 'provider_error' });
    expect(shown()).toBe('a b | c');
    expect(api.calls).toHaveLength(1);
  });

  it('changes to another list as soon as it is chosen', async () => {
    api.listIds.push('list-2');
    api.tasks['list-2'] = [open('z')];
    await startConnected();
    service.onListChosen(null);
    expect(shown()).toBe('a b | c');
    listId = 'list-2';
    service.onListChosen('list-2');
    expect(state()).toBeUndefined();
    await settle();
    expect(shown()).toBe('z |');
  });
});

describe('task.toggle', () => {
  it('shows it to every tablet at once and writes it in Google', async () => {
    await startConnected();
    const [one, two] = [await tablet(), await tablet()];
    await one.send('task.toggle', { id: 'a', done: true });
    expect(one.lists()).toEqual(['b | a c']);
    expect(two.lists()).toEqual(['b | a c']);
    await vi.waitFor(() => expect(inGoogle('a')!.status).toBe('completed'));
    expect(api.writes()[0]!.body).toEqual({ status: 'completed' });
    await settle();
    expect(shown()).toBe('b | a c');
    expect(one.notices()).toEqual([]);
  });

  it('reopens a task that was completed today, also when hidden', async () => {
    inGoogleSetup({ hidden: true });
    await startConnected();
    const { send } = await tablet();
    await send('task.toggle', { id: 'c', done: false });
    expect(shown()).toBe('a b c |');
    await vi.waitFor(() => expect(inGoogle('c')).toMatchObject({ status: 'needsAction' }));
    await settle();
    expect(shown()).toBe('a b c |');
  });
  const inGoogleSetup = (extra: Partial<FakeTask>) => Object.assign(inGoogle('c')!, extra);

  it('writes once for a double tap, during the write and after it', async () => {
    await startConnected();
    const { send } = await tablet();
    const held = hold('before', isWrite);
    await send('task.toggle', { id: 'a', done: true });
    await held.arrived();
    await send('task.toggle', { id: 'a', done: true });
    held.release();
    await vi.waitFor(() => expect(inGoogle('a')!.status).toBe('completed'));
    await settle();
    await send('task.toggle', { id: 'a', done: true });
    await clock.flush();
    expect(api.writes()).toHaveLength(1);
  });

  it('ends in the last state asked for, one write at a time', async () => {
    await startConnected();
    const { send, notices } = await tablet();
    const held = hold('before', isWrite);
    await send('task.toggle', { id: 'a', done: true });
    await held.arrived();
    await send('task.toggle', { id: 'a', done: false });
    await send('task.toggle', { id: 'a', done: true });
    await send('task.toggle', { id: 'a', done: false });
    // Nothing was written yet, so it is still in its own place.
    expect(shown()).toBe('a b | c');
    expect(api.writes()).toHaveLength(1);
    held.release();
    await held.arrived(2);
    expect(shown()).toBe('a b | c');
    held.release(1);
    held.stop();
    await vi.waitFor(() => expect(inGoogle('a')!.status).toBe('needsAction'));
    await settle();
    expect(shown()).toBe('a b | c');
    expect(api.writes().map((w) => w.body)).toEqual([
      { status: 'completed' },
      { status: 'needsAction' },
    ]);
    expect(notices()).toEqual([]);
  });

  it('is not undone by a read that began before the write', async () => {
    await startConnected();
    const one = await tablet();
    // The read already has the old answer of Google, still on its way.
    const held = hold('after', (_method, url) => url.searchParams.get('showCompleted') === 'true');
    const read = runner.runNow(TASKS_KEY);
    await held.arrived();
    await one.send('task.toggle', { id: 'a', done: true });
    await one.send('task.add', { title: 'Nova' });
    await vi.waitFor(() => expect(shown()).toBe('created-1 b | a c'));
    held.release();
    await read;
    expect(shown()).toBe('created-1 b | a c');
    expect(one.lists().at(-1)).toBe('created-1 b | a c');

    // The next read is newer than the write: Google is the truth again.
    held.stop();
    Object.assign(inGoogle('a')!, { status: 'needsAction', completed: undefined, hidden: false });
    api.tasks['list-1'] = api.tasks['list-1']!.filter((t) => t.id !== 'created-1');
    await runner.runNow(TASKS_KEY);
    expect(shown()).toBe('a b | c');
  });

  it.each([
    ['refusal', () => googleError(400, 'invalid'), NOTICES.toggleFailed],
    ['quota', () => googleError(403, 'userRateLimitExceeded'), NOTICES.rateLimited],
    ['breakdown', () => googleError(503, 'backendError'), NOTICES.toggleFailed],
  ])('goes back and tells only who asked, on a %s', async (_name, answer, text) => {
    await startConnected();
    const [one, two] = [await tablet(), await tablet()];
    api.before = ({ method }) => (isWrite(method) ? answer() : undefined);
    await one.send('task.toggle', { id: 'a', done: true });
    await vi.waitFor(() => expect(one.notices()).toEqual([{ level: 'error', text }]));
    expect(two.lists().slice(0, 2)).toEqual(['b | a c', 'a b | c']);
    expect(two.notices()).toEqual([]);
    expect(shown()).toBe('a b | c');
    expect(api.writes()).toHaveLength(1);
  });

  it('without internet goes back, tells and keeps nothing for later', async () => {
    await startConnected();
    const { send, notices } = await tablet();
    const fetching = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new TypeError('fetch failed', { cause: NO_INTERNET }));
    await send('task.toggle', { id: 'a', done: true });
    await vi.waitFor(() => expect(notices()).toEqual([{ level: 'error', text: NOTICES.offline }]));
    expect(shown()).toBe('a b | c');
    fetching.mockRestore();
    await clock.advance(2 * MIN);
    await settle();
    expect(api.writes()).toHaveLength(0);
    expect(shown()).toBe('a b | c');
  });

  it('shows what Google has when the answer was lost', async () => {
    await startConnected();
    const { send, notices } = await tablet();
    api.after = ({ method }) => (isWrite(method) ? HttpResponse.error() : undefined);
    await send('task.toggle', { id: 'a', done: true });
    await vi.waitFor(() => expect(notices()).toHaveLength(1));
    await vi.waitFor(() => expect(shown()).toBe('b | a c'));
    expect(api.writes()).toHaveLength(1);
  });

  it('takes away a task that is gone from Google', async () => {
    await startConnected();
    const { send, notices } = await tablet();
    api.tasks['list-1']!.shift();
    await send('task.toggle', { id: 'a', done: true });
    await vi.waitFor(() => expect(notices()).toEqual([{ level: 'error', text: NOTICES.gone }]));
    expect(shown()).toBe('b | c');
    await send('task.toggle', { id: 'never-existed', done: true });
    expect(notices()).toHaveLength(2);
    expect(api.writes()).toHaveLength(1);
  });

  it('renews the token once after a 401', async () => {
    await startConnected();
    const { send } = await tablet();
    let refused = 0;
    api.before = ({ method }) =>
      isWrite(method) && refused++ === 0 ? googleError(401, 'authError') : undefined;
    await send('task.toggle', { id: 'a', done: true });
    await vi.waitFor(() => expect(inGoogle('a')!.status).toBe('completed'));
    const used = api.writes().map((w) => w.authorization);
    expect(used).toHaveLength(2);
    expect(used[0]).not.toBe(used[1]);
  });

  it('asks to connect again when the access was revoked', async () => {
    await startConnected();
    const { send, notices } = await tablet();
    google.token.mockImplementation(google.error('invalid_grant'));
    api.before = () => googleError(401, 'authError');
    await send('task.toggle', { id: 'a', done: true });
    await vi.waitFor(() => expect(notices()[0]?.text).toBe(NOTICES.needsReauth));
    await vi.waitFor(() => expect(state()).toMatchObject({ cause: 'needs_reauth' }));
    expect(shown()).toBe('a b | c');
  });

  it('never takes a write of one account into another', async () => {
    await startConnected();
    const { send, notices } = await tablet();
    const held = hold('before', isWrite);
    await send('task.toggle', { id: 'a', done: true });
    await held.arrived();
    api.tasks['list-1'] = [open('a', { title: 'De outra conta' })];
    await connect();
    held.release(0, googleError(401, 'authError'));
    await vi.waitFor(() => expect(notices()[0]?.text).toBe(NOTICES.listChanged));
    await settle();
    expect(shown()).toBe('a |');
    expect(api.writes()).toHaveLength(1);
  });
});

describe('task.add', () => {
  const COMMAND = 'command-0001';

  it('creates it in Google and shows it to everyone, first and with its real id', async () => {
    await startConnected();
    const [one, two] = [await tablet(), await tablet()];
    await one.send('task.add', { title: '  Comprar café ' });
    await vi.waitFor(() => expect(two.lists()).toEqual(['created-1 a b | c']));
    expect(state()!.data![0]).toEqual({ id: 'created-1', title: 'Comprar café', done: false });
    expect(api.writes()[0]!.body).toEqual({ title: 'Comprar café' });
    await settle();
    expect(shown()).toBe('created-1 a b | c');
    expect(one.notices()).toEqual([]);
  });

  it.each([
    ['with a commandId', { title: 'Nova', commandId: COMMAND }],
    ['without one', { title: 'Nova' }],
  ])('creates one task for a repeated command, %s', async (_name, payload) => {
    await startConnected();
    const { send, lists } = await tablet();
    const held = hold('before', isWrite);
    await send('task.add', payload);
    await send('task.add', payload);
    await held.arrived();
    held.release();
    await vi.waitFor(() => expect(lists()).toHaveLength(1));
    await send('task.add', payload);
    // Whoever repeated it gets the list again.
    expect(lists()).toHaveLength(2);
    expect(api.writes()).toHaveLength(1);
  });

  it('creates two tasks with the same title when they are two commands', async () => {
    await startConnected();
    const { send } = await tablet();
    await send('task.add', { title: 'Nova', commandId: COMMAND });
    await send('task.add', { title: 'Nova', commandId: 'command-0002' });
    await vi.waitFor(() => expect(state()!.data).toHaveLength(5));
    await send('task.add', { title: 'Outra' });
    await vi.waitFor(() => expect(state()!.data).toHaveLength(6));
    await clock.advance(5_000);
    await send('task.add', { title: 'Outra' });
    await vi.waitFor(() => expect(state()!.data).toHaveLength(7));
  });

  it.each([
    [
      'the time ran out',
      () => new Promise<undefined>((r) => setTimeout(() => r(undefined), WRITE_TIMEOUT_MS * 2)),
    ],
    ['the connection dropped', () => HttpResponse.error()],
    ['Google broke', () => googleError(500, 'backendError')],
    ['the answer makes no sense', () => new HttpResponse('SECRET-html', { status: 200 })],
  ])('is never sent again when nobody knows whether it was created: %s', async (_n, answer) => {
    await startConnected();
    const { send, notices } = await tablet();
    api.after = ({ method }) => (isWrite(method) ? answer() : undefined);
    const payload = { title: 'Nova', commandId: COMMAND };
    await send('task.add', payload);
    await vi.waitFor(() =>
      expect(notices()).toEqual([{ level: 'error', text: NOTICES.addUncertain }]),
    );
    // It had been created: the read right after it shows that.
    await vi.waitFor(() => expect(shown()).toBe('created-1 a b | c'));
    await send('task.add', payload);
    expect(notices()).toHaveLength(2);
    expect(api.writes()).toHaveLength(1);
  });

  it('may be sent again when it certainly was not created', async () => {
    await startConnected();
    const { send, notices } = await tablet();
    const payload = { title: 'Nova', commandId: COMMAND };
    const fetching = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new TypeError('fetch failed', { cause: NO_INTERNET }));
    await send('task.add', payload);
    await vi.waitFor(() => expect(notices()).toEqual([{ level: 'error', text: NOTICES.offline }]));
    fetching.mockRestore();
    await clock.flush();
    expect(shown()).toBe('a b | c');
    await send('task.add', payload);
    await vi.waitFor(() => expect(shown()).toBe('created-1 a b | c'));
    expect(api.writes()).toHaveLength(1);
  });

  it('sends it again by itself only after a 401', async () => {
    await startConnected();
    const { send } = await tablet();
    let refused = 0;
    api.before = ({ method }) =>
      isWrite(method) && refused++ === 0 ? googleError(401, 'authError') : undefined;
    await send('task.add', { title: 'Nova' });
    await vi.waitFor(() => expect(shown()).toBe('created-1 a b | c'));
    expect(api.writes()).toHaveLength(2);
  });

  it('asks for an account when there is none', async () => {
    runner.start();
    await settle();
    const { send, notices } = await tablet();
    await send('task.add', { title: 'Nova' });
    await vi.waitFor(() => expect(notices()[0]?.text).toBe(NOTICES.notConfigured));
    expect(api.calls).toHaveLength(0);
  });

  it('shows up even when the list had never been read', async () => {
    api.before = ({ method }) => (method === 'GET' ? googleError(500, 'backendError') : undefined);
    await startConnected();
    expect(state()).toMatchObject({ status: 'error', data: null });
    api.before = undefined;
    const { send } = await tablet();
    await send('task.add', { title: 'Nova' });
    await vi.waitFor(() => expect(shown()).toBe('created-1 a b | c'));
  });
});

it('never writes data of a task to the log', async () => {
  api.tasks['list-1'] = [open('PRIVATE-id', { title: 'PRIVATE-title' }), open('b')];
  await startConnected();
  const { send, notices } = await tablet();
  await send('task.toggle', { id: 'PRIVATE-id', done: true });
  await send('task.add', { title: 'PRIVATE-new', commandId: 'PRIVATE-command' });
  await vi.waitFor(() => expect(api.writes()).toHaveLength(2));
  await settle();
  api.before = () => googleError(500, 'PRIVATE');
  await send('task.toggle', { id: 'b', done: true });
  await send('task.add', { title: 'PRIVATE-other' });
  await send('task.toggle', { id: 'PRIVATE-gone', done: true });
  await vi.waitFor(() => expect(notices()).toHaveLength(3));
  await settle();
  const lines = log.lines().join('\n');
  expect(lines).toContain('task not written');
  expect(lines).not.toMatch(/PRIVATE|SECRET|googleapis|list-1/);
  expect(JSON.stringify(notices())).not.toContain('PRIVATE');
});

it('works the same with the simulated tasks', async () => {
  build(new FakeTaskProvider(), noCache);
  runner.start();
  await settle();
  const { send, notices } = await tablet();
  await send('task.toggle', { id: 'fake-task-1', done: true });
  await send('task.add', { title: 'Nova' });
  await clock.flush();
  await settle();
  expect(shown()).toBe('fake-task-4 fake-task-2 | fake-task-1 fake-task-3');
  expect(notices()).toEqual([]);
});
