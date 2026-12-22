import { isIP } from 'node:net';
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

/** Tailscale hands out addresses from these two blocks. */
export const TAILSCALE_NETWORKS = ['100.64.0.0/10', 'fd7a:115c:a1e0::/48'];
const LOOPBACK_NETWORKS = ['127.0.0.0/8', '::1/128'];

const isValidCidr = (value: string): boolean => {
  const [address, prefix, ...extra] = value.split('/');
  const family = address === undefined ? 0 : isIP(address);
  const bits = Number(prefix);
  return (
    family !== 0 &&
    extra.length === 0 &&
    prefix !== undefined &&
    prefix !== '' &&
    Number.isInteger(bits) &&
    bits >= 0 &&
    bits <= (family === 4 ? 32 : 128)
  );
};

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

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1']);

/** An origin (`https://panel.example.com`), nothing after it. Plain HTTP only on this computer. */
const isPublicOrigin = (value: string): boolean => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  const secure =
    url.protocol === 'https:' || (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname));
  return secure && url.href === `${url.origin}/`;
};

/** The public server of OpenStreetMap, under its usage policy. */
const PUBLIC_NOMINATIM = 'https://nominatim.openstreetmap.org/reverse';

const isHttpsUrl = (value: string): boolean =>
  URL.canParse(value) && new URL(value).protocol === 'https:';

/** Where `yarn dev` serves the panel. */
const DEV_PUBLIC_URL = 'http://localhost:5173';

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
  HD_AGENT_NETWORKS: z.string().min(1).optional(),
  HD_TRUST_PROXY: z
    .enum(['true', 'false'], { error: 'must be "true" or "false"' })
    .default('false'),
  HD_PUBLIC_URL: z
    .string()
    .refine(isPublicOrigin, {
      error: 'must be an https:// origin without a path (http:// only for localhost)',
    })
    .optional(),
  HD_NOMINATIM_URL: z
    .string()
    .refine((value) => value === 'off' || isHttpsUrl(value), {
      error: 'must be an https:// address or "off"',
    })
    .default(PUBLIC_NOMINATIM),
  HD_GOOGLE_CLIENT_ID: z.string().trim().min(1, { error: 'must not be blank' }).optional(),
  HD_GOOGLE_CLIENT_SECRET: z.string().trim().min(1, { error: 'must not be blank' }).optional(),
});

export type LogLevel = z.infer<typeof EnvSchema>['HD_LOG_LEVEL'];

export interface GoogleConfig {
  clientId: string;
  /** Never log it. */
  clientSecret: string;
  /** Origin of the panel; the return address registered at Google starts with it. */
  publicUrl: string;
}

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
  /** CIDR ranges the PC agent may connect from. Tailscale by default (plus loopback in sim). */
  agentNetworks: string[];
  /** Absent without the HD_GOOGLE_* variables: the panel then says "not configured". */
  google: GoogleConfig | undefined;
  /**
   * `/reverse` address of the Nominatim that names the city of the weather; absent when `off`.
   * The policy of the public server asks for a way to change it without a new version.
   */
  nominatimUrl: string | undefined;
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

  const listed = e.HD_AGENT_NETWORKS?.split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '');
  if (listed !== undefined && (listed.length === 0 || !listed.every(isValidCidr))) {
    throw new ConfigError([
      'HD_AGENT_NETWORKS: must be a comma-separated list of CIDR ranges, e.g. 100.64.0.0/10',
    ]);
  }
  const agentNetworks =
    listed ?? (mode === 'sim' ? [...TAILSCALE_NETWORKS, ...LOOPBACK_NETWORKS] : TAILSCALE_NETWORKS);

  const dbPath = e.HD_DB_PATH ?? join(e.HD_DATA_DIR, 'home-dash.db');
  if (e.HD_DB_PATH !== undefined && !isAbsolute(e.HD_DB_PATH) && e.HD_DB_PATH.includes('..')) {
    throw new ConfigError(['HD_DB_PATH: must not contain ".."']);
  }

  const google = googleConfig(e);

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
    agentNetworks,
    google,
    nominatimUrl: e.HD_NOMINATIM_URL === 'off' ? undefined : e.HD_NOMINATIM_URL,
  };
}

function googleConfig(e: z.infer<typeof EnvSchema>): GoogleConfig | undefined {
  const { HD_GOOGLE_CLIENT_ID: clientId, HD_GOOGLE_CLIENT_SECRET: clientSecret } = e;
  if (clientId === undefined && clientSecret === undefined) return undefined;

  const problems: string[] = [];
  if (clientId === undefined) {
    problems.push('HD_GOOGLE_CLIENT_ID: required with HD_GOOGLE_CLIENT_SECRET');
  }
  if (clientSecret === undefined) {
    problems.push('HD_GOOGLE_CLIENT_SECRET: required with HD_GOOGLE_CLIENT_ID');
  }
  if (e.HD_ENCRYPTION_KEY === undefined) {
    problems.push('HD_ENCRYPTION_KEY: required with HD_GOOGLE_* (it encrypts the stored token)');
  }
  if (e.HD_PUBLIC_URL === undefined && e.NODE_ENV === 'production') {
    problems.push('HD_PUBLIC_URL: required with HD_GOOGLE_* in production');
  }
  if (clientId === undefined || clientSecret === undefined || problems.length > 0) {
    throw new ConfigError(problems);
  }
  return {
    clientId,
    clientSecret,
    publicUrl: new URL(e.HD_PUBLIC_URL ?? DEV_PUBLIC_URL).origin,
  };
}

/** A copy that is safe to log: secrets are replaced by a marker. */
export function redactConfig(config: Config): Record<string, unknown> {
  return {
    ...config,
    encryptionKey: config.encryptionKey === undefined ? undefined : '[redacted]',
    google:
      config.google === undefined ? undefined : { ...config.google, clientSecret: '[redacted]' },
  };
}
