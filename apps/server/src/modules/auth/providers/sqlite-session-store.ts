import { eq, lt, or } from 'drizzle-orm';
import type { Db } from '../../../platform/db/index.js';
import { schema } from '../../../platform/db/index.js';
import type { SessionStore, StoredSession } from '../ports.js';

export class SqliteSessionStore implements SessionStore {
  constructor(private readonly db: Db) {}

  create(session: StoredSession): void {
    this.db.insert(schema.sessions).values(session).run();
  }

  find(id: string): StoredSession | undefined {
    return this.db.select().from(schema.sessions).where(eq(schema.sessions.id, id)).get();
  }

  touch(id: string, lastSeen: number): void {
    this.db.update(schema.sessions).set({ lastSeen }).where(eq(schema.sessions.id, id)).run();
  }

  delete(id: string): boolean {
    return this.db.delete(schema.sessions).where(eq(schema.sessions.id, id)).run().changes > 0;
  }

  deleteAll(): number {
    return this.db.delete(schema.sessions).run().changes;
  }

  deleteExpired(createdBefore: number, seenBefore: number): number {
    return this.db
      .delete(schema.sessions)
      .where(
        or(lt(schema.sessions.createdAt, createdBefore), lt(schema.sessions.lastSeen, seenBefore)),
      )
      .run().changes;
  }
}
