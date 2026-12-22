import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY, circuitState, deriveStatus, nextDelayMs } from './resilience.js';

const policy = { ...DEFAULT_POLICY, jitter: 0.2, breakerThreshold: 5 };

describe('nextDelayMs', () => {
  it('keeps the normal interval while nothing fails', () => {
    expect(nextDelayMs(60_000, 0, policy, 0.9)).toBe(60_000);
  });

  it('doubles with each consecutive failure, starting at the interval', () => {
    expect(nextDelayMs(10_000, 1, policy, 0)).toBe(10_000);
    expect(nextDelayMs(10_000, 2, policy, 0)).toBe(20_000);
    expect(nextDelayMs(10_000, 3, policy, 0)).toBe(40_000);
  });

  it('adds jitter on top, never below the plain backoff', () => {
    expect(nextDelayMs(10_000, 2, policy, 0.5)).toBe(22_000);
    expect(nextDelayMs(10_000, 2, policy, 0.999)).toBeLessThanOrEqual(24_000);
  });

  it('stops growing at the cap', () => {
    const p = { ...policy, maxBackoffMs: 60_000, breakerThreshold: 99 };
    expect(nextDelayMs(10_000, 10, p, 0)).toBe(60_000);
  });

  it('never waits less than the interval, even when the cap is smaller', () => {
    const p = { ...policy, maxBackoffMs: 1_000, breakerThreshold: 99 };
    expect(nextDelayMs(300_000, 4, p, 0)).toBe(300_000);
  });

  it('uses the cooldown once the circuit is open', () => {
    const p = { ...policy, breakerCooldownMs: 120_000, maxBackoffMs: 30_000 };
    expect(nextDelayMs(3_000, 5, p, 0)).toBe(120_000);
  });
});

describe('circuitState', () => {
  it('opens at the threshold and closes with no failures', () => {
    expect(circuitState(4, policy)).toBe('closed');
    expect(circuitState(5, policy)).toBe('open');
    expect(circuitState(0, policy)).toBe('closed');
  });
});

describe('deriveStatus', () => {
  const base = { hasData: true, lastAttemptFailed: false, ageMs: 1_000, staleAfterMs: 10_000 };

  it('is ok for a recent value', () => {
    expect(deriveStatus(base)).toEqual({ status: 'ok' });
  });

  it('is stale, not error, when a fetch failed but there is a value', () => {
    expect(deriveStatus({ ...base, lastAttemptFailed: true, failureCause: 'timeout' })).toEqual({
      status: 'stale',
      cause: 'timeout',
    });
  });

  it('is stale when the value is older than the limit', () => {
    expect(deriveStatus({ ...base, ageMs: 10_001 })).toEqual({ status: 'stale', cause: 'expired' });
    expect(deriveStatus({ ...base, ageMs: 10_000 })).toEqual({ status: 'ok' });
  });

  it('is error only without any value', () => {
    expect(deriveStatus({ ...base, hasData: false, lastAttemptFailed: true })).toEqual({
      status: 'error',
      cause: 'provider_error',
    });
  });
});
