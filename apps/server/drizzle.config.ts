import { defineConfig } from 'drizzle-kit';

// Used only by `yarn db:generate` to write SQL migrations into ./drizzle (versioned in Git).
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/platform/db/schema.ts',
  out: './drizzle',
});
