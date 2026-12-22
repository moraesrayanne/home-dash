import type { GoogleStatus, Task } from '@hd/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../App.js';
import { ToastProvider } from '../../../notices/index.js';
import { createAppRouter, createTestHistory } from '../../../router.js';
import { TasksProvider } from '../../../tasks/index.js';
import { CONFIRM_MS, HOLD_MS, UNDO_MS } from '../../../tasks/store.js';
import { expectNoA11yViolations } from '../../../test/axe.js';
import { createWsClient, WsProvider } from '../../../ws/index.js';
import { TAREFAS_SAMPLES } from '../../task-samples.js';
import { TarefasCard } from './TarefasCard.js';
import { listTime } from './tarefas-state.js';

type Sent = { type: string; payload: Record<string, unknown> };

class FakeSocket {
  static last: FakeSocket;
  sent: Sent[] = [];
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor() {
    FakeSocket.last = this;
  }
  send(raw: string) {
    this.sent.push(JSON.parse(raw) as Sent);
  }
  close() {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
}

const A: Task = { id: 'a', title: 'Regar as plantas', done: false };
const B: Task = { id: 'b', title: 'Pagar a conta de luz', done: false };
const C: Task = { id: 'c', title: 'Beber água', done: true };
const done = (task: Task, value = true): Task => ({ ...task, done: value });
const ok = (data: Task[]) => ({ status: 'ok', fetchedAt: Date.now(), data });

let clock = 1;
const receive = (type: string, payload: unknown) =>
  act(() =>
    FakeSocket.last.onmessage?.({
      data: JSON.stringify({ type, payload, ts: (clock += 1) }),
    } as MessageEvent),
  );
const list = (...tasks: Task[]) => receive('tasks.updated', ok(tasks));
const snapshot = (tasks: unknown, google: GoogleStatus = 'connected') =>
  receive('snapshot', { tasks, connections: { google: { status: google } } });
const failure = (text = 'Não foi possível concluir a tarefa.') =>
  receive('notice', { level: 'error', text });
const connect = () =>
  act(() => {
    FakeSocket.last.readyState = 1;
    FakeSocket.last.onopen?.(new Event('open'));
  });
const drop = () => act(() => FakeSocket.last.close());
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const settle = () => pass(HOLD_MS);

/** Commands of the tasks, across every socket opened in the test. */
const commands = () =>
  FakeSocket.last.sent
    .filter(({ type }) => type.startsWith('task.'))
    .map(({ type, payload }) => [type, ...Object.values(payload)]);

async function openHome() {
  const router = createAppRouter(createTestHistory());
  const client = createWsClient({
    url: 'ws://x/ws',
    createSocket: () => new FakeSocket(),
    random: () => 0,
  });
  const view = render(
    <WsProvider client={client}>
      <ToastProvider>
        <TasksProvider>
          <App router={router} />
        </TasksProvider>
      </ToastProvider>
    </WsProvider>,
  );
  await pass(0);
  connect();
  return { ...view, router };
}
async function openWith(...tasks: Task[]) {
  const view = await openHome();
  snapshot(ok(tasks));
  return view;
}

const card = () => screen.getByRole('region', { name: 'Para hoje' });
const box = (task: Task) => within(card()).getByRole('checkbox', { name: task.title });
const rows = () =>
  within(card())
    .getAllByRole('checkbox')
    .map((row) => `${row.getAttribute('aria-checked') === 'true' ? 'x' : '-'} ${row.textContent}`);
const button = (name: string) => within(card()).getByRole('button', { name });
const noButton = (name: string) =>
  expect(within(card()).queryByRole('button', { name })).not.toBeInTheDocument();
const tap = (element: HTMLElement) => fireEvent.click(element, { detail: 1 });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('list', () => {
  it('shows the open tasks first and the count, from the snapshot of a page just loaded', async () => {
    await openWith(C, A, B);
    expect(rows()).toEqual([`- ${A.title}`, `- ${B.title}`, `x ${C.title}`]);
    expect(card()).toHaveTextContent('1 / 3 concluídas');
  });

  it('never shows the due date', async () => {
    await openWith({ ...A, due: '2020-01-02' });
    expect(rows()).toEqual([`- ${A.title}`]);
  });

  it('follows the updates of the server', async () => {
    await openWith(A);
    list(A, B);
    expect(rows()).toHaveLength(2);
  });
});

describe('completing', () => {
  it('checks at once, sends one command, and only then moves the row to the end', async () => {
    await openWith(A, B);
    tap(box(A));
    expect(rows()).toEqual([`x ${A.title}`, `- ${B.title}`]);
    expect(commands()).toEqual([['task.toggle', 'a', true]]);
    expect(card()).toHaveTextContent('1 / 2');
    expect(within(card()).getByText(`Concluída: ${A.title}`)).toHaveAttribute('role', 'status');
    await settle();
    expect(rows()).toEqual([`- ${B.title}`, `x ${A.title}`]);
  });

  it('does not blink with an old list before the confirmation', async () => {
    await openWith(A, B);
    tap(box(A));
    list(A, B);
    expect(box(A)).toBeChecked();
    list(done(A), B);
    expect(box(A)).toBeChecked();
    await pass(CONFIRM_MS);
    expect(box(A)).toBeChecked();
    expect(commands()).toHaveLength(1);
  });

  it('a double tap sends one command and does not reopen the task', async () => {
    await openWith(A, B);
    tap(box(A));
    await pass(200);
    tap(box(A));
    expect(box(A)).toBeChecked();
    expect(commands()).toHaveLength(1);
  });

  it('two different tasks in a row send two commands', async () => {
    await openWith(A, B, C);
    tap(box(A));
    tap(box(B));
    expect(commands()).toEqual([
      ['task.toggle', 'a', true],
      ['task.toggle', 'b', true],
    ]);
  });
});

describe('undoing', () => {
  it('waits for the first answer, so an old list is never taken for the second', async () => {
    await openWith(A, B);
    tap(box(A));
    tap(button('Desfazer'));
    expect(box(A)).not.toBeChecked();
    expect(commands()).toHaveLength(1);
    noButton('Desfazer');
    expect(within(card()).getByText(`Reaberta: ${A.title}`)).toBeInTheDocument();

    list(done(A), B);
    expect(box(A)).not.toBeChecked();
    expect(commands()).toEqual([
      ['task.toggle', 'a', true],
      ['task.toggle', 'a', false],
    ]);
    list(A, B);
    await pass(CONFIRM_MS);
    expect(box(A)).not.toBeChecked();
    expect(screen.queryByText(/não confirmou/)).not.toBeInTheDocument();
  });

  it('is offered for a few seconds', async () => {
    await openWith(A, B);
    tap(box(A));
    list(done(A), B);
    await pass(UNDO_MS - 1);
    button('Desfazer');
    await pass(1);
    noButton('Desfazer');
  });

  it('tapping a done task reopens it, with nothing to undo', async () => {
    await openWith(A, C);
    tap(box(C));
    expect(commands()).toEqual([['task.toggle', 'c', false]]);
    noButton('Desfazer');
    await settle();
    expect(rows()).toEqual([`- ${A.title}`, `- ${C.title}`]);
  });
});

describe('failures', () => {
  it.each([
    ['notice, then list', () => (failure(), list(A, B))],
    ['list, then notice', () => (list(A, B), failure())],
  ])('goes back when the server refuses (%s)', async (_name, refuse) => {
    await openWith(A, B);
    tap(box(A));
    refuse();
    expect(box(A)).not.toBeChecked();
    noButton('Desfazer');
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('Não foi possível concluir');
    expect(screen.queryByText(/não confirmou/)).not.toBeInTheDocument();
  });

  it('goes back when the server confirms and later returns the task as open', async () => {
    await openWith(A, B);
    tap(box(A));
    list(done(A), B);
    list(A, B);
    expect(box(A)).not.toBeChecked();
  });

  it('is never stuck: without an answer it goes back and says so', async () => {
    await openWith(A, B);
    tap(box(A));
    await pass(CONFIRM_MS - 1);
    expect(box(A)).toBeChecked();
    await pass(1);
    expect(box(A)).not.toBeChecked();
    expect(screen.getByText(/não confirmou a mudança/)).toBeInTheDocument();
  });

  it('an unknown list format is a failure of the card, not of the screen', async () => {
    await openHome();
    snapshot({ status: 'ok', fetchedAt: 1, data: [{ nope: true }] });
    expect(card()).toHaveTextContent('Não foi possível carregar');
  });
});

describe('without a connection', () => {
  it('does not pretend to save: nothing changes and it says why', async () => {
    await openWith(A, B);
    drop();
    tap(box(A));
    expect(box(A)).not.toBeChecked();
    expect(screen.getByText(/não podem ser alteradas agora/)).toBeInTheDocument();
    tap(button('Nova tarefa'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not send what Google would refuse', async () => {
    await openHome();
    snapshot({ ...ok([A]), status: 'stale' }, 'needs_reauth');
    tap(box(A));
    expect(box(A)).not.toBeChecked();
    expect(commands()).toEqual([]);
    expect(screen.getByText(/Conecte o Google de novo/)).toBeInTheDocument();
  });

  it.each([
    ['was done', done(A), true],
    ['was lost', A, false],
  ])('the snapshot after a drop tells that the command %s', async (_name, now, checked) => {
    await openWith(A, B);
    tap(box(A));
    drop();
    expect(box(A)).toBeChecked();
    await pass(2_000);
    connect();
    snapshot(ok([now, B]));
    if (checked) expect(box(A)).toBeChecked();
    else expect(box(A)).not.toBeChecked();
    expect(screen.queryAllByText(/não confirmou/)).toHaveLength(checked ? 0 : 1);
  });
});

describe('all done', () => {
  it('replaces the list, shows it again on request and goes back to it when one is reopened', async () => {
    const { container } = await openWith(A, C);
    tap(box(A));
    expect(rows()).toHaveLength(2);
    await settle();
    expect(card()).toHaveTextContent('Tudo feito por hoje');
    expect(card()).toHaveTextContent('2 de 2 tarefas concluídas');
    button('Desfazer');

    tap(button('Ver concluídas'));
    expect(rows()).toEqual([`x ${A.title}`, `x ${C.title}`]);
    noButton('Desfazer');
    vi.useRealTimers();
    await expectNoA11yViolations(container);
    vi.useFakeTimers();
    tap(button('Voltar'));
    expect(card()).toHaveTextContent('Tudo feito por hoje');
  });

  it('can be undone', async () => {
    await openWith(A);
    tap(box(A));
    await settle();
    tap(button('Desfazer'));
    expect(rows()).toEqual([`- ${A.title}`]);
  });
});

describe('new task', () => {
  const field = () => screen.getByRole('textbox', { name: 'O que precisa ser feito?' });
  const dialog = () => screen.queryByRole('dialog', { name: 'Nova tarefa' });
  const save = () => fireEvent.submit(field().closest('form')!);
  const write = (title: string) => fireEvent.change(field(), { target: { value: title } });
  const NEW: Task = { id: 'new', title: 'Comprar pão', done: false };

  it('sends the title once and closes when the server lists the task', async () => {
    await openWith(A);
    tap(button('Nova tarefa'));
    expect(field()).toHaveFocus();
    write('  Comprar pão ');
    save();
    save();
    expect(commands()).toEqual([['task.add', 'Comprar pão']]);
    list(A);
    expect(dialog()).toBeInTheDocument();
    list(A, NEW);
    expect(dialog()).not.toBeInTheDocument();
    expect(rows()).toEqual([`- ${A.title}`, '- Comprar pão']);
    expect(within(card()).getByText('Tarefa adicionada: Comprar pão')).toBeInTheDocument();
  });

  it('is not confused by another task with the same title', async () => {
    await openWith(NEW);
    tap(button('Nova tarefa'));
    write(NEW.title);
    save();
    list(NEW);
    expect(dialog()).toBeInTheDocument();
    list(NEW, { ...NEW, id: 'new-2' });
    expect(dialog()).not.toBeInTheDocument();
  });

  it('an empty title is not sent', async () => {
    await openWith(A);
    tap(button('Nova tarefa'));
    write('   ');
    save();
    expect(commands()).toEqual([]);
    expect(field()).toBeInvalid();
    expect(screen.getByText('Escreva a tarefa.')).toBeInTheDocument();
  });

  it.each([
    ['no answer', () => pass(CONFIRM_MS)],
    ['an error of the server', () => Promise.resolve(failure('Não foi possível criar a tarefa.'))],
  ])('keeps the text after %s, and still accepts a late confirmation', async (_name, fail) => {
    await openWith(A);
    tap(button('Nova tarefa'));
    write(NEW.title);
    save();
    await fail();
    expect(screen.getByText('O servidor não confirmou a tarefa')).toBeInTheDocument();
    expect(field()).toHaveValue(NEW.title);
    list(A, NEW);
    expect(dialog()).not.toBeInTheDocument();
  });

  it('says when it could not be sent, and sends it after the connection is back', async () => {
    await openWith(A);
    tap(button('Nova tarefa'));
    write(NEW.title);
    drop();
    save();
    expect(screen.getByText('A tarefa não foi enviada.', { exact: false })).toBeInTheDocument();
    await pass(2_000);
    connect();
    save();
    expect(commands()).toEqual([['task.add', NEW.title]]);
  });

  it('cancels, also with Esc, and a new one starts empty', async () => {
    await openWith(A);
    tap(button('Nova tarefa'));
    write('abc');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(dialog()).not.toBeInTheDocument();
    tap(button('Nova tarefa'));
    expect(field()).toHaveValue('');
    fireEvent(dialog()!, new Event('cancel', { cancelable: true }));
    expect(dialog()).not.toBeInTheDocument();
    expect(commands()).toEqual([]);
  });

  it('opens from the empty card too, and passes axe', async () => {
    const { container } = await openWith();
    tap(button('Nova tarefa'));
    vi.useRealTimers();
    await expectNoA11yViolations(container);
  });
});

describe('keyboard focus', () => {
  const press = (element: HTMLElement) => {
    element.focus();
    fireEvent.click(element, { detail: 0 });
  };

  it('stays on the task when its row moves', async () => {
    await openWith(A, B);
    press(box(A));
    // What browsers do to the focus when a row is moved, and jsdom may not.
    box(A).blur();
    await settle();
    expect(box(A)).toHaveFocus();
  });

  it('goes to the undo button when the list goes away, and back to the task', async () => {
    await openWith(A);
    press(box(A));
    await settle();
    expect(button('Desfazer')).toHaveFocus();
    press(button('Desfazer'));
    expect(box(A)).toHaveFocus();
  });
});

it('keeps a tap not confirmed yet across a change of tab', async () => {
  const { router } = await openWith(A, B);
  tap(box(A));
  await act(() => router.navigate({ to: '/agenda' }));
  await act(() => router.navigate({ to: '/' }));
  expect(box(A)).toBeChecked();
});

describe('Google account', () => {
  it.each<[GoogleStatus, string, string]>([
    ['disconnected', 'Conecte a sua conta Google', 'Conectar conta'],
    ['needs_reauth', 'Google desconectado', 'Reconectar conta'],
    ['not_configured', 'Google não configurado', 'Ver conexões'],
  ])('%s without a list: leads to the accounts', async (google, title, link) => {
    const { container } = await openHome();
    snapshot({ status: 'error', fetchedAt: null, data: null }, google);
    expect(within(card()).getByRole('heading', { name: title })).toBeInTheDocument();
    expect(within(card()).getByRole('link', { name: link })).toHaveAttribute('href', '/conexoes');
    expect(card()).toHaveTextContent('— / —');
    vi.useRealTimers();
    await expectNoA11yViolations(container);
  });

  it('not_configured with a list shows it: the simulated mode has no account', async () => {
    await openHome();
    snapshot(ok([A]), 'not_configured');
    expect(within(card()).getAllByRole('checkbox')).toHaveLength(1);
    expect(within(card()).queryByRole('link')).not.toBeInTheDocument();
  });

  it('needs_reauth with a list keeps it, with its time and the link', async () => {
    await openHome();
    snapshot({ ...ok([A]), status: 'stale' }, 'needs_reauth');
    expect(rows()).toHaveLength(1);
    expect(card()).toHaveTextContent('Atualizado às');
    expect(within(card()).getByRole('link', { name: 'Reconectar conta' })).toBeInTheDocument();
  });

  it('believes the integration too, when it says that Google refused the account', async () => {
    await openHome();
    snapshot({ status: 'error', fetchedAt: null, data: null, cause: 'needs_reauth' });
    expect(within(card()).getByRole('link', { name: 'Reconectar conta' })).toBeInTheDocument();
  });

  it('a disconnected account takes the old list away', async () => {
    await openHome();
    snapshot(ok([A]), 'disconnected');
    expect(card()).not.toHaveTextContent(A.title);
  });
});

describe('drawing of each state', () => {
  beforeEach(() => vi.useRealTimers());
  const withLink = new Set(['reconectar', 'desconectado', 'sem-acesso', 'nao-configurado']);

  it.each(Object.keys(TAREFAS_SAMPLES).filter((name) => !withLink.has(name)))(
    '%s passes axe',
    async (name) => {
      const { container } = render(<TarefasCard {...TAREFAS_SAMPLES[name]!(Date.now())} />);
      await expectNoA11yViolations(container);
    },
  );

  it('loading says so, visibly with reduced motion', () => {
    render(<TarefasCard status="loading" />);
    expect(card()).toHaveAttribute('aria-busy', 'true');
    expect(within(card()).getByText('Carregando')).toHaveClass('motion-reduce:not-sr-only');
  });

  it('the retry button exists only when there is something to retry', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<TarefasCard status="error" />);
    noButton('Tentar de novo');
    rerender(<TarefasCard status="error" onRetry={onRetry} />);
    fireEvent.click(button('Tentar de novo'));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('the time of an old list has the day when it is not today', () => {
    const now = Date.UTC(2026, 11, 14, 15);
    expect(listTime(now - 3_600_000, now)).toBe('Atualizado às 11:00');
    expect(listTime(now - 24 * 3_600_000, now)).toBe('Atualizado em 13 de dezembro, 12:00');
    expect(listTime(null, now)).toBe('Lista desatualizada');
  });
});
