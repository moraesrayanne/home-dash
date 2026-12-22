import { WEATHER_PATH, type WeatherResponse } from '@hd/shared';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeScreen } from '../screens/HomeScreen.js';
import { TasksProvider } from '../tasks/index.js';
import { Header } from '../layout/Header.js';
import { ToastProvider } from '../notices/index.js';
import { expectNoA11yViolations } from '../test/axe.js';
import { server } from '../test/server.js';
import { WeatherProvider } from '../weather/index.js';
import {
  WsProvider,
  type ConnectionStatus,
  type WsClient,
  type WsClientState,
} from '../ws/index.js';
import { weatherSample } from './weather-samples.js';
import { getHomeMode, isNight, resolveCardState, type CardStates } from './home-mode.js';

// Controllable client: only what the provider and the hooks use.
function fakeClient(initial: WsClientState) {
  let state = initial;
  const listeners = new Set<() => void>();
  const client = {
    start: () => {},
    stop: () => {},
    reportView: () => {},
    onNotice: () => () => {},
    subscribe: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getState: () => state,
  } as unknown as WsClient;
  const set = (next: WsClientState) => {
    state = next;
    listeners.forEach((fn) => fn());
  };
  return { client, set };
}

const msg = (type: string) => ({ type, payload: { some: 'data' }, ts: 1 });
/** The server is simulated here: no position is needed. */
const weather: WeatherResponse = {
  status: 'ok',
  fetchedAt: 1,
  data: weatherSample('sol', Date.UTC(2026, 11, 14, 12, 15)),
  simulated: true,
  refreshInMs: 900_000,
};
const TASKS = {
  status: 'ok',
  fetchedAt: 1,
  data: [{ id: 'a', title: 'Regar as plantas', done: false }],
};
const TASKS_MESSAGE = { type: 'tasks.updated', payload: TASKS, ts: 1 };
const NAMES = ['Seu dia', 'Clima', 'Spotify', 'Sua casa', 'Para hoje'];
const cardsOf = () => NAMES.map((name) => screen.getByRole('region', { name }));

// 09:15 in Sao Paulo (UTC-3).
const DAY = '2026-12-14T12:15:00Z';
const NIGHT = '2026-12-15T01:40:00Z'; // 22:40

beforeEach(() => {
  // Only the clock is faked: axe needs real timers.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(DAY));
});
afterEach(() => vi.useRealTimers());

function renderHome(state: WsClientState) {
  const fake = fakeClient(state);
  const view = render(
    <WsProvider client={fake.client}>
      <WeatherProvider>
        <ToastProvider>
          <TasksProvider>
            <Header />
            <HomeScreen />
          </TasksProvider>
        </ToastProvider>
      </WeatherProvider>
    </WsProvider>,
  );
  return { ...view, set: fake.set };
}

describe('Início screen', () => {
  it('draws the five cards in the grid order of the design', () => {
    renderHome({ status: 'online', messages: {} });
    expect(cardsOf().map((c) => within(c).getByRole('heading', { level: 2 }).textContent)).toEqual(
      NAMES,
    );
  });

  it('has a single h1, the greeting, above the card headings', () => {
    renderHome({ status: 'online', messages: {} });
    const headings = screen.getAllByRole('heading');
    expect(headings[0]).toHaveTextContent('Bom dia.');
    expect(screen.getAllByRole('heading', { level: 1 })).toEqual([headings[0]]);
  });

  it('loading (InicioFull_Loading): every card is a skeleton while there is no data', async () => {
    const { container } = renderHome({ status: 'connecting', messages: {} });
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual(Array(5).fill('loading'));
    expect(container.querySelector('[data-mode="loading"]')).not.toBeNull();
    await expectNoA11yViolations(container);
  });

  it('keeps showing skeletons while reconnecting (it may still get data)', () => {
    renderHome({ status: 'reconnecting', messages: {} });
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual(Array(5).fill('loading'));
  });

  it('no internet (InicioFull_SemInternet): every card shows its notice and the header a chip', async () => {
    const { container } = renderHome({ status: 'offline', messages: {} });
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual(Array(5).fill('error'));
    expect(screen.getByText('Sem conexão com o servidor')).toBeInTheDocument();
    expect(screen.getByText('Agenda desconectada')).toBeInTheDocument();
    expect(container.querySelector('[data-mode="offline"]')).not.toBeNull();
    await expectNoA11yViolations(container);
  });

  it('a failing card does not take the others down', () => {
    // Only the tasks have data; the connection is given up, so the others fail.
    renderHome({
      status: 'offline',
      messages: { 'tasks.updated': TASKS_MESSAGE } as never,
    });
    const cards = cardsOf();
    const tasks = cards.pop();
    const others = cards;
    expect(tasks!.getAttribute('data-status')).toBe('ready');
    expect(others.map((c) => c.getAttribute('data-status'))).toEqual(Array(4).fill('error'));
  });

  it('keeps the last data when the connection drops and shows it again when it returns', async () => {
    server.use(http.post(WEATHER_PATH, () => HttpResponse.json(weather)));
    const all = {
      'player.updated': msg('player.updated'),
      'device.updated': msg('device.updated'),
      'tasks.updated': TASKS_MESSAGE,
    } as never;
    const { set } = renderHome({ status: 'online', messages: all });
    // Seu dia is not fed yet (E6-04).
    const expected = ['loading', 'ready', 'ready', 'ready', 'ready'];
    await waitFor(() =>
      expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual(expected),
    );
    act(() => set({ status: 'reconnecting', messages: all }));
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual(expected);
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();
  });

  it('Seu dia stays as it was when the calendar arrives: its content comes in E6-04', () => {
    const messages = { 'calendar.updated': msg('calendar.updated') } as never;
    renderHome({ status: 'online', messages });
    expect(cardsOf()[0]).toHaveAttribute('data-status', 'loading');
    expect(screen.queryByText('Conteúdo em construção.')).not.toBeInTheDocument();
  });

  it('Clima gets its data from its own request, and the other cards wait for theirs', async () => {
    server.use(http.post(WEATHER_PATH, () => HttpResponse.json(weather)));
    renderHome({ status: 'online', messages: {} });
    expect(await screen.findByText('Dados simulados')).toBeInTheDocument();
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual([
      'loading',
      'ready',
      'loading',
      'loading',
      'loading',
    ]);
  });

  it('without a connection, the weather on screen counts as last data', async () => {
    server.use(http.post(WEATHER_PATH, () => HttpResponse.json(weather)));
    const { set } = renderHome({ status: 'online', messages: {} });
    await screen.findByText('Dados simulados');
    act(() => set({ status: 'offline', messages: {} }));
    expect(screen.getByText('Sem conexão, mostrando os últimos dados')).toBeInTheDocument();
  });

  it('night (InicioFull_Noite): marks the grid as night by the Sao Paulo hour', () => {
    vi.setSystemTime(new Date(NIGHT));
    const all = { 'tasks.updated': TASKS_MESSAGE } as never;
    const { container } = renderHome({ status: 'online', messages: all });
    expect(container.querySelector('[data-mode="night"]')).not.toBeNull();
  });

  it('day: marks the grid as day', () => {
    const all = { 'tasks.updated': TASKS_MESSAGE } as never;
    const { container } = renderHome({ status: 'online', messages: all });
    expect(container.querySelector('[data-mode="day"]')).not.toBeNull();
  });

  it('renders on its own, without a WebSocket provider (loading)', () => {
    render(<HomeScreen />);
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual(Array(5).fill('loading'));
  });
});

describe('home mode', () => {
  const states = (...s: Array<'loading' | 'empty' | 'error' | 'ready'>): CardStates => ({
    seuDia: { status: s[0]! },
    clima: { status: s[1]! },
    spotify: { status: s[2]! },
    casa: { status: s[3]! },
    tarefas: { status: s[4]! },
  });
  const allOf = (s: 'loading' | 'empty' | 'error' | 'ready') => states(s, s, s, s, s);
  const day = new Date(DAY).getTime();
  const night = new Date(NIGHT).getTime();

  it('night runs from 21:00 to 04:59 in America/Sao_Paulo, whatever the device zone', () => {
    const at = (h: number, m = 0) => Date.UTC(2026, 11, 14, h + 3, m);
    expect(isNight(at(20, 59))).toBe(false);
    expect(isNight(at(21))).toBe(true);
    expect(isNight(at(0))).toBe(true);
    expect(isNight(at(4, 59))).toBe(true);
    expect(isNight(at(5))).toBe(false);
  });

  it.each<[string, ConnectionStatus, CardStates, number, string]>([
    ['offline with no data', 'offline', allOf('error'), day, 'offline'],
    [
      'offline but data kept',
      'offline',
      states('ready', 'error', 'error', 'error', 'error'),
      day,
      'day',
    ],
    ['all loading', 'connecting', allOf('loading'), day, 'loading'],
    ['loading beats night', 'online', allOf('loading'), night, 'loading'],
    ['free day (empty cards) in the day', 'online', allOf('empty'), day, 'day'],
    ['ready at night', 'online', allOf('ready'), night, 'night'],
  ])('%s', (_name, connection, s, now, expected) => {
    expect(getHomeMode(s, connection, now)).toBe(expected);
  });

  it('resolveCardState: data wins; without data, offline is an error and the rest is loading', () => {
    expect(resolveCardState(true, 1, 'offline')).toEqual({ status: 'ready', data: 1 });
    expect(resolveCardState(false, undefined, 'offline')).toEqual({ status: 'error' });
    expect(resolveCardState(false, undefined, 'online')).toEqual({ status: 'loading' });
  });
});
