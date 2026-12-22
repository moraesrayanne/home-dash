import type {
  ClientKind,
  IntegrationCause,
  IntegrationState,
  ServerMessageType,
  View,
} from '@hd/shared';
import {
  DEFAULT_POLICY,
  DEFAULT_STALE_AFTER_INTERVALS,
  DEFAULT_TIMEOUT_MS,
  NotConfiguredError,
  ReauthRequiredError,
  circuitState,
  deriveStatus,
  nextDelayMs,
  type ResiliencePolicy,
} from '../../core/index.js';
import type { CacheStore } from '../cache/index.js';

/** Messages that carry the state of one integration. */
export type IntegrationMessageType = Extract<
  ServerMessageType,
  'calendar.updated' | 'tasks.updated' | 'device.updated' | 'player.updated'
>;

export interface IntegrationSpec<T = unknown> {
  /** Cache key and key inside the `snapshot` (for example `tasks`). */
  key: string;
  /** Message that publishes each new state. */
  message: IntegrationMessageType;
  /** Fetches fresh data. `signal` aborts on timeout and on shutdown; ignoring it is allowed. */
  fetch(signal: AbortSignal): Promise<T>;
  /**
   * Turns what `fetch` brought into the value to keep and publish. Runs in the same step that
   * publishes it, and only for a run that still counts (not after a timeout or a `restart`).
   */
  accept?(fetched: T): unknown;
  /** The value was erased: the account changed or there is none. Whatever derives from it goes too. */
  onForget?(): void;
  /** Time between the end of one run and the start of the next. A function follows the settings. */
  intervalMs: number | (() => number);
  /** When set, polls only while a tablet shows one of these screens (`view.changed`). */
  views?: readonly View[];
  /** Opening one of these screens refreshes the value, without limiting the polling. Default: `views`. */
  refreshOn?: readonly View[];
  /** Per-attempt timeout. */
  timeoutMs?: number;
  /** A value older than this is `stale` even without failures. Default: 3 intervals. */
  staleAfterMs?: number;
}

/** The slice of the WebSocket hub the runner needs. */
export interface RunnerHub {
  broadcast(type: IntegrationMessageType, payload: IntegrationState): number;
  clients(kind: ClientKind): ReadonlyArray<{ view: View | null }>;
}

/** Only keys, durations and outcomes: never the data an integration returned. */
export interface RunnerLogger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

/** Timers behind an interface so tests can drive time by hand. */
export interface Timers {
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export const realTimers: Timers = {
  setTimer(fn, ms) {
    const handle = setTimeout(fn, ms);
    handle.unref();
    return handle;
  },
  clearTimer(handle) {
    clearTimeout(handle as NodeJS.Timeout);
  },
};

export interface IntegrationRunnerOptions {
  integrations: readonly IntegrationSpec[];
  cache: CacheStore;
  hub: RunnerHub;
  logger?: RunnerLogger;
  now?: () => number;
  timers?: Timers;
  /** Returns a number in [0, 1); used for the backoff jitter. */
  random?: () => number;
  policy?: Partial<ResiliencePolicy>;
  /** Opening a screen refreshes its integrations unless they ran in the last N ms. */
  minRefreshGapMs?: number;
}

class TimeoutError extends Error {
  constructor() {
    super('integration timed out');
    this.name = 'TimeoutError';
  }
}

class StoppedError extends Error {
  constructor() {
    super('runner stopped');
    this.name = 'StoppedError';
  }
}

interface Runtime {
  spec: IntegrationSpec;
  data: unknown;
  fetchedAt: number | null;
  failures: number;
  lastFailed: boolean;
  cause: IntegrationCause | undefined;
  timer: unknown;
  inflight: Promise<void> | undefined;
  abort: AbortController | undefined;
  nextRunAt: number;
  lastAttemptAt: number;
}

/**
 * Runs each integration on its own interval, keeps the last good value in the cache and
 * publishes every new state through the hub. One integration failing never touches the
 * others, an integration never overlaps with itself, and a failure keeps the last value
 * (`stale`, not `error`). Time is injected, so tests need no real waiting.
 */
export class IntegrationRunner {
  private readonly runtimes = new Map<string, Runtime>();
  private readonly cache: CacheStore;
  private readonly hub: RunnerHub;
  private readonly logger: RunnerLogger | undefined;
  private readonly now: () => number;
  private readonly timers: Timers;
  private readonly random: () => number;
  private readonly policy: ResiliencePolicy;
  private readonly minRefreshGapMs: number;
  private running = false;

  constructor(options: IntegrationRunnerOptions) {
    this.cache = options.cache;
    this.hub = options.hub;
    this.logger = options.logger;
    this.now = options.now ?? Date.now;
    this.timers = options.timers ?? realTimers;
    this.random = options.random ?? Math.random;
    this.policy = { ...DEFAULT_POLICY, ...options.policy };
    this.minRefreshGapMs = options.minRefreshGapMs ?? 10_000;

    for (const spec of options.integrations) {
      if (this.runtimes.has(spec.key)) throw new Error(`duplicate integration key: ${spec.key}`);
      // A restart serves the cached value right away; the first run refreshes it.
      let cached;
      try {
        cached = this.cache.get(spec.key);
      } catch (err) {
        this.logger?.warn({ key: spec.key, errorName: errorName(err) }, 'cache read failed');
      }
      this.runtimes.set(spec.key, {
        spec,
        data: cached?.value ?? null,
        fetchedAt: cached?.fetchedAt ?? null,
        failures: 0,
        lastFailed: false,
        cause: undefined,
        timer: undefined,
        inflight: undefined,
        abort: undefined,
        nextRunAt: 0,
        lastAttemptAt: Number.NEGATIVE_INFINITY,
      });
    }
  }

  /** State of every integration that has a value or has failed. Sent as the `snapshot`. */
  snapshot(): Record<string, IntegrationState> {
    const out: Record<string, IntegrationState> = {};
    for (const rt of this.runtimes.values()) {
      const state = this.stateOf(rt);
      if (state) out[rt.spec.key] = state;
    }
    return out;
  }

  /** State of one integration; undefined before it has a value or a failure. */
  get(key: string): IntegrationState | undefined {
    const rt = this.runtimes.get(key);
    return rt ? this.stateOf(rt) : undefined;
  }

  /** Schedules the first run of every integration right away. Safe to call twice. */
  start(): void {
    if (this.running) return;
    this.running = true;
    for (const rt of this.runtimes.values()) this.schedule(rt, 0);
  }

  /**
   * Stops the timers, aborts the runs in progress and waits for them to end.
   * Whatever an aborted run returns is discarded: nothing is cached or published after this.
   */
  async stop(): Promise<void> {
    this.running = false;
    const pending: Promise<void>[] = [];
    for (const rt of this.runtimes.values()) {
      if (rt.timer !== undefined) this.timers.clearTimer(rt.timer);
      rt.timer = undefined;
      rt.abort?.abort(new StoppedError());
      if (rt.inflight) pending.push(rt.inflight);
    }
    await Promise.allSettled(pending);
  }

  /** Runs one integration now (for example after a write). Joins a run already in progress. */
  runNow(key: string): Promise<void> {
    const rt = this.runtimes.get(key);
    if (!rt) return Promise.reject(new Error(`unknown integration: ${key}`));
    return this.run(rt);
  }

  /**
   * Forgets the value, here and in the cache, and fetches again: the account behind it changed,
   * so nothing of the previous one may stay. A run in progress is aborted and its result ignored.
   */
  restart(key: string): Promise<void> {
    const rt = this.runtimes.get(key);
    if (!rt) return Promise.reject(new Error(`unknown integration: ${key}`));
    rt.abort?.abort(new StoppedError());
    rt.abort = undefined;
    rt.inflight = undefined;
    rt.lastFailed = false;
    this.forget(rt);
    return this.running ? this.run(rt) : Promise.resolve();
  }

  /**
   * Replaces the value without fetching, here and in the cache, and publishes it: something was
   * written to the provider. Its age and status stay. Does nothing before the first value.
   */
  update(key: string, data: unknown): void {
    const rt = this.runtimes.get(key);
    if (!rt) throw new Error(`unknown integration: ${key}`);
    if (!this.running || rt.fetchedAt === null) return;
    this.store(rt, data, rt.fetchedAt);
    this.publish(rt);
  }

  /** Hub hook: a tablet opened `view`; refresh what that screen shows, unless it just ran. */
  onViewChanged(view: View): void {
    if (!this.running) return;
    for (const rt of this.runtimes.values()) {
      if (!(rt.spec.refreshOn ?? rt.spec.views)?.includes(view)) continue;
      // Never skip the backoff: a failing integration waits for its own schedule.
      if (rt.inflight || rt.failures > 0) continue;
      if (this.now() - rt.lastAttemptAt < this.minRefreshGapMs) continue;
      void this.run(rt);
    }
  }

  private visible(spec: IntegrationSpec): boolean {
    if (!spec.views) return true;
    return this.hub
      .clients('tablet')
      .some((client) => client.view !== null && spec.views!.includes(client.view));
  }

  private schedule(rt: Runtime, delayMs: number): void {
    if (!this.running) return;
    if (rt.timer !== undefined) this.timers.clearTimer(rt.timer);
    rt.nextRunAt = this.now() + delayMs;
    rt.timer = this.timers.setTimer(() => {
      rt.timer = undefined;
      if (!this.running) return;
      // Nobody is looking at this screen: do not call the API, check again later.
      if (!this.visible(rt.spec)) {
        this.schedule(rt, intervalOf(rt.spec));
        return;
      }
      void this.run(rt);
    }, delayMs);
  }

  private run(rt: Runtime): Promise<void> {
    // No overlap: a second request joins the run in progress.
    if (rt.inflight) return rt.inflight;
    const run = this.attempt(rt).finally(() => {
      // A restart may have put another run in its place.
      if (rt.inflight !== run) return;
      rt.inflight = undefined;
      rt.abort = undefined;
    });
    rt.inflight = run;
    return run;
  }

  private async attempt(rt: Runtime): Promise<void> {
    const { spec } = rt;
    const started = this.now();
    rt.lastAttemptAt = started;
    const abort = new AbortController();
    rt.abort = abort;
    /** False after a stop or a restart: whatever this run brings is not wanted anymore. */
    const current = () => this.running && rt.abort === abort;
    const timeout = this.timers.setTimer(
      () => abort.abort(new TimeoutError()),
      spec.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    );

    let onAbort: (() => void) | undefined;
    try {
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(abort.signal.reason);
        abort.signal.addEventListener('abort', onAbort, { once: true });
      });
      const data = await Promise.race([
        Promise.resolve().then(() => spec.fetch(abort.signal)),
        aborted,
      ]);
      if (!current()) return;
      // Aborted after the value arrived but before this line: the value is not wanted anymore.
      abort.signal.throwIfAborted();
      this.succeed(rt, (spec.accept ? spec.accept(data) : data) ?? null, started);
    } catch (err) {
      if (!current()) return;
      if (err instanceof NotConfiguredError) this.drop(rt, 'not_configured');
      else if (err instanceof ReauthRequiredError) this.hold(rt, 'needs_reauth');
      else this.fail(rt, err, started);
    } finally {
      this.timers.clearTimer(timeout);
      if (onAbort) abort.signal.removeEventListener('abort', onAbort);
    }
    this.schedule(rt, nextDelayMs(intervalOf(spec), rt.failures, this.policy, this.random()));
  }

  private succeed(rt: Runtime, data: unknown, started: number): void {
    const fetchedAt = this.now();
    rt.failures = 0;
    rt.lastFailed = false;
    rt.cause = undefined;
    this.store(rt, data, fetchedAt);
    this.logger?.info(
      { key: rt.spec.key, durationMs: fetchedAt - started, result: 'ok' },
      'integration fetched',
    );
    this.publish(rt);
  }

  private store(rt: Runtime, data: unknown, fetchedAt: number): void {
    rt.data = data;
    rt.fetchedAt = fetchedAt;
    // A cache write error must not turn a good fetch into a failure.
    try {
      this.cache.set(rt.spec.key, data, fetchedAt);
    } catch (err) {
      this.logger?.warn({ key: rt.spec.key, errorName: errorName(err) }, 'cache write failed');
    }
  }

  private fail(rt: Runtime, err: unknown, started: number): void {
    rt.failures += 1;
    rt.lastFailed = true;
    const open = circuitState(rt.failures, this.policy) === 'open';
    rt.cause = open ? 'circuit_open' : err instanceof TimeoutError ? 'timeout' : 'provider_error';
    this.logger?.warn(
      {
        key: rt.spec.key,
        durationMs: this.now() - started,
        result: 'error',
        cause: rt.cause,
        failures: rt.failures,
        errorName: errorName(err),
      },
      'integration failed',
    );
    // The last value stays; the card shows it with a warning.
    this.publish(rt);
  }

  /** Forgets the value, here and in the cache, and tells the tablets why there is none. */
  private drop(rt: Runtime, cause: IntegrationCause): void {
    this.forget(rt);
    rt.lastFailed = true;
    rt.cause = cause;
    this.logger?.info({ key: rt.spec.key, cause }, 'integration value dropped');
    this.publish(rt);
  }

  /** Keeps the last value and says why it stopped updating. Only the user can fix the cause. */
  private hold(rt: Runtime, cause: IntegrationCause): void {
    rt.failures = 0;
    rt.lastFailed = true;
    rt.cause = cause;
    this.logger?.warn({ key: rt.spec.key, cause }, 'integration on hold');
    this.publish(rt);
  }

  private forget(rt: Runtime): void {
    rt.data = null;
    rt.fetchedAt = null;
    rt.failures = 0;
    rt.cause = undefined;
    try {
      this.cache.delete(rt.spec.key);
    } catch (err) {
      this.logger?.warn({ key: rt.spec.key, errorName: errorName(err) }, 'cache delete failed');
    }
    rt.spec.onForget?.();
  }

  private publish(rt: Runtime): void {
    const state = this.stateOf(rt);
    if (!state) return;
    try {
      this.hub.broadcast(rt.spec.message, state);
    } catch (err) {
      this.logger?.warn({ key: rt.spec.key, errorName: errorName(err) }, 'publish failed');
    }
  }

  private stateOf(rt: Runtime): IntegrationState | undefined {
    const hasData = rt.fetchedAt !== null;
    if (!hasData && !rt.lastFailed) return undefined;
    const { status, cause } = deriveStatus({
      hasData,
      lastAttemptFailed: rt.lastFailed,
      ...(rt.cause ? { failureCause: rt.cause } : {}),
      ageMs: hasData ? this.now() - rt.fetchedAt! : 0,
      staleAfterMs: rt.spec.staleAfterMs ?? intervalOf(rt.spec) * DEFAULT_STALE_AFTER_INTERVALS,
    });
    return { status, fetchedAt: rt.fetchedAt, data: rt.data, ...(cause ? { cause } : {}) };
  }
}

const intervalOf = ({ intervalMs }: IntegrationSpec): number =>
  typeof intervalMs === 'function' ? intervalMs() : intervalMs;

function errorName(err: unknown): string {
  return err instanceof Error ? err.name : 'unknown';
}
