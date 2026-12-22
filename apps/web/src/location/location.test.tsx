import { apiError, DEFAULT_SETTINGS, SettingsPatchSchema, type Settings } from '@hd/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LocationProvider, useDeviceLocation } from './index.js';
import { CHECK_INTERVAL_MS, ENABLED_KEY } from './reporter.js';

// Synthetic positions, in the middle of the ocean.
const HOME = { latitude: 0.1234, longitude: -20.5678 };
const NEARBY = { latitude: 0.14, longitude: -20.56 };
const AWAY = { latitude: 5.4321, longitude: -25.8765 };

type Answer = typeof HOME | 'denied' | 'no signal' | 'timeout' | 'pending';
const CODES = { denied: 1, 'no signal': 2, timeout: 3 };

let answer: Answer;
let permission: PermissionState;
let weather: Settings['weather'];
let puts: unknown[];
let gets: number;
/** While set, the server answers this instead of the settings. */
let failure: (() => Promise<Response>) | null;

const getCurrentPosition = vi.fn((ok: PositionCallback, fail?: PositionErrorCallback | null) => {
  if (answer === 'pending') return;
  if (typeof answer === 'string') fail?.({ code: CODES[answer] } as GeolocationPositionError);
  else ok({ coords: answer } as GeolocationPosition);
});

function Probe() {
  const { status, turnOn, turnOff } = useDeviceLocation();
  return (
    <>
      <output>{status}</output>
      <button onClick={turnOn}>ligar</button>
      <button onClick={turnOff}>desligar</button>
    </>
  );
}

const refuse = (code: 'INTERNAL_ERROR' | 'UNAUTHORIZED', status: number) =>
  Promise.resolve(Response.json(apiError(code), { status }));

/** Lets the time pass, then everything that was waiting for an answer finish. */
const settle = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let turn = 0; turn < 5; turn += 1) await vi.advanceTimersByTimeAsync(0);
  });
const click = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
  await settle();
};
const status = () => screen.getByRole('status').textContent;

async function open({ enabled = false } = {}) {
  if (enabled) localStorage.setItem(ENABLED_KEY, '1');
  const view = render(
    <LocationProvider>
      <Probe />
    </LocationProvider>,
  );
  await settle();
  return view;
}

const online = () => window.dispatchEvent(new Event('online'));
const visible = () => document.dispatchEvent(new Event('visibilitychange'));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
  localStorage.clear();
  getCurrentPosition.mockClear();
  answer = HOME;
  permission = 'granted';
  weather = { ...DEFAULT_SETTINGS.weather };
  puts = [];
  gets = 0;
  failure = null;
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition },
  });
  Object.defineProperty(navigator, 'permissions', {
    configurable: true,
    value: { query: () => Promise.resolve({ state: permission }) },
  });
  // Not MSW: its answers take real time, and here the clock is fake.
  vi.stubGlobal('fetch', (path: string, { method, body }: RequestInit) => {
    expect(path).toBe('/api/settings'); // and so no position in the address
    if (method === 'PUT') puts.push(JSON.parse(String(body)));
    else gets += 1;
    if (failure) return failure();
    if (method === 'PUT') {
      const patch = SettingsPatchSchema.parse(puts.at(-1));
      weather = { ...weather, ...patch.weather } as Settings['weather'];
    }
    return Promise.resolve(Response.json({ ...DEFAULT_SETTINGS, weather } satisfies Settings));
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'geolocation');
  Reflect.deleteProperty(navigator, 'permissions');
});

describe('a device where it was not turned on', () => {
  it('asks for no permission and sends nothing', async () => {
    await open();
    act(() => {
      online();
      visible();
    });
    await settle(CHECK_INTERVAL_MS * 3);
    expect(status()).toBe('off');
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(gets).toBe(0);
    expect(puts).toEqual([]);
  });
});

describe('turning on', () => {
  it('waits for the permission, then sends the rounded position', async () => {
    answer = 'pending';
    await open();
    await click('ligar');
    expect(status()).toBe('requesting');

    answer = HOME;
    await click('ligar');
    expect(status()).toBe('on');
    expect(puts).toEqual([{ weather: { city: null, latitude: 0.12, longitude: -20.57 } }]);
  });

  it('keeps the choice in the browser, but never the position', async () => {
    await open();
    await click('ligar');
    expect(puts).toHaveLength(1);
    expect({ ...localStorage }).toEqual({ [ENABLED_KEY]: '1' });
    expect({ ...sessionStorage }).toEqual({});
  });

  it.each([
    ['no signal', 'unavailable'],
    ['timeout', 'unavailable'],
    ['denied', 'denied'],
  ] as const)('%s ends as %s and sends nothing', async (reading, expected) => {
    answer = reading;
    await open();
    await click('ligar');
    expect(status()).toBe(expected);
    expect(gets).toBe(0);
    expect(puts).toEqual([]);
  });

  it('is unavailable, not denied, on a page without HTTPS', async () => {
    vi.stubGlobal('isSecureContext', false);
    await open();
    await click('ligar');
    expect(status()).toBe('unavailable');
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });

  it('works until the page closes when the storage is blocked', async () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await open();
    await click('ligar');
    blocked.mockRestore();
    expect(status()).toBe('on');
    expect(puts).toHaveLength(1);
  });
});

describe('checks of a device already on', () => {
  beforeEach(() => {
    weather = { city: 'Cidade de teste', latitude: 0.12, longitude: -20.57 };
  });

  it('checks on opening and leaves the saved position alone within 5 km', async () => {
    answer = NEARBY;
    await open({ enabled: true });
    expect(status()).toBe('on');
    expect(gets).toBe(1);
    expect(puts).toEqual([]);
    expect(weather.city).toBe('Cidade de teste');
  });

  it('checks once on opening under StrictMode', async () => {
    answer = AWAY;
    localStorage.setItem(ENABLED_KEY, '1');
    render(
      <StrictMode>
        <LocationProvider>
          <Probe />
        </LocationProvider>
      </StrictMode>,
    );
    await settle();
    expect(puts).toHaveLength(1);
  });

  it.each([
    ['within an hour', () => settle(CHECK_INTERVAL_MS)],
    ['when the network comes back', async () => void online()],
    ['when the page becomes visible', async () => void visible()],
  ])('sends the new city, without the old name, %s', async (_when, trigger) => {
    await open({ enabled: true });
    expect(puts).toEqual([]);
    answer = AWAY;
    await trigger();
    await settle();
    expect(puts).toEqual([{ weather: { city: null, latitude: 5.43, longitude: -25.88 } }]);
  });

  it.each([
    ['no network', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['a server error', () => refuse('INTERNAL_ERROR', 500)],
    ['an expired session', () => refuse('UNAUTHORIZED', 401)],
  ])('after %s, stays on and tries again on the next check', async (_what, response) => {
    answer = AWAY;
    failure = response;
    await open({ enabled: true });
    expect(status()).toBe('on');
    expect(puts).toEqual([]);

    failure = null;
    await settle(CHECK_INTERVAL_MS);
    expect(puts).toHaveLength(1);
  });

  it('recovers by itself from a position that was unavailable', async () => {
    answer = 'timeout';
    await open({ enabled: true });
    expect(status()).toBe('unavailable');
    answer = AWAY;
    await settle(CHECK_INTERVAL_MS);
    expect(status()).toBe('on');
    expect(puts).toHaveLength(1);
  });

  it('does not open the permission dialog again after a refusal, except on a tap', async () => {
    answer = 'denied';
    permission = 'prompt'; // the dialog was closed without an answer
    await open({ enabled: true });
    await settle(CHECK_INTERVAL_MS * 3);
    expect(status()).toBe('denied');
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);

    await click('ligar');
    expect(getCurrentPosition).toHaveBeenCalledTimes(2);
  });

  it('comes back by itself once the permission is given in the browser settings', async () => {
    answer = 'denied';
    permission = 'denied';
    await open({ enabled: true });
    expect(status()).toBe('denied');
    answer = AWAY;
    permission = 'granted';
    await settle(CHECK_INTERVAL_MS);
    expect(status()).toBe('on');
    expect(puts).toHaveLength(1);
  });
});

describe('turning off', () => {
  it('stops the checks, forgets the choice and keeps the saved position', async () => {
    await open({ enabled: true });
    const saved = weather;
    await click('desligar');
    answer = AWAY;
    await settle(CHECK_INTERVAL_MS * 2);
    expect(status()).toBe('off');
    expect(localStorage).toHaveLength(0);
    expect(puts).toHaveLength(1);
    expect(weather).toEqual(saved);
  });

  it('drops a position that arrives afterwards', async () => {
    answer = 'pending';
    await open();
    await click('ligar');
    const [deliver] = getCurrentPosition.mock.calls[0]!;
    await click('desligar');
    deliver({ coords: HOME } as GeolocationPosition);
    await settle();
    expect(status()).toBe('off');
    expect(gets).toBe(0);
  });

  it('follows another tab of the same device', async () => {
    await open({ enabled: true });
    localStorage.clear();
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: ENABLED_KEY })));
    expect(status()).toBe('off');
  });

  it('sends nothing after leaving the panel (logout)', async () => {
    const { unmount } = await open({ enabled: true });
    unmount();
    getCurrentPosition.mockClear();
    online();
    await settle(CHECK_INTERVAL_MS * 2);
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });
});

it('is off and inert without the provider', () => {
  render(<Probe />);
  fireEvent.click(screen.getByRole('button', { name: 'ligar' }));
  expect(status()).toBe('off');
  expect(localStorage).toHaveLength(0);
});
