import type { IntegrationCause, IntegrationStatus } from '@hd/shared';

/**
 * Pure rules for integration resilience: backoff with jitter, the circuit breaker and the
 * status shown to the tablet. No I/O and no clock: time and randomness come in as arguments.
 */

/** Thrown by a fetch that lacks a setting. Not a failure: no backoff and no circuit breaker. */
export class NotConfiguredError extends Error {
  constructor(message = 'integration not configured') {
    super(message);
    this.name = 'NotConfiguredError';
  }
}

/**
 * Thrown by a fetch whose account ended the access. Trying sooner or later changes nothing, so
 * it is not counted as a failure of the provider: the last value stays, marked `needs_reauth`.
 */
export class ReauthRequiredError extends Error {
  constructor(message = 'the account has to be connected again') {
    super(message);
    this.name = 'ReauthRequiredError';
  }
}

export interface ResiliencePolicy {
  /** Longest wait between attempts while an integration keeps failing. */
  maxBackoffMs: number;
  /** Extra random wait, as a fraction of the delay (0.2 = up to 20% more). */
  jitter: number;
  /** Consecutive failures that open the circuit. */
  breakerThreshold: number;
  /** Wait between attempts while the circuit is open. */
  breakerCooldownMs: number;
}

export const DEFAULT_POLICY: ResiliencePolicy = {
  maxBackoffMs: 5 * 60_000,
  jitter: 0.2,
  breakerThreshold: 5,
  breakerCooldownMs: 5 * 60_000,
};

/** Default per-attempt timeout and how long a value stays "fresh" (multiples of the interval). */
export const DEFAULT_TIMEOUT_MS = 15_000;
export const DEFAULT_STALE_AFTER_INTERVALS = 3;

/** Closed: calls go through. Open: too many failures in a row, the provider is left alone. */
export type CircuitState = 'closed' | 'open';

export function circuitState(failures: number, policy: ResiliencePolicy): CircuitState {
  return failures >= policy.breakerThreshold ? 'open' : 'closed';
}

/**
 * Wait before the next attempt. Without failures it is the normal interval. Each consecutive
 * failure doubles it (never below the interval, never above the cap), plus jitter, so a
 * provider that is down is not hammered. With the circuit open it is the cooldown.
 * `random` is a number in [0, 1).
 */
export function nextDelayMs(
  intervalMs: number,
  failures: number,
  policy: ResiliencePolicy,
  random: number,
): number {
  if (failures <= 0) return intervalMs;
  const cap = Math.max(policy.maxBackoffMs, intervalMs);
  const base =
    circuitState(failures, policy) === 'open'
      ? Math.max(policy.breakerCooldownMs, intervalMs)
      : Math.min(cap, intervalMs * 2 ** (failures - 1));
  return Math.round(base * (1 + policy.jitter * random));
}

export interface StatusInput {
  hasData: boolean;
  /** The last attempt failed (and no attempt succeeded after it). */
  lastAttemptFailed: boolean;
  failureCause?: IntegrationCause;
  /** Age of the cached value in ms; ignored without data. */
  ageMs: number;
  staleAfterMs: number;
}

/** `stale` instead of `error` whenever there is a value to show. */
export function deriveStatus(input: StatusInput): {
  status: IntegrationStatus;
  cause?: IntegrationCause;
} {
  const { hasData, lastAttemptFailed, failureCause, ageMs, staleAfterMs } = input;
  if (!hasData) return { status: 'error', cause: failureCause ?? 'provider_error' };
  if (lastAttemptFailed) return { status: 'stale', cause: failureCause ?? 'provider_error' };
  if (ageMs > staleAfterMs) return { status: 'stale', cause: 'expired' };
  return { status: 'ok' };
}
