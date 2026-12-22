import {
  apiError,
  WEATHER_PATH,
  WeatherRequestSchema,
  type Position,
  type WeatherResponse,
} from '@hd/shared';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { weatherSample } from '../home/weather-samples.js';
import { LOCATION_KEY } from '../location/memory.js';
import { ASKING_AFTER_MS, NO_POSITION_RETRY_MS, RETRY_MS } from './device-weather.js';
import { useDeviceWeather, useHasWeather, WeatherProvider } from './index.js';

// Synthetic positions, in the middle of the ocean.
const HOME = { latitude: 0.1234, longitude: -20.5678 };
const NEARBY = { latitude: 0.14, longitude: -20.56 };
const AWAY = { latitude: 5.4321, longitude: -25.8765 };
const HOME_SENT = { latitude: 0.12, longitude: -20.57 };
const AWAY_SENT = { latitude: 5.43, longitude: -25.88 };
const INTERVAL = 15 * 60_000;

type Answer = Position | 'denied' | 'no signal' | 'timeout' | 'pending';
const CODES = { denied: 1, 'no signal': 2, timeout: 3 };

let answer: Answer;
let permission: PermissionState;
let simulated: boolean;
/** Every body sent, null included. */
let asked: (Position | null)[];
/** While set, the server answers a position with this. */
let respond: ((position: Position) => Promise<Response>) | null;

const getCurrentPosition = vi.fn((ok: PositionCallback, fail?: PositionErrorCallback | null) => {
  if (answer === 'pending') return;
  if (typeof answer === 'string') fail?.({ code: CODES[answer] } as GeolocationPositionError);
  else ok({ coords: answer } as GeolocationPosition);
});

/** The temperature tells which place the weather is of. */
const weatherOf = (position: Position | null): WeatherResponse => {
  const data = weatherSample('sol', Date.now());
  data.current.temperatureC = position ? Math.round(position.latitude * 100) : 99;
  return { status: 'ok', fetchedAt: 1, data, simulated, refreshInMs: INTERVAL };
};
const failure = (cause: WeatherResponse['cause']): WeatherResponse => ({
  status: 'error',
  fetchedAt: null,
  data: null,
  ...(cause ? { cause } : {}),
  simulated: false,
  refreshInMs: 60_000,
});

/** Everything that was ever on the screen, in order: finds a flash of the wrong thing. */
let seen: string[];
function Probe() {
  const { location, answer: state, failed, retry } = useDeviceWeather();
  const text = [
    location,
    state?.data?.current.temperatureC ?? '-',
    state?.status ?? '-',
    ...(failed ? ['failed'] : []),
  ].join(' ');
  if (seen.at(-1) !== text) seen.push(text);
  return (
    <>
      <output>{text}</output>
      <span data-testid="city">{state?.placeName ?? '-'}</span>
      <span data-testid="kept">{String(useHasWeather())}</span>
      <button onClick={retry}>tentar</button>
    </>
  );
}

/** Lets the time pass, then everything that was waiting for an answer finish. */
const settle = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let turn = 0; turn < 10; turn += 1) await vi.advanceTimersByTimeAsync(0);
  });
const retry = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'tentar' }));
  await settle();
};
const status = () => screen.getByRole('status').textContent;
const positions = () => asked.filter((position) => position !== null);

async function open() {
  const view = render(
    <WeatherProvider>
      <Probe />
    </WeatherProvider>,
  );
  await settle();
  return view;
}
const remember = (value: unknown) => localStorage.setItem(LOCATION_KEY, JSON.stringify(value));
const remembered = () => JSON.parse(localStorage.getItem(LOCATION_KEY) ?? 'null') as unknown;

const online = () => void window.dispatchEvent(new Event('online'));
const visible = () => void document.dispatchEvent(new Event('visibilitychange'));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  localStorage.clear();
  getCurrentPosition.mockClear();
  answer = HOME;
  permission = 'granted';
  simulated = false;
  asked = [];
  respond = null;
  seen = [];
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
    expect([method, path]).toEqual(['POST', WEATHER_PATH]); // and so no position in the address
    const { position } = WeatherRequestSchema.parse(JSON.parse(String(body)));
    asked.push(position);
    if (position && respond) return respond(position);
    const real = position || simulated ? weatherOf(position) : failure('not_configured');
    return Promise.resolve(Response.json(real));
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'geolocation');
  Reflect.deleteProperty(navigator, 'permissions');
});

describe('allowed', () => {
  it('reads the position by itself and shows the weather of the place', async () => {
    await open();
    expect(status()).toBe('on 12 ok');
    expect(asked).toEqual([null, HOME_SENT]);
    expect(seen).toEqual(['locating - -', 'on - -', 'on 12 ok']);
    expect(screen.getByTestId('kept')).toHaveTextContent('true');
  });

  it('keeps only the rounded position in the browser', async () => {
    await open();
    expect({ ...localStorage }).toEqual({ [LOCATION_KEY]: JSON.stringify(HOME_SENT) });
    expect({ ...sessionStorage }).toEqual({});
  });

  it('explains the dialog while it is open, and only then', async () => {
    permission = 'prompt';
    answer = 'pending';
    await open();
    expect(status()).toBe('locating - -');
    await settle(ASKING_AFTER_MS);
    expect(status()).toBe('asking - -');
    const [deliver] = getCurrentPosition.mock.calls[0]!;
    deliver({ coords: HOME } as GeolocationPosition);
    await settle();
    expect(status()).toBe('on 12 ok');
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('a slow reading with the permission given is just loading', async () => {
    answer = 'pending';
    await open();
    await settle(ASKING_AFTER_MS * 5);
    expect(status()).toBe('locating - -');
  });

  it('asks the browser once under StrictMode', async () => {
    render(
      <StrictMode>
        <WeatherProvider>
          <Probe />
        </WeatherProvider>
      </StrictMode>,
    );
    await settle();
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(status()).toBe('on 12 ok');
  });

  it.each([
    ['at the interval of the server', () => settle(INTERVAL)],
    ['when the network comes back', async () => online()],
    ['when the page becomes visible', async () => visible()],
  ])('refreshes %s, without a flash', async (_when, trigger) => {
    await open();
    seen = [];
    await trigger();
    await settle();
    expect(positions()).toEqual([HOME_SENT, HOME_SENT]);
    expect(seen.filter((text) => text !== 'on 12 ok')).toEqual([]);
  });

  it('works until the page closes when the storage is blocked', async () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await open();
    blocked.mockRestore();
    expect(status()).toBe('on 12 ok');
  });
});

describe('another place', () => {
  it('drops the weather of the old place before asking for the new one', async () => {
    await open();
    seen = [];
    answer = AWAY;
    let arrive: (response: Response) => void = () => {};
    respond = () => new Promise((resolve) => (arrive = resolve));
    visible();
    await settle();
    expect(status()).toBe('on - -');
    arrive(Response.json(weatherOf(AWAY_SENT)));
    await settle();
    expect(status()).toBe('on 543 ok');
    expect(remembered()).toEqual(AWAY_SENT);
  });

  it('never shows the old place when the new one has no weather', async () => {
    await open();
    answer = AWAY;
    respond = () => Promise.resolve(Response.json(failure('provider_error')));
    await settle(INTERVAL);
    expect(status()).toBe('on - error');
  });

  it('never shows the remembered place when the device opens somewhere else', async () => {
    remember(HOME_SENT);
    answer = AWAY;
    await open();
    expect(positions()).toEqual([AWAY_SENT]);
    expect(seen).toEqual(['locating - -', 'on - -', 'on 543 ok']);
  });

  it('closer than 5 km is the same place: same position, no loading', async () => {
    await open();
    seen = [];
    answer = NEARBY;
    await settle(INTERVAL);
    expect(positions()).toEqual([HOME_SENT, HOME_SENT]);
    expect(seen.filter((text) => text !== 'on 12 ok')).toEqual([]);
  });
});

describe('refused', () => {
  it('sends nothing, and does not ask again by itself, not even on another visit', async () => {
    permission = 'prompt'; // the dialog was closed without an answer
    answer = 'denied';
    const { unmount } = await open();
    expect(status()).toBe('denied - -');
    visible();
    online();
    await settle(NO_POSITION_RETRY_MS * 3);
    unmount();
    await open();
    expect(status()).toBe('denied - -');
    expect(getCurrentPosition).toHaveBeenCalledTimes(1);
    expect(positions()).toEqual([]);
  });

  it('a tap asks again', async () => {
    remember('denied');
    permission = 'prompt';
    answer = 'pending';
    await open();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    await retry();
    expect(status()).toBe('requesting - -');
    await settle(ASKING_AFTER_MS);
    expect(status()).toBe('requesting - -'); // the button stays, waiting
    const [deliver] = getCurrentPosition.mock.calls[0]!;
    deliver({ coords: HOME } as GeolocationPosition);
    await settle();
    expect(status()).toBe('on 12 ok');
    expect(remembered()).toEqual(HOME_SENT);
  });

  it('comes back by itself once allowed in the browser settings', async () => {
    permission = 'denied';
    answer = 'denied';
    await open();
    permission = 'granted';
    answer = HOME;
    await settle(NO_POSITION_RETRY_MS);
    expect(status()).toBe('on 12 ok');
  });

  it('taking the permission back erases the weather and the remembered position', async () => {
    await open();
    permission = 'denied';
    answer = 'denied';
    await settle(INTERVAL);
    expect(status()).toBe('denied - -');
    expect(remembered()).toBe('denied');
  });
});

describe('name of the city', () => {
  const city = () => screen.getByTestId('city').textContent;

  it('a late name does not leave the screen, but does not follow the device to another place', async () => {
    let placeName: string | undefined = 'Lugar';
    respond = (position) =>
      Promise.resolve(
        Response.json({ ...weatherOf(position), ...(placeName ? { placeName } : {}) }),
      );
    await open();
    expect(city()).toBe('Lugar');
    placeName = undefined; // the server has just restarted
    await settle(INTERVAL);
    expect(city()).toBe('Lugar');
    answer = AWAY;
    await settle(INTERVAL);
    expect(status()).toBe('on 543 ok');
    expect(city()).toBe('-');
  });
});

describe('a reading that fails', () => {
  it.each(['no signal', 'timeout'] as const)('%s: uses the last position', async (reading) => {
    remember(HOME_SENT);
    answer = reading;
    await open();
    expect(status()).toBe('on 12 ok');
    expect(positions()).toEqual([HOME_SENT]);
  });

  it.each([null, '1', 1, { latitude: 200, longitude: 0 }])(
    'without a valid last position (%j) says so, and recovers by itself',
    async (memory) => {
      remember(memory);
      answer = 'no signal';
      await open();
      expect(status()).toBe('unavailable - -');
      expect(positions()).toEqual([]);
      answer = HOME;
      await settle(NO_POSITION_RETRY_MS);
      expect(status()).toBe('on 12 ok');
    },
  );

  it('is unavailable, not denied, on a page without HTTPS', async () => {
    vi.stubGlobal('isSecureContext', false);
    await open();
    expect(status()).toBe('unavailable - -');
    expect(getCurrentPosition).not.toHaveBeenCalled();
  });
});

describe('our server', () => {
  const down = () => Promise.reject(new TypeError('Failed to fetch'));

  it.each([
    ['no network', down],
    [
      'a server error',
      () => Promise.resolve(Response.json(apiError('INTERNAL_ERROR'), { status: 500 })),
    ],
    ['an answer outside the contract', () => Promise.resolve(Response.json({ data: {} }))],
  ])('after %s, fails and tries again soon', async (_what, response) => {
    respond = response;
    await open();
    expect(status()).toBe('on - - failed');
    respond = null;
    await settle(RETRY_MS);
    expect(status()).toBe('on 12 ok');
  });

  it('keeps the weather of the place while the server is down', async () => {
    await open();
    respond = down;
    await settle(INTERVAL);
    expect(status()).toBe('on 12 ok failed');
  });

  it('keeps it, as stale, when a restarted server has none', async () => {
    await open();
    respond = () => Promise.resolve(Response.json(failure('timeout')));
    await settle(INTERVAL);
    expect(status()).toBe('on 12 stale');
  });

  it('a tap on "try again" asks at once', async () => {
    respond = down;
    await open();
    respond = null;
    await retry();
    expect(status()).toBe('on 12 ok');
  });
});

describe('simulated server', () => {
  beforeEach(() => {
    simulated = true;
  });

  it('never asks for the location and shows the fake weather', async () => {
    permission = 'prompt';
    await open();
    await settle(INTERVAL);
    expect(status()).toBe('on 99 ok');
    expect(asked).toEqual([null, null]);
    expect(getCurrentPosition).not.toHaveBeenCalled();
    expect(localStorage).toHaveLength(0);
  });

  it('follows the server when it becomes real, without mixing the two', async () => {
    await open();
    simulated = false;
    let arrive: (response: Response) => void = () => {};
    respond = () => new Promise((resolve) => (arrive = resolve));
    await settle(INTERVAL);
    expect(status()).toBe('on - -');
    arrive(Response.json(weatherOf(HOME_SENT)));
    await settle();
    expect(status()).toBe('on 12 ok');
  });
});

it('stops when no screen shows the weather, and drops what arrives afterwards', async () => {
  answer = 'pending';
  const { unmount } = await open();
  const [deliver] = getCurrentPosition.mock.calls[0]!;
  unmount();
  deliver({ coords: HOME } as GeolocationPosition);
  online();
  await settle(INTERVAL * 2);
  expect(positions()).toEqual([]);
  expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  expect(localStorage).toHaveLength(0);
});

it('is inert without the provider', async () => {
  render(<Probe />);
  await settle();
  await retry();
  expect(status()).toBe('locating - -');
  expect(asked).toEqual([]);
});
