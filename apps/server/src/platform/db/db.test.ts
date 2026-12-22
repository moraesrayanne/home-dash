import { cpSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openAndMigrate, openDatabase, runMigrations, UnknownMigrationError } from './index.js';
import { settings } from './schema.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const TABLES = [
  'agent_tokens',
  'cache',
  'credentials',
  'devices',
  'metrics_history',
  'photos',
  'scenes',
  'sessions',
  'settings',
];

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hd-db-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const tableNames = (h: ReturnType<typeof openDatabase>) =>
  (
    h.sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != '__drizzle_migrations' ORDER BY name",
      )
      .all() as { name: string }[]
  ).map((r) => r.name);

describe('database', () => {
  it('creates a missing file, migrates it and uses WAL with the required pragmas', () => {
    const path = join(dir, 'nested', 'app.db');
    const h = openAndMigrate(path, MIGRATIONS);
    try {
      expect(tableNames(h)).toEqual(TABLES);
      expect(h.sqlite.pragma('journal_mode', { simple: true })).toBe('wal');
      expect(h.sqlite.pragma('synchronous', { simple: true })).toBe(1); // NORMAL
      expect(h.sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
      expect(h.sqlite.pragma('busy_timeout', { simple: true })).toBeGreaterThan(0);
    } finally {
      h.close();
    }
  });

  it('is idempotent: a second start applies nothing and keeps the data', () => {
    const path = join(dir, 'app.db');
    const first = openAndMigrate(path, MIGRATIONS);
    first.db.insert(settings).values({ key: 'city', value: 'Test City' }).run();
    first.close();

    const second = openAndMigrate(path, MIGRATIONS);
    try {
      const applied = second.sqlite.prepare('SELECT count(*) AS n FROM __drizzle_migrations').get();
      const files = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql'));
      expect(applied).toEqual({ n: files.length });
      expect(second.db.select().from(settings).all()).toEqual([
        { key: 'city', value: 'Test City' },
      ]);
    } finally {
      second.close();
    }
  });

  it('refuses a database with a migration this version does not know', () => {
    const path = join(dir, 'app.db');
    const h = openAndMigrate(path, MIGRATIONS);
    // Simulates a newer release that applied a migration this build does not have.
    h.sqlite
      .prepare('INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)')
      .run('hash-from-a-newer-release', Date.now() + 1000);
    h.close();

    expect(() => openAndMigrate(path, MIGRATIONS)).toThrow(UnknownMigrationError);
  });

  it('refuses when the migration folder is older than the database, before changing anything', () => {
    const path = join(dir, 'app.db');
    const full = openDatabase(path);
    runMigrations(full, MIGRATIONS);
    full.close();

    // A folder whose only migration has different content: the applied one becomes unknown.
    const other = join(dir, 'other-migrations');
    cpSync(MIGRATIONS, other, { recursive: true });
    const sqlFile = readdirSync(other).find((f) => f.endsWith('.sql'))!;
    writeFileSync(join(other, sqlFile), 'CREATE TABLE only_other (id integer);');

    const h = openDatabase(path);
    try {
      expect(() => runMigrations(h, other)).toThrow(UnknownMigrationError);
      expect(tableNames(h)).toEqual(TABLES);
    } finally {
      h.close();
    }
  });

  it('works with an in-memory database', () => {
    const h = openDatabase(':memory:');
    try {
      runMigrations(h, MIGRATIONS);
      expect(tableNames(h)).toEqual(TABLES);
    } finally {
      h.close();
    }
  });
});
