/**
 * Brute-force protection for the login, in memory (a restart clears it, which only helps the
 * owner). Every attempt counts when it STARTS and is refunded on success, so a burst of
 * parallel guesses cannot all slip in before the first failure is recorded.
 *
 * - Per client IP: after FREE_ATTEMPTS wrong guesses the IP is locked, for longer each time
 *   (30 s, 1 min, 2 min... up to 15 min).
 * - Global: at most GLOBAL_MAX failures per window across all IPs, against attackers that
 *   rotate addresses. Trade-off: while it holds, nobody can log in, including the owner;
 *   the tablet is not affected because it keeps its long session.
 */

export const FREE_ATTEMPTS = 5;
export const BASE_LOCK_MS = 30_000;
export const MAX_LOCK_MS = 15 * 60_000;
export const GLOBAL_MAX = 30;
export const GLOBAL_WINDOW_MS = 10 * 60_000;
/** An IP that stays quiet this long is forgiven. */
const FORGET_MS = 60 * 60_000;
const MAX_TRACKED_IPS = 2000;

interface IpState {
  failures: number;
  lockedUntil: number;
  lastAttempt: number;
}

export type LoginGate =
  { allowed: true; attempt: LoginAttempt } | { allowed: false; retryAfterMs: number };

export interface LoginAttempt {
  /** The password was right: the attempt no longer counts against the IP or the window. */
  succeed(): void;
}

export class LoginLimiter {
  private readonly ips = new Map<string, IpState>();
  /** Timestamps of attempts in the global window. */
  private global: { at: number }[] = [];

  constructor(private readonly now: () => number = Date.now) {}

  begin(ip: string): LoginGate {
    const now = this.now();
    this.prune(now);

    const state = this.ips.get(ip);
    if (state && state.lockedUntil > now) {
      return { allowed: false, retryAfterMs: state.lockedUntil - now };
    }
    if (this.global.length >= GLOBAL_MAX) {
      const first = this.global[0];
      return { allowed: false, retryAfterMs: Math.max(1, first!.at + GLOBAL_WINDOW_MS - now) };
    }

    const entry = state ?? { failures: 0, lockedUntil: 0, lastAttempt: now };
    if (now - entry.lastAttempt > FORGET_MS) entry.failures = 0;
    entry.failures += 1;
    entry.lastAttempt = now;
    if (entry.failures >= FREE_ATTEMPTS) {
      // The attempt that reaches the limit is still answered; the next one finds the lock.
      const doublings = entry.failures - FREE_ATTEMPTS;
      entry.lockedUntil = now + Math.min(BASE_LOCK_MS * 2 ** doublings, MAX_LOCK_MS);
    }
    this.ips.set(ip, entry);
    const mark = { at: now };
    this.global.push(mark);

    return {
      allowed: true,
      attempt: {
        succeed: () => {
          // The owner got in: forgive the typos that came before.
          entry.failures = 0;
          entry.lockedUntil = 0;
          this.global = this.global.filter((m) => m !== mark);
        },
      },
    };
  }

  private prune(now: number): void {
    this.global = this.global.filter((m) => now - m.at < GLOBAL_WINDOW_MS);
    if (this.ips.size < MAX_TRACKED_IPS) return;
    for (const [ip, s] of this.ips) {
      if (s.lockedUntil <= now && now - s.lastAttempt > FORGET_MS) this.ips.delete(ip);
    }
  }
}
