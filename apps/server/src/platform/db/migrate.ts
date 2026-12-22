import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import type { DbHandle } from './client.js';

/** The database has a migration this version of the server does not know (a rollback). */
export class UnknownMigrationError extends Error {
  readonly unknownCount: number;

  constructor(unknownCount: number) {
    super(
      `The database has ${unknownCount} migration(s) unknown to this server version. ` +
        'The server was probably rolled back after a newer release changed the database. ' +
        'Restore the database backup taken before the update (docs/runbook/release.md).',
    );
    this.name = 'UnknownMigrationError';
    this.unknownCount = unknownCount;
  }
}

const MIGRATIONS_TABLE = '__drizzle_migrations';

/**
 * Applies the pending migrations. Run it on startup, before opening the port.
 * Refuses (throws UnknownMigrationError, changing nothing) if the database has applied
 * migrations that are not in `migrationsFolder`: Drizzle's migrate() would ignore them.
 * Idempotent: a second call applies nothing.
 */
export function runMigrations({ sqlite, db }: DbHandle, migrationsFolder: string): void {
  const known = new Set(readMigrationFiles({ migrationsFolder }).map((m) => m.hash));

  const hasTable = sqlite
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(MIGRATIONS_TABLE);
  if (hasTable) {
    const applied = sqlite.prepare(`SELECT hash FROM ${MIGRATIONS_TABLE}`).all() as {
      hash: string;
    }[];
    const unknown = applied.filter((row) => !known.has(row.hash));
    if (unknown.length > 0) throw new UnknownMigrationError(unknown.length);
  }

  migrate(db, { migrationsFolder });
}
