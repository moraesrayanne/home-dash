import type { CalendarEvent, GoogleStatus } from '@hd/shared';
import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../App.js';
import { ToastProvider } from '../../../notices/index.js';
import { createAppRouter, createTestHistory } from '../../../router.js';
import { TasksProvider } from '../../../tasks/index.js';
import { expectNoA11yViolations } from '../../../test/axe.js';
import { OFFLINE_AFTER_MS } from '../../../ws/client.js';
import { createWsClient, WsProvider } from '../../../ws/index.js';
import { at, DIA_SAMPLES, timed, wholeDays } from '../../day-samples.js';
import { SeuDiaCard } from './SeuDiaCard.js';

class FakeSocket {
  static last: FakeSocket;
  readyState = 0;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  constructor() {
    FakeSocket.last = this;
  }
  send() {}
  close() {
    this.readyState = 3;
    this.onclose?.({} as CloseEvent);
  }
}

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const MINUTE = 60_000;
let ts = 1;
const receive = (type: string, payload: unknown) =>
  act(() =>
    FakeSocket.last.onmessage?.({
      data: JSON.stringify({ type, payload, ts: (ts += 1) }),
    } as MessageEvent),
  );
const state = (events: CalendarEvent[] | null, more: object = {}) => ({
  status: 'ok',
  fetchedAt: Date.now(),
  data: events && { events, partial: false },
  ...more,
});
const snapshot = (calendar: unknown, google: GoogleStatus = 'connected') =>
  receive('snapshot', { calendar, connections: { google: { status: google } } });

function mount(path = '/') {
  const client = createWsClient({
    url: 'ws://x/ws',
    createSocket: () => new FakeSocket(),
    random: () => 0,
  });
  render(
    <WsProvider client={client}>
      <ToastProvider>
        <TasksProvider>
          <App router={createAppRouter(createTestHistory(path))} />
        </TasksProvider>
      </ToastProvider>
    </WsProvider>,
  );
}
async function openAt(time: number) {
  vi.setSystemTime(time);
  mount();
  await pass(0);
  act(() => {
    FakeSocket.last.readyState = 1;
    FakeSocket.last.onopen?.(new Event('open'));
  });
}
const card = () => screen.getByRole('region', { name: 'Seu dia' });
const rows = (name: RegExp) =>
  within(within(card()).getByRole('list', { name }))
    .getAllByRole('listitem')
    .map((row) => row.textContent);

const A = timed('Reunião', at(10), 60, undefined, 'Sala 2');
const B = timed('Dentista', at(14, 30), 45);
const C = timed('Aula', at(9, 0, 15), 60);

describe('with the server', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('follows the clock by itself: next, now, end of the day and the next day', async () => {
    await openAt(at(9, 34) + 30_000);
    snapshot(state([A, B, C]));
    expect(card()).toHaveTextContent('2 eventos');
    expect(card()).toHaveTextContent('em 26 min');
    await pass(30_000);
    expect(card()).toHaveTextContent('A seguir · em 25 min');
    expect(rows(/^Hoje/)).toEqual(['14:30DentistaTrabalho']);
    expect(rows(/^Amanhã/)).toEqual(['09:00Aula']);

    await pass(65 * MINUTE);
    expect(card()).toHaveTextContent('Agora · termina em 20 min');
    expect(card().querySelector('[data-slot="progress"]')).toHaveStyle({ width: '67%' });
    await pass(20 * MINUTE);
    expect(card()).toHaveTextContent('A seguir · em 3 h 30 min');
    expect(card()).toHaveTextContent('Mais nada hoje depois deste.');

    await pass(5 * 60 * MINUTE);
    expect(card()).toHaveTextContent('Nada mais por hoje');
    expect(card()).toHaveTextContent('Amanhã, 09:00 · Aula');
    expect(card()).toHaveTextContent('2 concluídos');
    expect(rows(/^Hoje/)[0]).toBe('10:00ReuniãoTrabalho · Sala 2Concluído');

    await pass(8 * 60 * MINUTE);
    expect(card()).toHaveTextContent('Hoje, 15 de dezembro');
    expect(card()).toHaveTextContent('A seguir · em 9 h');
    expect(card()).toHaveTextContent('1 evento');
    expect(card()).toHaveTextContent('Nenhum compromisso.');
  });

  it('a later message replaces the snapshot', async () => {
    await openAt(at(9));
    snapshot(state([A]));
    receive('calendar.updated', state([]));
    expect(card()).toHaveTextContent('Dia livre');
    expect(card()).toHaveTextContent('Livre');
  });

  it.each<[GoogleStatus, string, string]>([
    ['disconnected', 'Conecte a sua conta Google', 'Conectar conta'],
    ['needs_reauth', 'Google desconectado', 'Reconectar conta'],
    ['not_configured', 'Google não configurado', 'Ver conexões'],
  ])('without an agenda, account %s leads to the connections', async (google, title, link) => {
    await openAt(at(9));
    const cause = google === 'needs_reauth' ? 'needs_reauth' : 'not_configured';
    snapshot(state(null, { status: 'error', fetchedAt: null, cause }), google);
    expect(within(card()).getByRole('heading', { name: title })).toBeInTheDocument();
    expect(within(card()).getByRole('link', { name: link })).toHaveAttribute('href', '/conexoes');
  });

  it('an account disconnected takes the agenda away at once', async () => {
    await openAt(at(9));
    snapshot(state([A]));
    receive('connections.updated', { google: { status: 'disconnected' } });
    expect(card()).not.toHaveTextContent('Reunião');
    expect(card()).toHaveTextContent('Conecte a sua conta Google');
  });

  it('shows the invented agenda of the simulated server, which has no credentials', async () => {
    await openAt(at(9));
    snapshot(state([A]), 'not_configured');
    expect(card()).toHaveTextContent('Reunião');
  });

  it('an old agenda says since when, and how to fix it when it is the account', async () => {
    await openAt(at(9, 15));
    snapshot(state([A], { status: 'stale', fetchedAt: at(8, 10), cause: 'timeout' }));
    expect(card()).toHaveTextContent('Atualizado às 08:10');
    expect(within(card()).queryByRole('link')).not.toBeInTheDocument();
    snapshot(
      state([A], { status: 'stale', fetchedAt: at(8, 10), cause: 'needs_reauth' }),
      'needs_reauth',
    );
    expect(card()).toHaveTextContent('Reunião');
    expect(within(card()).getByRole('link', { name: 'Reconectar conta' })).toBeInTheDocument();
  });

  it('warns when a calendar could not be read, also on a day that looks free', async () => {
    await openAt(at(9));
    snapshot(state([A], { data: { events: [A], partial: true } }));
    expect(card()).toHaveTextContent('Algum calendário não foi lido.');
    snapshot(state([], { data: { events: [], partial: true } }));
    expect(card()).toHaveTextContent('Algum calendário não foi lido.');
    expect(card()).toHaveTextContent('Nenhum compromisso hoje nos calendários que foram lidos.');
  });

  it('fails on an error without data and on a payload it does not know', async () => {
    await openAt(at(9));
    expect(card()).toHaveAttribute('data-status', 'loading');
    snapshot(state(null, { status: 'error', fetchedAt: null, cause: 'timeout' }));
    expect(card()).toHaveTextContent('Agenda desconectada');
    snapshot(state([A]));
    expect(card()).toHaveAttribute('data-status', 'ready');
    snapshot({ some: 'data' });
    expect(card()).toHaveAttribute('data-status', 'error');
  });

  it('counts as last data when the connection drops, unless it is empty of data', async () => {
    await openAt(at(9));
    snapshot(state(null, { status: 'error', fetchedAt: null, cause: 'timeout' }));
    act(() => FakeSocket.last.close());
    await pass(OFFLINE_AFTER_MS);
    expect(screen.queryByText('Sem conexão, mostrando os últimos dados')).toBeNull();
    snapshot(state([A]));
    expect(screen.getByText('Sem conexão, mostrando os últimos dados')).toBeInTheDocument();
    expect(card()).toHaveTextContent('Reunião');
  });
});

describe('content', () => {
  const show = (events: CalendarEvent[], now = at(9, 15)) =>
    render(<SeuDiaCard status="ready" data={{ agenda: { events, partial: false }, now }} />);

  it('lists every event of a busy day in a scrolling list', () => {
    render(<SeuDiaCard {...DIA_SAMPLES['muitos']!} />);
    expect(card()).toHaveTextContent('10 eventos');
    expect(rows(/^Hoje/)).toHaveLength(9);
    expect(within(card()).getByRole('list', { name: /^Hoje/ })).toHaveClass('overflow-y-auto');
    expect(rows(/^Amanhã/)).toHaveLength(2);
    expect(card()).toHaveTextContent('Mais 2 compromissos');
  });

  it('all-day events beyond the second go to the list', () => {
    render(<SeuDiaCard {...DIA_SAMPLES['varios-dia-todo']!} />);
    expect(rows(/^Dia todo/)).toHaveLength(2);
    expect(rows(/^Hoje/).slice(0, 2)).toEqual([
      'dia todoSemana de provasEstudos',
      'dia todoRodízio do carroPessoal',
    ]);
  });

  it('only all-day events: does not say that the day is over', () => {
    show([wholeDays('Feriado', 14), C]);
    expect(card()).toHaveTextContent('Dia todo · Feriado');
    expect(card()).toHaveTextContent('Nenhum horário marcado hoje');
    expect(card()).not.toHaveTextContent('Nada mais por hoje');
    expect(card()).toHaveTextContent('1 evento');
  });

  it('end of the day without anything tomorrow', () => {
    show([A], at(20));
    expect(card()).toHaveTextContent('1 concluído');
    expect(card()).toHaveTextContent('Amanhã está livre');
  });

  it('end of the day: highlights the first with a time and lists the rest of tomorrow', () => {
    show([A, wholeDays('Feriado', 15), C], at(20));
    expect(card()).toHaveTextContent('Amanhã, 09:00 · Aula');
    expect(rows(/^Mais amanhã/)).toEqual(['dia todoFeriado']);
  });

  it('has nothing to tap when the account is fine', () => {
    show([A, B, C]);
    expect(within(card()).queryAllByRole('button')).toEqual([]);
    expect(within(card()).queryAllByRole('link')).toEqual([]);
  });

  it.each(Object.keys(DIA_SAMPLES))('%s has no accessibility violations', async (name) => {
    const path = `/?estado=dia-${name}`;
    // The preview reads the address of the page, not the one of the router.
    window.history.replaceState(null, '', path);
    mount(path);
    await screen.findByRole('region', { name: 'Seu dia' });
    expect(card()).toHaveAttribute(
      'data-status',
      expect.stringMatching(/^(ready|empty|error|loading)$/),
    );
    await expectNoA11yViolations(card());
    window.history.replaceState(null, '', '/');
  });
});
