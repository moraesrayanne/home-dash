import { useCallback, useEffect, useState } from 'react';

/** "45 s", "2 min", "1 min 30 s". */
export function formatWait(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest > 0 ? ` ${rest} s` : ''}`;
}

/**
 * Seconds left of a wait, and the function that starts it. Measured with the monotonic clock,
 * so a tablet whose date is wrong or gets corrected in the middle still counts right.
 */
export function useCountdown(): [secondsLeft: number, start: (seconds: number) => void] {
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (endsAt === null) return;
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
      setLeft(next);
      if (next === 0) setEndsAt(null);
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const start = useCallback((seconds: number) => {
    setLeft(seconds);
    setEndsAt(performance.now() + seconds * 1000);
  }, []);
  return [left, start];
}
