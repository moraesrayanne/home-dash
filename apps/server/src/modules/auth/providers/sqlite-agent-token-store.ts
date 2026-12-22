import { eq } from 'drizzle-orm';
import type { Db } from '../../../platform/db/index.js';
import { schema } from '../../../platform/db/index.js';
import type { AgentTokenStore } from '../agent-token-service.js';

const ROW_ID = 1;

export class SqliteAgentTokenStore implements AgentTokenStore {
  constructor(private readonly db: Db) {}

  replace(tokenHash: string, createdAt: number): void {
    this.db
      .insert(schema.agentTokens)
      .values({ id: ROW_ID, tokenHash, createdAt })
      .onConflictDoUpdate({ target: schema.agentTokens.id, set: { tokenHash, createdAt } })
      .run();
  }

  get(): { tokenHash: string; createdAt: number } | undefined {
    return this.db
      .select({ tokenHash: schema.agentTokens.tokenHash, createdAt: schema.agentTokens.createdAt })
      .from(schema.agentTokens)
      .where(eq(schema.agentTokens.id, ROW_ID))
      .get();
  }
}
