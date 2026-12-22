import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backoffDelay } from './backoff.js';
import { createWsClient, OFFLINE_AFTER_MS, SILENCE_LIMIT_MS } from './client.js';
import { useConnectionStatus, useLastMessage, useViewReporter, WsProvider } from './react.js';

class FakeSocket {
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: Array<{ type: string; payload: unknown }> = [];
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as { type: string; payload: unknown });
  }
  close() {
    this.drop();
  }
  open() {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }
  receive(data: unknown) {
    this.onmessage?.({
      data: typeof data === 'string' ? data : JSON.stringify(data),
    } as MessageEvent);
  }
  drop() {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
}
const last = () => FakeSocket.all[FakeSocket.all.length - 1]!;
const msg = (type: string, payload: unknown) => ({ type, payload, ts: 1 });

const make = (extra = {}) =>
  createWsClient({
    url: 'ws://x/ws',
    createSocket: (u) => new FakeSocket(u),
    random: () => 1,
    ...extra,
  });

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
});
afterEach(() => vi.useRealTimers());

describe('backoffDelay', () => {
  it('doubles up to the cap and applies jitter between 50% and 100%', () => {
    expect([0, 1, 2, 3].map((n) => backoffDelay(n, () => 1))).toEqual([1000, 2000, 4000, 8000]);
    expect(backoffDelay(20, () => 1)).toBe(30_000);
    expect(backoffDelay(2, () => 0)).toBe(2000);
  });
});

describe('connection', () => {
  it('goes connecting -> online and keeps the last message of each type', () => {
    const client = make();
    client.start();
    expect(client.getState().status).toBe('connecting');
    last().open();
    expect(client.getState().status).toBe('online');
    last().receive(msg('snapshot', { tasks: [] }));
    last().receive(msg('player.updated', [1]));
    last().receive(msg('player.updated', [1, 2]));
    expect(client.getState().messages['player.updated']?.payload).toEqual([1, 2]);
    expect(client.getState().messages.snapshot?.payload).toEqual({ tasks: [] });
    client.stop();
  });

  it('answers ping with pong and does not store ping or pong', () => {
    const client = make();
    client.start();
    last().open();
    last().receive(msg('ping', {}));
    last().receive(msg('pong', {}));
    expect(last().sent.map((m) => m.type)).toEqual(['pong']);
    expect(client.getState().messages).toEqual({});
    client.stop();
  });

  it('ignores invalid messages and reports them', () => {
    const onInvalidMessage = vi.fn();
    const client = make({ onInvalidMessage });
    client.start();
    last().open();
    last().receive('not json');
    last().receive(msg('bogus', {}));
    last().receive({ type: 'ping', payload: { extra: 1 }, ts: 1 });
    expect(onInvalidMessage.mock.calls.map((c) => c[0])).toEqual([
      'not_json',
      'invalid',
      'invalid',
    ]);
    expect(client.getState()).toMatchObject({ status: 'online', messages: {} });
    expect(last().sent).toEqual([]);
    client.stop();
  });

  it('reconnects with growing backoff, keeps the data and goes offline after a while', () => {
    const client = make();
    client.start();
    last().open();
    last().receive(msg('player.updated', { t: 20 }));
    last().drop();
    expect(client.getState().status).toBe('reconnecting');
    expect(client.getState().messages['player.updated']).toBeDefined();
    expect(FakeSocket.all).toHaveLength(1);

    vi.advanceTimersByTime(999);
    expect(FakeSocket.all).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.all).toHaveLength(2);

    last().drop(); // second failure: wait 2 s
    vi.advanceTimersByTime(1999);
    expect(FakeSocket.all).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeSocket.all).toHaveLength(3);

    last().drop(); // third failure, 3 s after the drop
    vi.advanceTimersByTime(OFFLINE_AFTER_MS - 3000 - 1);
    expect(client.getState().status).toBe('reconnecting');
    vi.advanceTimersByTime(1);
    expect(client.getState().status).toBe('offline');
    last().drop(); // still failing: does not go back to reconnecting
    expect(client.getState().status).toBe('offline');
    vi.advanceTimersByTime(30_000);
    expect(client.getState().messages['player.updated']).toBeDefined();

    last().open(); // network back
    last().receive(msg('snapshot', { fresh: true }));
    expect(client.getState().status).toBe('online');
    expect(client.getState().messages.snapshot?.payload).toEqual({ fresh: true });
    last().drop();
    vi.advanceTimersByTime(1000); // the failure counter was reset
    expect(FakeSocket.all.length).toBeGreaterThan(3);
    client.stop();
  });

  it('goes offline even when the attempt never fails nor opens, and restarts the count per drop', () => {
    const client = make();
    client.start();
    vi.advanceTimersByTime(OFFLINE_AFTER_MS);
    expect(client.getState().status).toBe('offline');
    last().open();
    expect(client.getState().status).toBe('online');
    vi.advanceTimersByTime(OFFLINE_AFTER_MS);
    expect(client.getState().status).toBe('online');
    last().drop();
    vi.advanceTimersByTime(OFFLINE_AFTER_MS - 1);
    expect(client.getState().status).toBe('reconnecting');
    client.stop();
  });

  it('closes a socket that went silent past the server ping limit', () => {
    const client = make();
    client.start();
    last().open();
    vi.advanceTimersByTime(SILENCE_LIMIT_MS - 1);
    expect(client.getState().status).toBe('online');
    vi.advanceTimersByTime(1);
    expect(client.getState().status).toBe('reconnecting');
    client.stop();
  });

  it('reconnects at once when the tab becomes visible again', () => {
    const client = make();
    client.start();
    last().open();
    last().drop();
    expect(FakeSocket.all).toHaveLength(1);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(FakeSocket.all).toHaveLength(2);
    client.stop();
  });

  it('reconnects at once on the browser online event, and stops for good on stop()', () => {
    const client = make();
    client.start();
    last().drop();
    window.dispatchEvent(new Event('online'));
    expect(FakeSocket.all).toHaveLength(2);
    client.stop();
    last().drop();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(2);
  });
});

describe('view.changed', () => {
  it('sends the view when reported and again after every reconnect', () => {
    const client = make();
    client.start();
    client.reportView('agenda'); // before opening: kept, not lost
    last().open();
    expect(last().sent).toEqual([
      expect.objectContaining({ type: 'view.changed', payload: { view: 'agenda' } }),
    ]);
    client.reportView('house');
    expect(last().sent.at(-1)?.payload).toEqual({ view: 'house' });
    last().drop();
    vi.advanceTimersByTime(1000);
    last().open();
    expect(last().sent).toEqual([
      expect.objectContaining({ type: 'view.changed', payload: { view: 'house' } }),
    ]);
    client.stop();
  });
});

describe('React hooks', () => {
  function Probe() {
    const status = useConnectionStatus();
    const tasks = useLastMessage('player.updated');
    const report = useViewReporter();
    return (
      <div>
        <span data-testid="status">{status}</span>
        <span data-testid="tasks">{JSON.stringify(tasks?.payload ?? null)}</span>
        <button onClick={() => report('casa')}>report</button>
      </div>
    );
  }

  it('exposes status and messages, and maps tab ids to the wire view', () => {
    const client = make();
    render(
      <WsProvider client={client}>
        <Probe />
      </WsProvider>,
    );
    expect(screen.getByTestId('status')).toHaveTextContent('connecting');
    act(() => last().open());
    expect(screen.getByTestId('status')).toHaveTextContent('online');
    act(() => last().receive(msg('player.updated', ['a'])));
    expect(screen.getByTestId('tasks')).toHaveTextContent('["a"]');
    act(() => screen.getByText('report').click());
    expect(last().sent.at(-1)).toMatchObject({ type: 'view.changed', payload: { view: 'house' } });
    act(() => last().drop());
    expect(screen.getByTestId('status')).toHaveTextContent('reconnecting');
    expect(screen.getByTestId('tasks')).toHaveTextContent('["a"]');
  });
});
