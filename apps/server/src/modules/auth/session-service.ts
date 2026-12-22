import { createHash, randomBytes } from 'node:crypto';
import type { SessionStore, StoredSession } from './ports.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** A login can never outlive this, however often it is used: a stolen cookie is not forever. */
export const MAX_SESSION_DAYS = 180;

/** `last_seen` is written at most this often, so reading a page does not write to the database. */
export const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export interface SessionServiceOptions {
  /** Days a login lasts without use. Each use renews it. */
  idleDays: number;
  /** Clock in milliseconds; replaced in tests. */
  now?: () => number;
}

export interface ActiveSession {
  /** Hash of the token: names the login inside the server, never sent to a client. */
  id: string;
  deviceLabel: string;
  createdAt: number;
  lastSeen: number;
  /** When the login ends if the device is not used again. */
  expiresAt: number;
  /** True when this call renewed it, so the cookie must be sent again. */
  renewed: boolean;
}

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

/**
 * Sliding sessions. Every time here comes from the server clock: the tablet's clock never
 * matters (the cookie carries a relative Max-Age, not a date).
 */
export class SessionService {
  private readonly idleMs: number;
  private readonly now: () => number;

  constructor(
    private readonly store: SessionStore,
    options: SessionServiceOptions,
  ) {
    this.idleMs = options.idleDays * DAY_MS;
    this.now = options.now ?? Date.now;
  }

  /** Seconds the cookie lives after each renewal. */
  get cookieMaxAgeSeconds(): number {
    return Math.floor(this.idleMs / 1000);
  }

  /** Opens a login and returns its token. The token is shown once: only its hash is stored. */
  create(deviceLabel: string): { token: string; session: ActiveSession } {
    const now = this.now();
    this.store.deleteExpired(now - MAX_SESSION_DAYS * DAY_MS, now - this.idleMs);
    const token = randomBytes(32).toString('base64url');
    this.store.create({ id: hashToken(token), deviceLabel, createdAt: now, lastSeen: now });
    return {
      token,
      session: this.describe(
        { id: hashToken(token), deviceLabel, createdAt: now, lastSeen: now },
        true,
      ),
    };
  }

  /** The live session for a token, renewing it on use. Undefined when unknown or expired. */
  validate(token: string | undefined): ActiveSession | undefined {
    if (token === undefined || token.length === 0 || token.length > 128) return undefined;
    const id = hashToken(token);
    const stored = this.store.find(id);
    if (!stored) return undefined;

    const now = this.now();
    if (this.isExpired(stored, now)) {
      this.store.delete(id);
      return undefined;
    }

    const renewed = now - stored.lastSeen >= TOUCH_INTERVAL_MS;
    if (renewed) this.store.touch(id, now);
    return this.describe({ ...stored, lastSeen: renewed ? now : stored.lastSeen }, renewed);
  }

  /** Whether a login seen before still holds, without renewing it. */
  isActive(id: string): boolean {
    const stored = this.store.find(id);
    return stored !== undefined && !this.isExpired(stored, this.now());
  }

  /** Ends one login. Safe to call with an unknown token. */
  revoke(token: string | undefined): void {
    if (token !== undefined && token.length > 0 && token.length <= 128) {
      this.store.delete(hashToken(token));
    }
  }

  /** Ends every login (the answer to a stolen cookie). Returns how many were closed. */
  revokeAll(): number {
    return this.store.deleteAll();
  }

  /** A negative age (the server clock went back) counts as fresh, never as expired. */
  private isExpired(s: StoredSession, now: number): boolean {
    return now - s.lastSeen > this.idleMs || now - s.createdAt > MAX_SESSION_DAYS * DAY_MS;
  }

  private describe(s: StoredSession, renewed: boolean): ActiveSession {
    return {
      id: s.id,
      deviceLabel: s.deviceLabel,
      createdAt: s.createdAt,
      lastSeen: s.lastSeen,
      expiresAt: Math.min(s.lastSeen + this.idleMs, s.createdAt + MAX_SESSION_DAYS * DAY_MS),
      renewed,
    };
  }
}
