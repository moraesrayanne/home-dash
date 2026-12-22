import { eq } from 'drizzle-orm';
import type { Db } from '../../../platform/db/index.js';
import { schema } from '../../../platform/db/index.js';
import type { AccountStore } from '../ports.js';

/** The account is one row of `settings`; its key is namespaced so no other setting can collide. */
export const PASSWORD_HASH_KEY = 'auth.password_hash';

export class SqliteAccountStore implements AccountStore {
  constructor(private readonly db: Db) {}

  getPasswordHash(): string | undefined {
    return this.db
      .select({ value: schema.settings.value })
      .from(schema.settings)
      .where(eq(schema.settings.key, PASSWORD_HASH_KEY))
      .get()?.value;
  }

  hasAccount(): boolean {
    return this.getPasswordHash() !== undefined;
  }

  setPasswordHash(encoded: string): void {
    this.db
      .insert(schema.settings)
      .values({ key: PASSWORD_HASH_KEY, value: encoded })
      .onConflictDoUpdate({ target: schema.settings.key, set: { value: encoded } })
      .run();
  }

  deleteAllSessions(): number {
    return this.db.delete(schema.sessions).run().changes;
  }
}
