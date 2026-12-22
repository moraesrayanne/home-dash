import {
  roundPosition,
  type IntegrationCause,
  type Position,
  type Weather,
  type WeatherResponse,
} from '@hd/shared';
import {
  DEFAULT_POLICY,
  DEFAULT_STALE_AFTER_INTERVALS,
  circuitState,
  deriveStatus,
  nextDelayMs,
} from '../../core/index.js';
import type { PlaceNames } from './place-names.js';
import type { WeatherProvider } from './ports.js';

/** Places kept at the same time; the one asked for longest ago leaves first. */
export const MAX_PLACES = 20;
/** Calls to the provider per window. A device that stays in one place makes 4 an hour. */
export const MAX_CALLS = 300;
export const CALL_WINDOW_MS = 60 * 60_000;
/** First wait after a failure; it doubles from there. */
export const RETRY_MS = 60_000;
const TIMEOUT_MS = 10_000;

/** The fake weather is the same everywhere, so a simulated server uses a single place. */
const ANYWHERE: Position = { latitude: 0, longitude: 0 };

/** Only durations and outcomes: never the position or the weather. */
interface Logger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

export interface WeatherServiceOptions {
  provider: WeatherProvider;
  /** The provider invents the data: no position is needed. */
  simulated: boolean;
  /** Without it no place has a name. */
  placeNames?: PlaceNames | undefined;
  /** Read on every use, so a changed setting needs no restart. */
  intervalMs: () => number;
  logger?: Logger;
  now?: () => number;
  random?: () => number;
  timeoutMs?: number;
}

interface Place {
  data: Weather | null;
  fetchedAt: number | null;
  attemptedAt: number;
  failures: number;
  cause: IntegrationCause | undefined;
  /** Wait after `attemptedAt`, while failing. */
  retryMs: number;
  inflight: Promise<void> | undefined;
}

/**
 * Weather by place, fetched when a device asks and kept for one interval. Devices in the same
 * place share the value and a fetch in progress. A failure keeps the last value of that place
 * (`stale`), never one of another. Only in memory: no position is written to the database.
 */
export class WeatherService {
  private readonly places = new Map<string, Place>();
  private readonly stopping = new AbortController();
  private readonly now: () => number;
  private calls: number[] = [];

  constructor(private readonly options: WeatherServiceOptions) {
    this.now = options.now ?? Date.now;
  }

  async get(requested: Position | null): Promise<WeatherResponse> {
    const { simulated, placeNames } = this.options;
    if (!simulated && requested === null) {
      return {
        status: 'error',
        fetchedAt: null,
        data: null,
        cause: 'not_configured',
        simulated,
        refreshInMs: this.options.intervalMs(),
      };
    }
    // The device already rounds; this is what keeps an exact address out of the provider.
    const position = simulated ? ANYWHERE : roundPosition(requested!);
    const place = this.placeAt(position);
    // Starts looking up an unknown name while the weather comes, which never waits for it.
    placeNames?.get(position);

    let limitedMs = 0;
    if (!place.inflight && this.dueInMs(place) <= 0) {
      limitedMs = this.limitedForMs();
      if (limitedMs === 0) {
        place.inflight = this.fetch(place, position).finally(() => {
          place.inflight = undefined;
        });
      }
    }
    await place.inflight;
    const { name, retryInMs = Infinity } = placeNames?.get(position) ?? {};
    const answer = this.answer(place, limitedMs);
    return {
      ...answer,
      ...(name === undefined ? {} : { placeName: name }),
      refreshInMs: Math.min(answer.refreshInMs, retryInMs),
    };
  }

  /** Aborts the calls in progress, so closing the server does not wait for them. */
  async stop(): Promise<void> {
    this.stopping.abort();
    await Promise.all([
      this.options.placeNames?.stop(),
      ...[...this.places.values()].map((place) => place.inflight),
    ]);
  }

  private placeAt({ latitude, longitude }: Position): Place {
    const key = `${latitude},${longitude}`;
    const place: Place = this.places.get(key) ?? {
      data: null,
      fetchedAt: null,
      attemptedAt: Number.NEGATIVE_INFINITY,
      failures: 0,
      cause: undefined,
      retryMs: 0,
      inflight: undefined,
    };
    // A Map keeps the order of insertion: the first key is the one not used for longest.
    this.places.delete(key);
    this.places.set(key, place);
    if (this.places.size > MAX_PLACES) this.places.delete(this.places.keys().next().value!);
    return place;
  }

  private dueInMs(place: Place): number {
    const wait = place.failures > 0 ? place.retryMs : this.options.intervalMs();
    return place.attemptedAt + wait - this.now();
  }

  /** How long until another call fits in the window; 0 when one fits now. */
  private limitedForMs(): number {
    const from = this.now() - CALL_WINDOW_MS;
    this.calls = this.calls.filter((at) => at > from);
    return this.calls.length < MAX_CALLS ? 0 : this.calls[0]! - from;
  }

  /** Never rejects: a failure becomes the state of the place. */
  private async fetch(place: Place, position: Position): Promise<void> {
    const { provider, logger, random = Math.random, timeoutMs = TIMEOUT_MS } = this.options;
    const started = this.now();
    this.calls.push(started);
    const signal = AbortSignal.any([this.stopping.signal, AbortSignal.timeout(timeoutMs)]);
    try {
      const data = await provider.getWeather(position, signal);
      const now = this.now();
      Object.assign(place, { data, fetchedAt: now, failures: 0, cause: undefined });
      place.attemptedAt = now;
      logger?.info({ key: 'weather', durationMs: now - started, result: 'ok' }, 'weather fetched');
    } catch (err) {
      if (this.stopping.signal.aborted) return;
      place.attemptedAt = this.now();
      place.failures += 1;
      place.retryMs = nextDelayMs(RETRY_MS, place.failures, DEFAULT_POLICY, random());
      const name = err instanceof Error ? err.name : 'unknown';
      const open = circuitState(place.failures, DEFAULT_POLICY) === 'open';
      const slow = name === 'TimeoutError';
      place.cause = open ? 'circuit_open' : slow ? 'timeout' : 'provider_error';
      logger?.warn(
        {
          key: 'weather',
          durationMs: place.attemptedAt - started,
          result: 'error',
          cause: place.cause,
          failures: place.failures,
          errorName: name,
        },
        'weather failed',
      );
    }
  }

  private answer(place: Place, limitedMs: number): WeatherResponse {
    const { data, fetchedAt } = place;
    const failureCause = limitedMs > 0 ? 'rate_limited' : place.cause;
    const { status, cause } = deriveStatus({
      hasData: data !== null,
      lastAttemptFailed: failureCause !== undefined,
      ...(failureCause ? { failureCause } : {}),
      ageMs: fetchedAt === null ? 0 : this.now() - fetchedAt,
      staleAfterMs: this.options.intervalMs() * DEFAULT_STALE_AFTER_INTERVALS,
    });
    return {
      status,
      fetchedAt,
      data,
      ...(cause ? { cause } : {}),
      simulated: this.options.simulated,
      refreshInMs: Math.max(0, Math.ceil(limitedMs || this.dueInMs(place))),
    };
  }
}
