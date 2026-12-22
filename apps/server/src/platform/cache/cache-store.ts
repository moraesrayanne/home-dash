import { eq } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { cache } from '../db/schema.js';

export interface CacheEntry<T = unknown> {
  value: T;
  /** Epoch milliseconds of the fetch that produced the value. */
  fetchedAt: number;
}

/** Last response of each integration, by key. Survives restarts and APIs that are down. */
export interface CacheStore {
  /** Undefined on a miss and on a row that cannot be read (treated as a miss). */
  get(key: string): CacheEntry | undefined;
  set(key: string, value: unknown, fetchedAt: number): void;
  delete(key: string): void;
}

export function createCacheStore(db: Db): CacheStore {
  return {
    get(key) {
      const row = db.select().from(cache).where(eq(cache.key, key)).get();
      if (!row) return undefined;
      try {
        return { value: JSON.parse(row.payload) as unknown, fetchedAt: row.fetchedAt };
      } catch {
        return undefined;
      }
    },

    set(key, value, fetchedAt) {
      const values = { key, payload: JSON.stringify(value), fetchedAt };
      db.insert(cache).values(values).onConflictDoUpdate({ target: cache.key, set: values }).run();
    },

    delete(key) {
      db.delete(cache).where(eq(cache.key, key)).run();
    },
  };
}

/** Keeps nothing between restarts. */
export const noCache: CacheStore = {
  get: () => undefined,
  set: () => undefined,
  delete: () => undefined,
};
