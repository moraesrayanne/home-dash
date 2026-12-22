import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { INITIAL_SCENE_IDS, SceneSchema } from '@hd/shared';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openAndMigrate, openDatabase, runMigrations, UnknownMigrationError } from './index.js';
import { devices, scenes, settings } from './schema.js';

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

/** Copy of the migrations up to `count`, to build a database from an older release. */
const olderMigrations = (count: number) => {
  const folder = join(dir, `migrations-${count}`);
  cpSync(MIGRATIONS, folder, { recursive: true });
  const journalPath = join(folder, 'meta', '_journal.json');
  const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as { entries: unknown[] };
  writeFileSync(
    journalPath,
    JSON.stringify({ ...journal, entries: journal.entries.slice(0, count) }),
  );
  return folder;
};

describe('devices and scenes', () => {
  it('starts with the four scenes, valid and without invented devices', () => {
    const h = openAndMigrate(':memory:', MIGRATIONS);
    try {
      const rows = h.db.select().from(scenes).all();
      for (const row of rows) expect(SceneSchema.parse(row)).toEqual(row);
      expect(rows.map((r) => r.id).sort()).toEqual([...INITIAL_SCENE_IDS].sort());
      expect(rows.map((r) => r.name).sort()).toEqual([
        'Desligar tudo',
        'Jogar',
        'Relaxar',
        'Trabalhar',
      ]);
      expect(rows.every((r) => r.actions.length === 0)).toBe(true);
    } finally {
      h.close();
    }
  });

  it('keeps what the user edited or deleted across restarts', () => {
    const path = join(dir, 'app.db');
    const actions = [{ deviceId: 'd1', command: 'brightness' as const, value: 30 }];
    const first = openAndMigrate(path, MIGRATIONS);
    first.db.update(scenes).set({ name: 'Foco', actions }).where(eq(scenes.id, 'work')).run();
    first.db.delete(scenes).where(eq(scenes.id, 'play')).run();
    first.close();

    const second = openAndMigrate(path, MIGRATIONS);
    try {
      const rows = second.db.select().from(scenes).all();
      expect(rows.map((r) => r.id).sort()).toEqual(['all-off', 'relax', 'work']);
      expect(rows.find((r) => r.id === 'work')).toEqual({ id: 'work', name: 'Foco', actions });
    } finally {
      second.close();
    }
  });

  it('upgrades an older database: keeps its rows and reads the old capabilities default', () => {
    const path = join(dir, 'app.db');
    const old = openAndMigrate(path, olderMigrations(2));
    old.sqlite.exec(`
      INSERT INTO scenes (id, name) VALUES ('work', 'Minha cena');
      INSERT INTO devices (id, provider, name, type) VALUES ('d1', 'fake', 'Luz', 'light');
    `);
    old.close();

    const h = openAndMigrate(path, MIGRATIONS);
    try {
      expect(h.db.select().from(scenes).where(eq(scenes.id, 'work')).get()?.name).toBe(
        'Minha cena',
      );
      expect(h.db.select().from(scenes).all()).toHaveLength(4);
      expect(h.sqlite.prepare('SELECT capabilities FROM devices').get()).toEqual({
        capabilities: '{}',
      });
      expect(h.db.select().from(devices).get()?.capabilities).toEqual([]);
    } finally {
      h.close();
    }
  });

  it('stores capabilities as a list and ignores unreadable values', () => {
    const h = openAndMigrate(':memory:', MIGRATIONS);
    try {
      const row = { id: 'd1', provider: 'fake', name: 'Luz', room: 'Sala', type: 'light' };
      h.db
        .insert(devices)
        .values({ ...row, capabilities: ['power', 'color'] })
        .run();
      const read = () => h.db.select().from(devices).get()?.capabilities;
      const write = h.sqlite.prepare('UPDATE devices SET capabilities = ?');
      expect(read()).toEqual(['power', 'color']);
      write.run('["power","from-the-future"]');
      expect(read()).toEqual(['power']);
      write.run('not json');
      expect(read()).toEqual([]);
    } finally {
      h.close();
    }
  });
});
