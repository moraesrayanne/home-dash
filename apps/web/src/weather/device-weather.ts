import { WEATHER_PATH, WeatherResponseSchema } from '@hd/shared';
import type { Position, WeatherRequest, WeatherResponse } from '@hd/shared';
import { apiRequest } from '../api/index.js';
import {
  isPermissionGranted,
  isSamePlace,
  readPosition,
  recallLocation,
  rememberLocation,
} from '../location/index.js';

/**
 * `locating`: finding out where the device is. `asking`: the same, but taking long enough for the
 * permission dialog to be open. `requesting`: the user tapped to try again. `denied`: the
 * permission was refused. `unavailable`: there is no position, not even an old one. `on`: there is.
 */
export type LocationStatus = 'locating' | 'asking' | 'requesting' | 'denied' | 'unavailable' | 'on';

export type DeviceWeather = {
  location: LocationStatus;
  /** Last answer of the server for the place where the device is; null until there is one. */
  answer: WeatherResponse | null;
  /** The last request got no answer from our server. */
  failed: boolean;
};

export const INITIAL_WEATHER: DeviceWeather = { location: 'locating', answer: null, failed: false };

/** The browser does not tell that the dialog is open: a granted reading rarely takes this long. */
export const ASKING_AFTER_MS = 1_000;
/** Next try after our server did not answer; also the shortest wait between two requests. */
export const RETRY_MS = 30_000;
/** Next look at the permission and at the position while there is none. */
export const NO_POSITION_RETRY_MS = 5 * 60_000;

const requestWeather = (position: Position | null, signal: AbortSignal) =>
  apiRequest(WEATHER_PATH, WeatherResponseSchema, {
    method: 'POST',
    body: { position } satisfies WeatherRequest,
    signal,
  });

export type DeviceWeatherStore = ReturnType<typeof createDeviceWeather>;

/**
 * Weather of the place where this device is. While started, it reads the position and asks the
 * server at the interval the server gives, and when the network or the page comes back. The
 * browser asks for the permission once; after a refusal only a tap (`retry`) asks again.
 */
export function createDeviceWeather() {
  let state = INITIAL_WEATHER;
  /** Undefined until the server tells. A simulated one needs no position, so none is read. */
  let simulated: boolean | undefined;
  let place: Position | null = null;
  let refused = false;
  let running = false;
  let current: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const set = (patch: Partial<DeviceWeather>) => {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  };

  const cancel = () => {
    clearTimeout(timer);
    current?.abort();
    current = null;
  };

  /** Where the device is, or null when there is no way to know; the status says why. */
  const locate = async (signal: AbortSignal, asked: boolean): Promise<Position | null> => {
    const granted = await isPermissionGranted();
    if (signal.aborted) return null;
    const deny = () => {
      refused = true;
      place = null;
      rememberLocation('denied');
      set({ location: 'denied', answer: null });
      return null;
    };
    if (refused && !granted && !asked) return deny();
    if (state.location === 'denied') set({ location: 'locating' });

    const slow = setTimeout(() => {
      if (!granted && !signal.aborted && state.location === 'locating') set({ location: 'asking' });
    }, ASKING_AFTER_MS);
    const reading = await readPosition().finally(() => clearTimeout(slow));
    if (signal.aborted) return null;

    if (reading === 'denied') return deny();
    refused = false;
    if (reading !== 'unavailable' && !(place && isSamePlace(place, reading))) {
      // The weather on the screen is of the place it left.
      place = reading;
      rememberLocation(reading);
      set({ answer: null });
    }
    set({ location: place ? 'on' : 'unavailable' });
    return place;
  };

  /** One round; returns how long to wait for the next one. */
  const run = async (signal: AbortSignal, asked: boolean): Promise<number> => {
    let answer: WeatherResponse | null = null;
    if (simulated !== false) {
      answer = await requestWeather(null, signal);
      simulated = answer.simulated;
    }
    if (!simulated) {
      const position = await locate(signal, asked);
      if (!position) return NO_POSITION_RETRY_MS;
      answer = await requestWeather(position, signal);
      simulated = answer.simulated;
    }
    if (signal.aborted || !answer) return RETRY_MS;
    const last = state.answer;
    // A server that has just restarted has no last value to give, but this screen does.
    if (!answer.data && last?.data && last.simulated === answer.simulated) {
      answer = { ...answer, status: 'stale', data: last.data, fetchedAt: last.fetchedAt };
    }
    // Same place: a name that is late, after a restart of the server, does not leave the screen.
    if (!answer.placeName && last?.placeName && last.simulated === answer.simulated) {
      answer = { ...answer, placeName: last.placeName };
    }
    set({ location: 'on', answer, failed: false });
    return Math.max(answer.refreshInMs, RETRY_MS);
  };

  const check = (asked = false) => {
    if (!running || current !== null) return;
    clearTimeout(timer);
    const abort = new AbortController();
    current = abort;
    void run(abort.signal, asked)
      .catch(() => {
        // Nothing to log: the connection notice tells about the server, and a 401 leads to the login.
        if (!abort.signal.aborted) set({ failed: true });
        return RETRY_MS;
      })
      .then((delay) => {
        if (current !== abort) return;
        current = null;
        timer = setTimeout(() => check(), delay);
      });
  };

  const onOnline = () => check();
  const onVisibility = () => {
    if (document.visibilityState === 'visible') check();
  };

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (running) return;
      running = true;
      if (!place) {
        const memory = recallLocation();
        if (memory === 'denied') refused = true;
        else place = memory;
      }
      window.addEventListener('online', onOnline);
      document.addEventListener('visibilitychange', onVisibility);
      check();
    },
    stop() {
      running = false;
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
      cancel();
      // Whoever comes back starts over, without a button that waits for nobody.
      if (state.location === 'asking' || state.location === 'requesting') {
        set({ location: 'locating' });
      }
    },
    /** From a tap of the user: may open the permission dialog. */
    retry() {
      cancel();
      const noPosition = state.location === 'denied' || state.location === 'unavailable';
      set({ failed: false, ...(noPosition ? { location: 'requesting' } : { answer: null }) });
      check(noPosition);
    },
  };
}
