import { isAbsolute, join } from 'node:path';
import { z } from 'zod';

/**
 * Typed server configuration read from environment variables.
 *
 * Rules:
 * - `process.env` is read only in `main.ts`; this module receives a plain record.
 * - Error messages name the variable and the rule, never the received value,
 *   so a secret can never end up in a log.
 */

const KEY_BYTES = 32;

const isValidTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

const isValidKey = (value: string): boolean =>
  /^[A-Za-z0-9+/]+={0,2}$/.test(value) && Buffer.from(value, 'base64').length === KEY_BYTES;

const EnvSchema = z.object({
  NODE_ENV: z.string().optional(),
  HD_ENV: z.enum(['sim', 'real'], { error: 'must be "sim" or "real"' }).optional(),
  HD_HOST: z.string().min(1).default('127.0.0.1'),
  HD_PORT: z.coerce
    .number({ error: 'must be a number' })
    .int({ error: 'must be an integer' })
    .min(1, { error: 'must be between 1 and 65535' })
    .max(65535, { error: 'must be between 1 and 65535' })
    .default(3000),
  HD_DATA_DIR: z.string().min(1).default('./data'),
  HD_DB_PATH: z.string().min(1).optional(),
  HD_ENCRYPTION_KEY: z
    .string()
    .refine(isValidKey, { error: `must be ${KEY_BYTES} random bytes encoded in base64` })
    .optional(),
  HD_TIMEZONE: z
    .string()
    .refine(isValidTimeZone, { error: 'must be an IANA time zone, e.g. America/Sao_Paulo' })
    .default('America/Sao_Paulo'),
  HD_LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'], {
      error: 'must be one of: fatal, error, warn, info, debug, trace, silent',
    })
    .default('info'),
  HD_SESSION_DAYS: z.coerce
    .number({ error: 'must be a number' })
    .int({ error: 'must be an integer' })
    .min(1, { error: 'must be between 1 and 365' })
    .max(365, { error: 'must be between 1 and 365' })
    .default(30),
  HD_TRUST_PROXY: z
    .enum(['true', 'false'], { error: 'must be "true" or "false"' })
    .default('false'),
});

export type LogLevel = z.infer<typeof EnvSchema>['HD_LOG_LEVEL'];

export interface Config {
  /** `sim` uses fake providers and needs no credentials; `real` is production. */
  mode: 'sim' | 'real';
  host: string;
  port: number;
  dataDir: string;
  dbPath: string;
  /** Raw key bytes. Absent only in `sim` mode. Never log it. */
  encryptionKey: Buffer | undefined;
  timezone: string;
  logLevel: LogLevel;
  /** Days a login lasts without use. Each use renews it. */
  sessionDays: number;
  /** True behind the reverse proxy (Caddy): the client IP and protocol come from its headers. */
  trustProxy: boolean;
}

export class ConfigError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(
      `Invalid configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}\n` +
        'See deploy/.env.example for every variable.',
    );
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

/** Builds the config from an env-like record. Throws ConfigError listing every problem. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  // An empty variable (e.g. `HD_PORT=` from compose) counts as not set.
  const cleaned = Object.fromEntries(
    Object.entries(env).filter(([, v]) => v !== undefined && v !== ''),
  );
  const parsed = EnvSchema.safeParse(cleaned);

  const problems: string[] = [];
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const name = issue.path.join('.') || 'env';
      // issue.message is built from our own rules; it does not carry the received value.
      problems.push(`${name}: ${issue.message}`);
    }
    throw new ConfigError(problems);
  }

  const e = parsed.data;
  // Dev/test default to sim; the production image sets NODE_ENV=production.
  const mode = e.HD_ENV ?? (e.NODE_ENV === 'production' ? 'real' : 'sim');

  if (mode === 'real' && e.HD_ENCRYPTION_KEY === undefined) {
    throw new ConfigError([
      'HD_ENCRYPTION_KEY: required (32 random bytes in base64) unless HD_ENV=sim',
    ]);
  }

  const dbPath = e.HD_DB_PATH ?? join(e.HD_DATA_DIR, 'home-dash.db');
  if (e.HD_DB_PATH !== undefined && !isAbsolute(e.HD_DB_PATH) && e.HD_DB_PATH.includes('..')) {
    throw new ConfigError(['HD_DB_PATH: must not contain ".."']);
  }

  return {
    mode,
    host: e.HD_HOST,
    port: e.HD_PORT,
    dataDir: e.HD_DATA_DIR,
    dbPath,
    encryptionKey:
      e.HD_ENCRYPTION_KEY === undefined ? undefined : Buffer.from(e.HD_ENCRYPTION_KEY, 'base64'),
    timezone: e.HD_TIMEZONE,
    logLevel: e.HD_LOG_LEVEL,
    sessionDays: e.HD_SESSION_DAYS,
    trustProxy: e.HD_TRUST_PROXY === 'true',
  };
}

/** A copy that is safe to log: secrets are replaced by a marker. */
export function redactConfig(config: Config): Record<string, unknown> {
  return {
    ...config,
    encryptionKey: config.encryptionKey === undefined ? undefined : '[redacted]',
  };
}
