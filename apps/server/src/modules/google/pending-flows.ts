import { randomBytes, timingSafeEqual } from 'node:crypto';

/** Time to finish on Google's screen. */
export const FLOW_TTL_MS = 10 * 60_000;
/** Attempts kept at once; a new one pushes the oldest out. */
const MAX_PENDING = 10;

interface PendingFlow {
  browserKey: string;
  codeVerifier: string;
  sessionId: string;
  expiresAt: number;
}

const random = () => randomBytes(32).toString('base64url');

const equal = (a: string, b: string): boolean => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Connections waiting for the return from Google, only in memory. Each `state` works once, for a
 * few minutes, and only in the browser that started (it holds `browserKey` in a cookie).
 */
export class PendingFlows {
  private readonly flows = new Map<string, PendingFlow>();

  constructor(private readonly now: () => number = Date.now) {}

  start(sessionId: string): { state: string; browserKey: string; codeVerifier: string } {
    const now = this.now();
    for (const [state, flow] of this.flows) if (flow.expiresAt <= now) this.flows.delete(state);
    if (this.flows.size >= MAX_PENDING) this.flows.delete(this.flows.keys().next().value!);

    const [state, browserKey, codeVerifier] = [random(), random(), random()];
    this.flows.set(state, { browserKey, codeVerifier, sessionId, expiresAt: now + FLOW_TTL_MS });
    return { state, browserKey, codeVerifier };
  }

  /** The attempt of this `state`, which is used up even when something else does not match. */
  take(state: string, browserKey: string): { sessionId: string; codeVerifier: string } | undefined {
    const flow = this.flows.get(state);
    this.flows.delete(state);
    if (!flow || flow.expiresAt <= this.now() || !equal(flow.browserKey, browserKey)) {
      return undefined;
    }
    return { sessionId: flow.sessionId, codeVerifier: flow.codeVerifier };
  }
}
