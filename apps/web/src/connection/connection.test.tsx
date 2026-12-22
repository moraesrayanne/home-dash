import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App.js';
import { createAppRouter, createTestHistory } from '../router.js';
import { ToastProvider } from '../notices/index.js';
import { TasksProvider } from '../tasks/index.js';
import { expectNoA11yViolations } from '../test/axe.js';
import { OFFLINE_AFTER_MS } from '../ws/client.js';
import { createWsClient, WsProvider } from '../ws/index.js';
import { RECONNECTING_NOTICE_AFTER_MS } from './use-connection-notice.js';
import { RELOAD_AFTER_MS, useOutageRecovery } from './use-outage-recovery.js';

const tasksState = () => ({
  status: 'ok',
  fetchedAt: Date.now(),
  data: [{ id: 'a', title: 'Regar as plantas', done: false }],
});

class FakeSocket {
  static all: FakeSocket[] = [];
  /** While true, every new attempt is refused, like a server that is down. */
  static refuse = false;
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor() {
    FakeSocket.all.push(this);
    if (FakeSocket.refuse) setTimeout(() => this.drop(), 1);
  }
  send() {}
  close() {
    this.drop();
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }
  receive(type: string, payload: unknown) {
    this.onmessage?.({ data: JSON.stringify({ type, payload, ts: 1 }) } as MessageEvent);
  }
  drop() {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
}
const last = () => FakeSocket.all[FakeSocket.all.length - 1]!;
const newClient = () =>
  createWsClient({ url: 'ws://x/ws', createSocket: () => new FakeSocket(), random: () => 1 });

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const serverDown = () =>
  act(() => {
    FakeSocket.refuse = true;
    last().drop();
  });
/** The server is back: the next attempt (at most 30 s away) opens. */
async function serverBack() {
  FakeSocket.refuse = false;
  await pass(31_000);
  act(() => last().open());
  await pass(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  FakeSocket.refuse = false;
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('connection notice', () => {
  async function renderPanel(path = '/') {
    const router = createAppRouter(createTestHistory(path));
    const view = render(
      <WsProvider client={newClient()}>
        <ToastProvider>
          <TasksProvider>
            <App router={router} />
          </TasksProvider>
        </ToastProvider>
      </WsProvider>,
    );
    await pass(0);
    act(() => last().open());
    return view;
  }
  const notice = () =>
    within(document.querySelector<HTMLElement>('[data-slot="connection"]')!).getByRole('status');
  const main = () => screen.getByRole('main');
  const OFFLINE_WITH_DATA = 'Sem conexão, mostrando os últimos dados';

  it('says nothing while online, and does not blink on a short drop', async () => {
    await renderPanel();
    act(() => last().receive('tasks.updated', tasksState()));
    expect(notice()).toBeEmptyDOMElement();
    act(() => last().drop());
    await pass(RECONNECTING_NOTICE_AFTER_MS - 1);
    expect(notice()).toBeEmptyDOMElement();
    expect(main()).not.toHaveAttribute('data-stale');
    act(() => last().open());
    await pass(OFFLINE_AFTER_MS);
    expect(notice()).toBeEmptyDOMElement();
  });

  it('goes reconnecting, offline and back by itself, keeping the last data on screen', async () => {
    await renderPanel();
    act(() => last().receive('tasks.updated', tasksState()));
    const tasks = () => screen.getByRole('region', { name: 'Para hoje' });
    serverDown();
    await pass(RECONNECTING_NOTICE_AFTER_MS);
    expect(notice()).toHaveTextContent('Reconectando ao servidor');
    expect(main()).toHaveClass('stale-data');

    await pass(OFFLINE_AFTER_MS - RECONNECTING_NOTICE_AFTER_MS);
    expect(notice()).toHaveTextContent(OFFLINE_WITH_DATA);
    expect(notice()).not.toHaveTextContent('Reconectando'); // one notice for one problem
    expect(notice().querySelector('svg')).not.toBeNull();
    expect(main()).toHaveClass('stale-data');
    expect(tasks()).toHaveAttribute('data-status', 'ready');

    await serverBack();
    expect(notice()).toBeEmptyDOMElement();
    expect(main()).not.toHaveClass('stale-data');
    expect(tasks()).toHaveAttribute('data-status', 'ready');
  });

  it('does not promise last data when there is none, and does not fade the screen', async () => {
    await renderPanel();
    act(() => last().receive('snapshot', { settings: {} }));
    serverDown();
    await pass(OFFLINE_AFTER_MS);
    expect(notice()).toHaveTextContent('Sem conexão com o servidor');
    expect(main()).not.toHaveClass('stale-data');
  });

  it.each(['/', '/agenda', '/casa', '/pc', '/fotos'])('shows up on %s', async (path) => {
    await renderPanel(path);
    act(() => last().receive('tasks.updated', tasksState()));
    serverDown();
    await pass(OFFLINE_AFTER_MS);
    expect(screen.getAllByText(OFFLINE_WITH_DATA)).toHaveLength(1);
  });

  it('keeps the notice when changing tabs, and the tabs keep working', async () => {
    await renderPanel();
    act(() => last().receive('tasks.updated', tasksState()));
    serverDown();
    await pass(OFFLINE_AFTER_MS);
    fireEvent.click(screen.getByRole('link', { name: 'Agenda' }));
    await pass(0);
    expect(screen.getByRole('heading', { name: 'Agenda' })).toBeInTheDocument();
    expect(notice()).toHaveTextContent(OFFLINE_WITH_DATA);
  });

  it.each([
    ['reconnecting', RECONNECTING_NOTICE_AFTER_MS],
    ['offline', OFFLINE_AFTER_MS],
  ])('has no accessibility violations while %s', async (_name, ms) => {
    const { container } = await renderPanel();
    act(() => last().receive('tasks.updated', tasksState()));
    serverDown();
    await pass(ms);
    vi.useRealTimers(); // axe needs them
    await expectNoA11yViolations(container);
  });
});

describe('recovery after an outage', () => {
  const verify = vi.fn<() => Promise<boolean>>();
  const reload = vi.fn();

  function Probe() {
    useOutageRecovery(verify, reload);
    return null;
  }
  /** A page load: a new client that connects, or not. */
  function loadPage() {
    return render(
      <WsProvider client={newClient()}>
        <Probe />
      </WsProvider>,
    );
  }

  beforeEach(() => {
    verify.mockReset().mockResolvedValue(false);
    reload.mockReset();
  });

  it('asks about the session on every failure, never on messages', async () => {
    loadPage();
    act(() => last().open());
    act(() => last().receive('tasks.updated', tasksState()));
    expect(verify).not.toHaveBeenCalled();
    act(() => last().drop());
    expect(verify).toHaveBeenCalledTimes(1);
  });

  it('does not reload after a short outage', async () => {
    loadPage();
    act(() => last().open());
    serverDown();
    await pass(RELOAD_AFTER_MS - 60_000);
    verify.mockResolvedValue(true);
    await serverBack();
    await pass(RELOAD_AFTER_MS * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('never reloads while the server is down, and reloads once when it answers', async () => {
    loadPage();
    act(() => last().open());
    serverDown();
    await pass(RELOAD_AFTER_MS * 12);
    expect(reload).not.toHaveBeenCalled();
    verify.mockResolvedValue(true);
    await serverBack();
    expect(reload).toHaveBeenCalledTimes(1);
    act(() => last().receive('tasks.updated', tasksState()));
    await pass(RELOAD_AFTER_MS);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not reload when the socket opens but the server does not confirm the session', async () => {
    loadPage();
    act(() => last().open());
    serverDown();
    await pass(RELOAD_AFTER_MS);
    await serverBack();
    expect(reload).not.toHaveBeenCalled();
  });

  it('with the server answering but the socket stuck, reloads once and never in a loop', async () => {
    verify.mockResolvedValue(true);
    FakeSocket.refuse = true;
    const first = loadPage();
    await pass(RELOAD_AFTER_MS - 1_000);
    expect(reload).not.toHaveBeenCalled();
    await pass(60_000);
    expect(reload).toHaveBeenCalledTimes(1);
    first.unmount();

    const second = loadPage(); // the reloaded page, still stuck
    await pass(RELOAD_AFTER_MS * 6);
    expect(reload).toHaveBeenCalledTimes(1);
    await serverBack(); // connected: a later outage may reload again
    second.unmount();
    expect(sessionStorage).toHaveLength(0);
  });

  it('does nothing after the panel is closed (login screen)', async () => {
    const page = loadPage();
    act(() => last().open());
    serverDown();
    await pass(RELOAD_AFTER_MS);
    let answer: (ok: boolean) => void = () => {};
    verify.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    FakeSocket.refuse = false;
    await pass(31_000);
    act(() => last().open());
    page.unmount();
    answer(true);
    await pass(0);
    expect(reload).not.toHaveBeenCalled();
  });
});
