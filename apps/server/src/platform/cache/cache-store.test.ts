import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openAndMigrate, type DbHandle } from '../db/index.js';
import { cache } from '../db/schema.js';
import { createCacheStore } from './index.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));

let handle: DbHandle;
beforeEach(() => {
  handle = openAndMigrate(':memory:', MIGRATIONS);
});
afterEach(() => handle.close());

describe('cache store', () => {
  it('misses on an unknown key', () => {
    expect(createCacheStore(handle.db).get('weather')).toBeUndefined();
  });

  it('returns what was stored, with the fetch date', () => {
    const store = createCacheStore(handle.db);
    store.set('tasks', { items: [{ id: 'a', done: false }] }, 1234);
    expect(store.get('tasks')).toEqual({
      value: { items: [{ id: 'a', done: false }] },
      fetchedAt: 1234,
    });
  });

  it('keeps only the last value per key', () => {
    const store = createCacheStore(handle.db);
    store.set('weather', { t: 1 }, 1);
    store.set('weather', { t: 2 }, 2);
    expect(store.get('weather')).toEqual({ value: { t: 2 }, fetchedAt: 2 });
    expect(handle.db.select().from(cache).all()).toHaveLength(1);
  });

  it('treats an unreadable row as a miss', () => {
    handle.db.insert(cache).values({ key: 'bad', payload: '{not json', fetchedAt: 1 }).run();
    expect(createCacheStore(handle.db).get('bad')).toBeUndefined();
  });

  it('survives reopening the same database', () => {
    createCacheStore(handle.db).set('calendar', [1, 2], 9);
    expect(createCacheStore(handle.db).get('calendar')?.value).toEqual([1, 2]);
  });

  it('deletes', () => {
    const store = createCacheStore(handle.db);
    store.set('a', 1, 1);
    store.delete('a');
    expect(store.get('a')).toBeUndefined();
  });
});
