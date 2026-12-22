import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

export type Db = BetterSQLite3Database<typeof schema>;

export interface DbHandle {
  db: Db;
  /** Raw connection, for the migrator and for closing. Do not use outside platform/db. */
  sqlite: Database.Database;
  close(): void;
}

/** Short on purpose: one user, so a lock that lasts seconds means something is wrong. */
export const BUSY_TIMEOUT_MS = 5000;

/**
 * Opens the SQLite database and applies the pragmas required by ADR-0002:
 * WAL, synchronous=NORMAL, foreign_keys=ON and busy_timeout.
 * `:memory:` is accepted for tests (WAL does not apply to it: SQLite keeps "memory").
 */
export function openDatabase(path: string): DbHandle {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const sqlite = new Database(path);
  try {
    sqlite.pragma('journal_mode = WAL');
    sqlite.pragma('synchronous = NORMAL');
    sqlite.pragma('foreign_keys = ON');
    sqlite.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
  } catch (err) {
    sqlite.close();
    throw err;
  }
  return {
    db: drizzle(sqlite, { schema }),
    sqlite,
    close: () => {
      if (sqlite.open) sqlite.close();
    },
  };
}
