import { http, HttpResponse } from 'msw';
import { mswServer } from './google-server.js';

export interface FakeTask {
  id: string;
  title?: string;
  status: 'needsAction' | 'completed';
  completed?: string;
  hidden?: boolean;
  deleted?: boolean;
  parent?: string;
  position?: string;
  due?: string;
  [other: string]: unknown;
}

interface Call {
  method: string;
  url: URL;
  authorization: string | null;
  body: unknown;
}
/** Answers in place of the fake; undefined lets it go on. */
type Intercept = (call: Call) => Response | undefined | Promise<Response | undefined>;

const BASE = 'https://tasks.googleapis.com/tasks/v1';

/**
 * Fake of the Google Tasks routes the panel uses, with its rules about completed and hidden
 * tasks. It ignores `fields`, so what the panel does not ask for comes too. All synthetic.
 */
export function createFakeGoogleTasks(now: () => Date) {
  let created = 0;
  const google = {
    listIds: ['list-1'] as string[],
    tasks: { 'list-1': [] } as Record<string, FakeTask[]>,
    pageSize: 100,
    calls: [] as Call[],
    /** Runs before the request is carried out. */
    before: undefined as Intercept | undefined,
    /** Runs after it was carried out: the answer can still be lost. */
    after: undefined as Intercept | undefined,
    writes: () => google.calls.filter((c) => c.method !== 'GET'),
    reads: () => google.calls.filter((c) => c.method === 'GET'),
  };

  const page = (url: URL, items: unknown[]) => {
    const from = Number(url.searchParams.get('pageToken') ?? 0);
    const next = from + google.pageSize;
    return HttpResponse.json({
      items: items.slice(from, next),
      ...(next < items.length ? { nextPageToken: String(next) } : {}),
    });
  };
  const notFound = () => HttpResponse.json({ error: { code: 404 } }, { status: 404 });

  const carryOut = ({ method, url, body }: Call): Response => {
    const [, listId, taskId] = (
      /\/lists\/([^/]+)\/tasks(?:\/([^/]+))?$/.exec(url.pathname) ?? []
    ).map((part) => part && decodeURIComponent(part));
    if (listId === undefined) {
      return page(
        url,
        google.listIds.map((id) => ({ id, title: `SECRET-list-${id}` })),
      );
    }
    const tasks = google.tasks[listId];
    if (!tasks) return notFound();
    const flag = (name: string, byDefault: boolean) =>
      (url.searchParams.get(name) ?? String(byDefault)) === 'true';

    if (method === 'GET') {
      const min = url.searchParams.get('completedMin');
      return page(
        url,
        tasks.filter(
          (t) =>
            (flag('showDeleted', false) || !t.deleted) &&
            (flag('showHidden', false) || !t.hidden) &&
            (flag('showCompleted', true) || t.status !== 'completed') &&
            (min === null || (t.completed ?? '') >= min),
        ),
      );
    }
    if (method === 'POST') {
      const task: FakeTask = {
        id: `created-${++created}`,
        status: 'needsAction',
        position: `0${String(99999 - created)}`,
        ...(body as object),
      };
      tasks.unshift(task);
      return HttpResponse.json(task);
    }
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return notFound();
    Object.assign(task, body);
    delete task.completed;
    delete task.hidden;
    if (task.status === 'completed') {
      task.completed = now().toISOString();
      task.hidden = true;
    }
    return HttpResponse.json(task);
  };

  mswServer.use(
    http.all(`${BASE}/*`, async ({ request }) => {
      const text = await request.text();
      const call: Call = {
        method: request.method,
        url: new URL(request.url),
        authorization: request.headers.get('authorization'),
        body: text === '' ? undefined : (JSON.parse(text) as unknown),
      };
      google.calls.push(call);
      return (await google.before?.(call)) ?? answer(call);
    }),
  );
  const answer = async (call: Call) => {
    const response = carryOut(call);
    return (await google.after?.(call)) ?? response;
  };
  return google;
}
