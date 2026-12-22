import { DEFAULT_SETTINGS } from '@hd/shared';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeScreen } from '../screens/HomeScreen.js';
import { Header } from '../layout/Header.js';
import { LocationProvider } from '../location/index.js';
import { ToastProvider } from '../notices/index.js';
import { expectNoA11yViolations } from '../test/axe.js';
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
const weather = {
  type: 'weather.updated',
  payload: {
    status: 'ok',
    fetchedAt: 1,
    data: weatherSample('sol', Date.UTC(2026, 11, 14, 12, 15)),
  },
  ts: 1,
};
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
      <ToastProvider>
        <Header />
        <HomeScreen />
      </ToastProvider>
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
    // Only the calendar has data; the connection is given up, so the others fail.
    renderHome({
      status: 'offline',
      messages: { 'calendar.updated': msg('calendar.updated') } as never,
    });
    const [seuDia, ...others] = cardsOf();
    expect(seuDia!.getAttribute('data-status')).toBe('ready');
    expect(others.map((c) => c.getAttribute('data-status'))).toEqual(Array(4).fill('error'));
  });

  it('keeps the last data when the connection drops and shows it again when it returns', () => {
    const all = {
      'calendar.updated': msg('calendar.updated'),
      'weather.updated': weather,
      'player.updated': msg('player.updated'),
      'device.updated': msg('device.updated'),
      'tasks.updated': msg('tasks.updated'),
    } as never;
    const { set } = renderHome({ status: 'online', messages: all });
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual(Array(5).fill('ready'));
    act(() => set({ status: 'reconnecting', messages: all }));
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual(Array(5).fill('ready'));
    expect(screen.queryByText(/Sem conexão/)).not.toBeInTheDocument();
  });

  it('after a reload, Clima is drawn from the snapshot and the other cards wait for theirs', () => {
    const snapshot = {
      type: 'snapshot',
      payload: {
        weather: weather.payload,
        settings: {
          ...DEFAULT_SETTINGS,
          weather: { city: 'Cidade Exemplo', latitude: 0, longitude: 0 },
        },
      },
      ts: 5,
    };
    renderHome({ status: 'online', messages: { snapshot } as never });
    const clima = screen.getByRole('region', { name: 'Clima' });
    expect(clima).toHaveAttribute('data-status', 'ready');
    expect(within(clima).getByText('Cidade Exemplo')).toBeInTheDocument();
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual([
      'loading',
      'ready',
      'loading',
      'loading',
      'loading',
    ]);
  });

  it('data arrives card by card', () => {
    const { set } = renderHome({ status: 'online', messages: {} });
    act(() => set({ status: 'online', messages: { 'weather.updated': weather } as never }));
    expect(cardsOf().map((c) => c.getAttribute('data-status'))).toEqual([
      'loading',
      'ready',
      'loading',
      'loading',
      'loading',
    ]);
  });

  it('night (InicioFull_Noite): marks the grid as night by the Sao Paulo hour', () => {
    vi.setSystemTime(new Date(NIGHT));
    const all = { 'calendar.updated': msg('calendar.updated') } as never;
    const { container } = renderHome({ status: 'online', messages: all });
    expect(container.querySelector('[data-mode="night"]')).not.toBeNull();
  });

  it('day: marks the grid as day', () => {
    const all = { 'calendar.updated': msg('calendar.updated') } as never;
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

describe('Weather location', () => {
  afterEach(() => {
    localStorage.clear();
    Reflect.deleteProperty(navigator, 'geolocation');
  });

  it('asks for the position of the device only after the tap', () => {
    const getCurrentPosition = vi.fn();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition },
    });
    vi.stubGlobal('isSecureContext', true);
    const { client } = fakeClient({
      status: 'online',
      messages: {
        'weather.updated': {
          type: 'weather.updated',
          payload: { status: 'error', fetchedAt: null, data: null, cause: 'not_configured' },
          ts: 1,
        },
      },
    } as unknown as WsClientState);
    render(
      <WsProvider client={client}>
        <LocationProvider>
          <ToastProvider>
            <HomeScreen />
          </ToastProvider>
        </LocationProvider>
      </WsProvider>,
    );

    const button = screen.getByRole('button', { name: 'Usar a localização deste aparelho' });
    expect(getCurrentPosition).not.toHaveBeenCalled();
    fireEvent.click(button);
    return vi
      .waitFor(() => expect(getCurrentPosition).toHaveBeenCalledOnce())
      .finally(() => {
        vi.unstubAllGlobals();
      });
  });
});
