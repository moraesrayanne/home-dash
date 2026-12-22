import { useEffect } from 'react';
import { useWsClient } from '../ws/index.js';

/**
 * An outage at least this long ends with a page reload: by then the page may be out of date
 * (a new version was deployed) or stuck. Shorter ones just reconnect, keeping the screen.
 */
export const RELOAD_AFTER_MS = 10 * 60_000;

// Set by a reload done while the WebSocket was still failing, and cleared when it connects.
// It survives the reload, so a server that answers HTTP but not `/ws` gets one reload, not a loop.
const FORCED_RELOAD_KEY = 'hd.forced-reload';

/** True for the first caller only. Without storage there is no way to tell, so never. */
function claimForcedReload(): boolean {
  try {
    if (sessionStorage.getItem(FORCED_RELOAD_KEY) !== null) return false;
    sessionStorage.setItem(FORCED_RELOAD_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

function releaseForcedReload(): void {
  try {
    sessionStorage.removeItem(FORCED_RELOAD_KEY);
  } catch {
    // Without storage nothing was claimed.
  }
}

const reloadPage = () => window.location.reload();

/**
 * Follows the connection from outside of rendering:
 * - every failure asks over HTTP whether the session holds (`verify`), because the browser does
 *   not say why a socket failed; a 401 leads to the login;
 * - after a long outage, reloads the page once the server answers. Never before: with the server
 *   down, a reload would trade the last data for an error page.
 */
export function useOutageRecovery(verify: () => Promise<boolean>, reload = reloadPage): void {
  const client = useWsClient();
  useEffect(() => {
    let active = true;
    let previous = client.getState().status;
    // Monotonic clock: a correction of the tablet's time is not an outage.
    let downSince: number | undefined;
    const isLong = () =>
      downSince !== undefined && performance.now() - downSince >= RELOAD_AFTER_MS;

    const onChange = () => {
      const { status } = client.getState();
      const before = previous;
      previous = status;
      if (status === 'connecting') return;

      if (status === 'online') {
        if (before === 'online') return; // just a message
        releaseForcedReload();
        const long = isLong();
        downSince = undefined;
        if (long) {
          void verify().then((answered) => {
            if (answered && active) reload();
          });
        }
        return;
      }

      downSince ??= performance.now();
      if (status === 'offline' && before !== 'offline') return; // time went by, nothing failed
      const long = isLong();
      void verify().then((answered) => {
        if (!answered || !long || !active || previous === 'online') return;
        if (claimForcedReload()) reload();
      });
    };

    const unsubscribe = client.subscribe(onChange);
    return () => {
      active = false;
      unsubscribe();
    };
  }, [client, verify, reload]);
}
