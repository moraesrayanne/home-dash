import { SettingsSchema, type SettingsPatch } from '@hd/shared';
import { apiRequest } from '../api/index.js';
import { hasMoved, roundCoordinates, type Coordinates } from './distance.js';

/**
 * `off`: this device does not send its position (the default). `requesting`: just turned on,
 * waiting for the permission and the first position. `denied`: the permission was refused.
 * `unavailable`: allowed, but there is no position (no signal, timeout, page without HTTPS).
 * `on`: the last check got a position.
 *
 * It is about the device only. A failure to reach the server does not change it: the header
 * already tells about the connection.
 */
export type LocationStatus = 'off' | 'requesting' | 'denied' | 'unavailable' | 'on';

export const CHECK_INTERVAL_MS = 60 * 60_000;
const POSITION_TIMEOUT_MS = 30_000;
/** A position the system already has serves if it is this recent, instead of a new reading. */
const POSITION_MAX_AGE_MS = 5 * 60_000;

/** Only the choice is kept in the browser, never a position. */
export const ENABLED_KEY = 'hd.device-location';

function readChoice(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeChoice(enabled: boolean): void {
  try {
    if (enabled) localStorage.setItem(ENABLED_KEY, '1');
    else localStorage.removeItem(ENABLED_KEY);
  } catch {
    // Without storage the choice lasts until the page closes.
  }
}

type Reading = Coordinates | 'denied' | 'unavailable';

function readPosition(): Promise<Reading> {
  // Without HTTPS the browser reports "denied", which would send the user to the wrong setting.
  if (window.isSecureContext === false || !('geolocation' in navigator)) {
    return Promise.resolve('unavailable');
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(roundCoordinates(coords)),
      (error) => resolve(error.code === 1 ? 'denied' : 'unavailable'), // 1: PERMISSION_DENIED
      { timeout: POSITION_TIMEOUT_MS, maximumAge: POSITION_MAX_AGE_MS },
    );
  });
}

/** Whether reading the position now would open the permission dialog, as far as we can tell. */
async function wouldPrompt(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'prompt';
  } catch {
    return false; // the browser cannot tell
  }
}

async function saveIfMoved(position: Coordinates, signal: AbortSignal): Promise<void> {
  const { weather } = await apiRequest('/api/settings', SettingsSchema, { signal });
  if (!hasMoved(weather, position)) return;
  // The saved name belongs to the old position, so both change in the same request.
  const body: SettingsPatch = { weather: { city: null, ...position } };
  await apiRequest('/api/settings', SettingsSchema, { method: 'PUT', body, signal });
}

export type LocationReporter = ReturnType<typeof createLocationReporter>;

/**
 * Keeps the weather location of the server at the position of this device, if it was turned on
 * here. Checks on start, when the network or the page comes back, and every hour. Whatever fails
 * leaves the saved position alone until the next check.
 */
export function createLocationReporter() {
  let status: LocationStatus = readChoice() ? 'on' : 'off';
  let running = false;
  let current: AbortController | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();

  const setStatus = (next: LocationStatus) => {
    if (next === status) return;
    status = next;
    listeners.forEach((listener) => listener());
  };

  const cancel = () => {
    current?.abort();
    current = null;
  };

  const run = async (signal: AbortSignal, asked: boolean) => {
    // Closing the dialog without an answer counts as a refusal but lets the page ask again:
    // only the user's own tap may do that.
    if (!asked && status === 'denied' && (await wouldPrompt())) return;
    if (signal.aborted) return;
    const reading = await readPosition();
    if (signal.aborted) return;
    if (typeof reading === 'string') {
      setStatus(reading);
      return;
    }
    setStatus('on');
    await saveIfMoved(reading, signal);
  };

  const check = (asked = false) => {
    if (!running || status === 'off' || current !== null) return;
    const abort = new AbortController();
    current = abort;
    void run(abort.signal, asked)
      // Nothing to say or log: the next check tries again, and a 401 already led to the login.
      .catch(() => undefined)
      .finally(() => {
        if (current === abort) current = null;
      });
  };

  const onOnline = () => check();
  const onVisibility = () => {
    if (document.visibilityState === 'visible') check();
  };
  /** Turned on or off in another tab of this same device (`key` is null when all is cleared). */
  const onStorage = ({ key }: StorageEvent) => {
    if (key !== ENABLED_KEY && key !== null) return;
    const enabled = readChoice();
    if (enabled === (status !== 'off')) return;
    cancel();
    setStatus(enabled ? 'on' : 'off');
    check();
  };

  return {
    getStatus: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (running) return;
      running = true;
      window.addEventListener('online', onOnline);
      window.addEventListener('storage', onStorage);
      document.addEventListener('visibilitychange', onVisibility);
      timer = setInterval(() => check(), CHECK_INTERVAL_MS);
      check();
    },
    stop() {
      running = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(timer);
      cancel();
    },
    /** From a tap of the user: may open the permission dialog. Also the "try again" of a failure. */
    turnOn() {
      writeChoice(true);
      cancel();
      setStatus('requesting');
      check(true);
    },
    /** Stops sending. The position already saved on the server stays. */
    turnOff() {
      writeChoice(false);
      cancel();
      setStatus('off');
    },
  };
}
