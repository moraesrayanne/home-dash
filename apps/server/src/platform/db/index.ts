import { openDatabase, type DbHandle } from './client.js';
import { runMigrations } from './migrate.js';

export { openDatabase, BUSY_TIMEOUT_MS } from './client.js';
export type { Db, DbHandle } from './client.js';
export { runMigrations, UnknownMigrationError } from './migrate.js';
export * as schema from './schema.js';

/** Opens the database and brings it to the latest schema. Throws if it cannot. */
export function openAndMigrate(path: string, migrationsFolder: string): DbHandle {
  const handle = openDatabase(path);
  try {
    runMigrations(handle, migrationsFolder);
  } catch (err) {
    handle.close();
    throw err;
  }
  return handle;
}
export { createCredentialStore, reencryptCredentials } from './credential-store.js';
export type { Credential, CredentialStore } from './credential-store.js';
