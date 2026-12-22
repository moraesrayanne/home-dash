import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoA11yViolations } from '../test/axe.js';
import { createWsClient } from '../ws/client.js';
import { WsProvider } from '../ws/index.js';
import {
  DEFAULT_DURATION_MS,
  EMPTY_QUEUE,
  MAX_VISIBLE,
  MAX_WAITING,
  queueReducer,
  type QueueState,
  type Toast,
} from './queue.js';
import { ToastProvider, useNotify, type NoticeInput } from './ToastProvider.js';

function Trigger({ notice }: { notice: NoticeInput }) {
  const notify = useNotify();
  return <button onClick={() => notify(notice)}>disparar</button>;
}

const show = (notice: NoticeInput) => {
  const view = render(
    <ToastProvider>
      <Trigger notice={notice} />
    </ToastProvider>,
  );
  fireEvent.click(screen.getByText('disparar'));
  return view;
};

function mockMotion(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  // @ts-expect-error jsdom has no matchMedia; the tests that add it clean it up here.
  delete window.matchMedia;
});

describe('toast', () => {
  it('appears over the screen and disappears by itself after the default time', () => {
    show({ level: 'info', text: 'Cena Relaxar acionada' });
    expect(screen.getByText('Cena Relaxar acionada')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(DEFAULT_DURATION_MS.info - 1));
    expect(screen.getByText('Cena Relaxar acionada')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText('Cena Relaxar acionada')).not.toBeInTheDocument();
  });

  it('respects the duration sent by the server', () => {
    show({ level: 'info', text: 'Longo', durationMs: 10_000 });
    act(() => vi.advanceTimersByTime(9_999));
    expect(screen.getByText('Longo')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByText('Longo')).not.toBeInTheDocument();
  });

  it('can be dismissed by the button', () => {
    show({ level: 'warn', text: 'Aviso' });
    fireEvent.click(screen.getByRole('button', { name: 'Dispensar aviso' }));
    expect(screen.queryByText('Aviso')).not.toBeInTheDocument();
  });

  it('ignores a notice that breaks the contract', () => {
    show({ level: 'info', text: '   ' });
    expect(screen.queryByRole('button', { name: 'Dispensar aviso' })).not.toBeInTheDocument();
  });

  it('announces errors assertively and the rest politely', () => {
    const view = show({ level: 'error', text: 'Falha ao ligar a luz' });
    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao ligar a luz');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    view.unmount();
    show({ level: 'success', text: 'Luz ligada' });
    expect(screen.getByRole('status')).toHaveTextContent('Luz ligada');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('slides in normally and without animation under prefers-reduced-motion', () => {
    mockMotion(false);
    const first = show({ level: 'info', text: 'Com movimento' });
    expect(screen.getByText('Com movimento').parentElement).toHaveClass('animate-toast-in');
    first.unmount();
    mockMotion(true);
    show({ level: 'info', text: 'Sem movimento' });
    expect(screen.getByText('Sem movimento').parentElement).not.toHaveClass('animate-toast-in');
  });

  it('has no accessibility violations', async () => {
    vi.useRealTimers();
    const { container } = show({ level: 'error', text: 'Falha' });
    await expectNoA11yViolations(container);
    await expectNoA11yViolations(document.body);
  });
});

describe('queue', () => {
  let id = 0;
  const toast = (level: Toast['level'], text = `t${++id}`): Toast => ({
    id: ++id,
    level,
    text,
    durationMs: 1000,
  });
  const pushAll = (state: QueueState, ...toasts: Toast[]) =>
    toasts.reduce((s, t) => queueReducer(s, { type: 'push', toast: t }), state);

  it('shows at most MAX_VISIBLE and queues the rest in order', () => {
    const all = Array.from({ length: MAX_VISIBLE + 2 }, () => toast('info'));
    const state = pushAll(EMPTY_QUEUE, ...all);
    expect(state.visible).toEqual(all.slice(0, MAX_VISIBLE));
    expect(state.waiting).toEqual(all.slice(MAX_VISIBLE));
  });

  it('promotes the first waiting one when a slot frees', () => {
    const all = Array.from({ length: MAX_VISIBLE + 1 }, () => toast('info'));
    const full = pushAll(EMPTY_QUEUE, ...all);
    const next = queueReducer(full, { type: 'dismiss', id: all[0]!.id });
    expect(next.visible.map((t) => t.id)).toEqual(all.slice(1).map((t) => t.id));
    expect(next.waiting).toEqual([]);
  });

  it('puts more important ones ahead of the waiting and replaces a less important visible one', () => {
    const infos = Array.from({ length: MAX_VISIBLE }, () => toast('info'));
    const waitingInfo = toast('info');
    const warn = toast('warn');
    const full = pushAll(EMPTY_QUEUE, ...infos, waitingInfo);
    // a warn replaces the oldest info on screen
    const withWarn = pushAll(full, warn);
    expect(withWarn.visible).toContain(warn);
    expect(withWarn.visible).not.toContain(infos[0]);
    // when everything on screen is an error, another error waits in order, ahead of lower ones
    const errors = Array.from({ length: MAX_VISIBLE }, () => toast('error'));
    const later = toast('error');
    const state = pushAll(pushAll(EMPTY_QUEUE, ...errors, waitingInfo), later);
    expect(state.waiting).toEqual([later, waitingInfo]);
  });

  it('ignores duplicates and limits the waiting list', () => {
    const a = toast('info', 'igual');
    expect(pushAll(EMPTY_QUEUE, a, { ...a, id: 999 }).visible).toHaveLength(1);
    const many = Array.from({ length: MAX_VISIBLE + MAX_WAITING + 5 }, () => toast('info'));
    expect(pushAll(EMPTY_QUEUE, ...many).waiting).toHaveLength(MAX_WAITING);
    expect(queueReducer(EMPTY_QUEUE, { type: 'dismiss', id: 12345 })).toBe(EMPTY_QUEUE);
  });
});

describe('notice from the server', () => {
  class FakeSocket {
    readyState = 1;
    onopen: ((e: Event) => void) | null = null;
    onmessage: ((e: MessageEvent) => void) | null = null;
    onclose: ((e: CloseEvent) => void) | null = null;
    onerror: ((e: Event) => void) | null = null;
    send() {}
    close() {}
  }

  it('shows every notice received, even two in a row', () => {
    const socket = new FakeSocket();
    const client = createWsClient({ url: 'ws://x/ws', createSocket: () => socket });
    render(
      <WsProvider client={client}>
        <ToastProvider>
          <p>tela</p>
        </ToastProvider>
      </WsProvider>,
    );
    const send = (payload: unknown) =>
      act(() => {
        socket.onmessage?.({
          data: JSON.stringify({ type: 'notice', payload, ts: 1 }),
        } as MessageEvent);
      });
    send({ level: 'success', text: 'Cena Trabalhar acionada' });
    send({ level: 'error', text: 'Falha no comando', durationMs: 3_000 });
    expect(screen.getByText('Cena Trabalhar acionada')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Falha no comando');
    act(() => vi.advanceTimersByTime(3_000));
    expect(screen.queryByText('Falha no comando')).not.toBeInTheDocument();
    send({ level: 'info', text: '   ' });
    expect(screen.queryByText('   ')).not.toBeInTheDocument();
  });
});
