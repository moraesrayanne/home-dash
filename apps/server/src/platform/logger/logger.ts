import { Writable } from 'node:stream';
import { pino, type DestinationStream, type Logger } from 'pino';
import type { LogLevel } from '../config/index.js';

/**
 * The single logger of the server.
 *
 * Rules:
 * - Redaction is by key NAME, at the top level and one level deep (`*.token`).
 *   It cannot recognise a secret inside a free-form string, so callers must
 *   never pass the body of an integration response or a whole config object.
 * - A request is logged as method, path and status only: no body, no headers
 *   and no query string.
 */

/** Key names whose value is replaced by `[Redacted]`. Matching is case-sensitive. */
export const REDACTED_KEYS = [
  'cookie',
  'set-cookie',
  'authorization',
  'token',
  'access_token',
  'refresh_token',
  'accessToken',
  'refreshToken',
  'secret',
  'client_secret',
  'clientSecret',
  'code_verifier',
  'codeVerifier',
  'password',
  'encryptionKey',
] as const;

export const REDACT_CENSOR = '[Redacted]';

const redactPaths = REDACTED_KEYS.flatMap((key) => {
  const accessor = /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : `["${key}"]`;
  return [accessor, `*.${accessor}`];
});

interface RequestLike {
  method?: string;
  url?: string;
}

interface ResponseLike {
  statusCode?: number;
}

/** Drops the query string (and fragment) from a request URL. */
export const pathOf = (url: string | undefined): string | undefined =>
  url === undefined ? undefined : url.split(/[?#]/, 1)[0];

export interface LoggerOptions {
  level: LogLevel;
}

const build = (level: LogLevel, destination?: DestinationStream): Logger =>
  pino(
    {
      level,
      redact: { paths: redactPaths, censor: REDACT_CENSOR },
      serializers: {
        req: (req: RequestLike) => ({ method: req.method, path: pathOf(req.url) }),
        res: (res: ResponseLike) => ({ statusCode: res.statusCode }),
        err: pino.stdSerializers.err,
      },
    },
    destination,
  );

/** Creates the logger writing JSON lines to stdout. */
export const createLogger = ({ level }: LoggerOptions): Logger => build(level);

export interface CapturedLogger {
  logger: Logger;
  /** Raw JSON lines written so far. */
  lines: () => string[];
  /** Parsed records written so far. */
  records: () => Record<string, unknown>[];
}

/** Logger that keeps its output in memory, for tests. */
export function createCapturedLogger(level: LogLevel = 'trace'): CapturedLogger {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(
        ...chunk
          .toString()
          .split('\n')
          .filter((line) => line !== ''),
      );
      callback();
    },
  });
  return {
    logger: build(level, sink),
    lines: () => [...lines],
    records: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>),
  };
}
