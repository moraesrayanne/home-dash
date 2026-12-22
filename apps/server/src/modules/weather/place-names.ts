import type { Position } from '@hd/shared';
import { DEFAULT_POLICY, nextDelayMs } from '../../core/index.js';
import type { PlaceNameProvider } from './ports.js';

/** Names kept at the same time; the one asked for longest ago leaves first. */
export const MAX_NAMES = 200;
/** Between two lookups, of any place. The public Nominatim allows one per second at most. */
export const LOOKUP_GAP_MS = 10_000;
/** First pause after a failure, for every place; it doubles from there. */
export const LOOKUP_RETRY_MS = 60_000;
const TIMEOUT_MS = 10_000;

/** Only durations and outcomes: never the position or the name. */
interface Logger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

export interface PlaceNamesOptions {
  provider: PlaceNameProvider;
  logger?: Logger;
  now?: () => number;
  random?: () => number;
  timeoutMs?: number;
}

export interface PlaceNameAnswer {
  name?: string;
  /** The name is on its way: worth asking again after this long. */
  retryInMs?: number;
}

/**
 * Names of places, looked up in the background: `get` never waits. One lookup at a time, and a
 * known place, even one without a name, is not looked up again. Only in memory.
 */
export class PlaceNames {
  private readonly names = new Map<string, string | null>();
  private readonly stopping = new AbortController();
  private readonly now: () => number;
  private inflight: Promise<void> | undefined;
  /** No lookup starts before this. */
  private notBefore = Number.NEGATIVE_INFINITY;
  private failures = 0;

  constructor(private readonly options: PlaceNamesOptions) {
    this.now = options.now ?? Date.now;
  }

  /** `position` must be already rounded. */
  get(position: Position): PlaceNameAnswer {
    const key = `${position.latitude},${position.longitude}`;
    const known = this.names.get(key);
    if (known !== undefined) {
      this.remember(key, known);
      return known === null ? {} : { name: known };
    }
    if (this.stopping.signal.aborted) return {};
    if (!this.inflight && this.now() >= this.notBefore) {
      this.inflight = this.lookUp(key, position).finally(() => {
        this.inflight = undefined;
      });
    }
    // While the source is failing, the name waits for the next weather.
    return this.failures > 0 ? {} : { retryInMs: LOOKUP_GAP_MS };
  }

  /** Aborts the lookup in progress. */
  async stop(): Promise<void> {
    this.stopping.abort();
    await this.inflight;
  }

  private remember(key: string, name: string | null): void {
    // A Map keeps the order of insertion: the first key is the one not used for longest.
    this.names.delete(key);
    this.names.set(key, name);
    if (this.names.size > MAX_NAMES) this.names.delete(this.names.keys().next().value!);
  }

  /** Never rejects. */
  private async lookUp(key: string, position: Position): Promise<void> {
    const { provider, logger, random = Math.random, timeoutMs = TIMEOUT_MS } = this.options;
    const started = this.now();
    this.notBefore = started + LOOKUP_GAP_MS;
    const signal = AbortSignal.any([this.stopping.signal, AbortSignal.timeout(timeoutMs)]);
    try {
      const name = await provider.getPlaceName(position, signal);
      this.remember(key, name);
      this.failures = 0;
      logger?.info(
        { key: 'place_name', durationMs: this.now() - started, result: name ? 'ok' : 'none' },
        'place name fetched',
      );
    } catch (err) {
      if (this.stopping.signal.aborted) return;
      this.failures += 1;
      const now = this.now();
      const pause = nextDelayMs(LOOKUP_RETRY_MS, this.failures, DEFAULT_POLICY, random());
      this.notBefore = Math.max(this.notBefore, now + pause);
      logger?.warn(
        {
          key: 'place_name',
          durationMs: now - started,
          result: 'error',
          failures: this.failures,
          errorName: err instanceof Error ? err.name : 'unknown',
        },
        'place name failed',
      );
    }
  }
}
