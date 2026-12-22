import { index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Initial schema (docs/architecture.md, "Modelo de dados").
 * Single source of the table types. Timestamps are integer Unix epoch in milliseconds.
 * Each module owns its table: new columns come as new migrations that only add.
 * Tasks and calendar events have no table: Google is the source, the server keeps cache only.
 */

/** Tokens of Google, Spotify, Tuya and ConnectLife. Token columns hold encrypted text. */
export const credentials = sqliteTable('credentials', {
  provider: text('provider').primaryKey(),
  accessToken: text('access_token').notNull(),
  refreshToken: text('refresh_token'),
  expiresAt: integer('expires_at'),
});

/** Last response of each integration. `payload` is JSON text. */
export const cache = sqliteTable('cache', {
  key: text('key').primaryKey(),
  payload: text('payload').notNull(),
  fetchedAt: integer('fetched_at').notNull(),
});

/** Device catalog and what each one accepts. `capabilities` is JSON text. */
export const devices = sqliteTable('devices', {
  id: text('id').primaryKey(),
  provider: text('provider').notNull(),
  name: text('name').notNull(),
  room: text('room'),
  type: text('type').notNull(),
  capabilities: text('capabilities').notNull().default('{}'),
});

/** Scenes (Work, Play, Relax, Turn everything off). `actions` is JSON text. */
export const scenes = sqliteTable('scenes', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  actions: text('actions').notNull().default('[]'),
});

/** Key/value settings (city, alert limits, intervals). */
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

/** Photos sent through the upload page. The file itself lives in the data directory. */
export const photos = sqliteTable('photos', {
  id: text('id').primaryKey(),
  filename: text('filename').notNull().unique(),
  addedAt: integer('added_at').notNull(),
  width: integer('width'),
  height: integer('height'),
});

/** PC metrics for the charts. Only the last hours are kept (pruned by the metrics module). */
export const metricsHistory = sqliteTable('metrics_history', {
  ts: integer('ts').primaryKey(),
  cpu: real('cpu'),
  gpu: real('gpu'),
  ram: real('ram'),
  cpuTemp: real('cpu_temp'),
  gpuTemp: real('gpu_temp'),
});

/** Active logins (tablet, phone). */
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    deviceLabel: text('device_label').notNull(),
    createdAt: integer('created_at').notNull(),
    lastSeen: integer('last_seen').notNull(),
  },
  (table) => [index('sessions_last_seen_idx').on(table.lastSeen)],
);

/**
 * Token of the PC agent (E3-03). One row at most: `id` is always 1, so creating a new token
 * replaces (rotates) the old one. Only the SHA-256 of the token is stored, never the token.
 */
export const agentTokens = sqliteTable('agent_tokens', {
  id: integer('id').primaryKey(),
  tokenHash: text('token_hash').notNull(),
  createdAt: integer('created_at').notNull(),
});
