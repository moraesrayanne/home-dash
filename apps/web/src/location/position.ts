import { roundPosition, type Position } from '@hd/shared';

const POSITION_TIMEOUT_MS = 30_000;
/** A position the system already has serves if it is this recent, instead of a new reading. */
const POSITION_MAX_AGE_MS = 5 * 60_000;

/** `unavailable`: there is no position (no signal, timeout, page without HTTPS). */
export type Reading = Position | 'denied' | 'unavailable';

/** Position of this device, already rounded. May open the permission dialog of the browser. */
export function readPosition(): Promise<Reading> {
  // Without HTTPS the browser reports "denied", which would send the user to the wrong setting.
  if (window.isSecureContext === false || !('geolocation' in navigator)) {
    return Promise.resolve('unavailable');
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(roundPosition(coords)),
      (error) => resolve(error.code === 1 ? 'denied' : 'unavailable'), // 1: PERMISSION_DENIED
      { timeout: POSITION_TIMEOUT_MS, maximumAge: POSITION_MAX_AGE_MS },
    );
  });
}

/** Whether the browser says the permission was given; false too when it cannot tell. */
export async function isPermissionGranted(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: 'geolocation' })).state === 'granted';
  } catch {
    return false;
  }
}
