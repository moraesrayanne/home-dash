export const BACKOFF_BASE_MS = 1_000;
export const BACKOFF_MAX_MS = 30_000;

/**
 * Wait before reconnect attempt number `attempt` (0 is the first retry).
 * Doubles each time up to a cap, with jitter between 50% and 100% of the step
 * so that several tablets do not hit a restarting server at the same instant.
 */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const step = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempt));
  return Math.round(step * (0.5 + random() * 0.5));
}
