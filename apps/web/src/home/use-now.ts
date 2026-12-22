import { useEffect, useState } from 'react';

const MINUTE_MS = 60_000;

/**
 * Current time (epoch ms), refreshed at every minute boundary of the wall clock.
 * One timer at a time: it is re-armed after each tick and cleared on unmount.
 * Also refreshes when the page becomes visible again, because browsers throttle
 * timers in the background and the wall display must never show a stale time.
 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const arm = () => {
      const current = Date.now();
      timer = setTimeout(tick, MINUTE_MS - (current % MINUTE_MS));
    };
    const tick = () => {
      setNow(Date.now());
      arm();
    };
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      clearTimeout(timer);
      setNow(Date.now());
      arm();
    };

    arm();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return now;
}
