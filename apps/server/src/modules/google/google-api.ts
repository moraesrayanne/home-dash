import { z } from 'zod';
import type { GoogleConnection } from './google-connection.js';

const TIMEOUT_MS = 10_000;

/** A 403 with one of these is about how much was asked, not about what is allowed. */
const RATE_LIMIT_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded']);

const ErrorSchema = z.object({
  error: z.object({ errors: z.array(z.object({ reason: z.string() })) }),
});

/**
 * `code` is ours: `rate_limited`, `network`, `timeout`, `invalid_response` or `http_<status>`.
 * Never carries the address (it has ids of the account) or the answer.
 */
export class GoogleApiError extends Error {
  constructor(readonly code: string) {
    super(`Google API request failed: ${code}`);
    this.name = 'GoogleApiError';
  }
}

export type AccessTokens = Pick<GoogleConnection, 'getAccessToken' | 'discardAccessToken'>;

/** Reads from the Google APIs with the account of the panel. Used by the calendar and the tasks. */
export class GoogleApi {
  constructor(private readonly tokens: AccessTokens) {}

  /**
   * One GET, validated. A 401 renews the token and tries once more; nothing else is repeated here:
   * the integration runner decides when to ask again. Besides `GoogleApiError`, it throws what
   * `getAccessToken` throws.
   */
  async get<S extends z.ZodType>(url: URL, schema: S, signal?: AbortSignal): Promise<z.infer<S>> {
    let response = await this.send(url, signal);
    if (response.status === 401) response = await this.send(url, signal);
    if (response.status !== 200) throw new GoogleApiError(errorCode(response));

    const parsed = schema.safeParse(response.body);
    if (!parsed.success) throw new GoogleApiError('invalid_response');
    return parsed.data;
  }

  private async send(url: URL, signal?: AbortSignal): Promise<{ status: number; body: unknown }> {
    const token = await this.tokens.getAccessToken();
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    let status: number;
    let text: string;
    try {
      const response = await fetch(url, {
        headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
        // A redirect would hand the token to another address.
        redirect: 'error',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      status = response.status;
      text = await response.text();
    } catch {
      signal?.throwIfAborted();
      throw new GoogleApiError(timeout.aborted ? 'timeout' : 'network');
    }
    // The next call asks for a new token instead of this one.
    if (status === 401) this.tokens.discardAccessToken(token);
    try {
      return { status, body: JSON.parse(text) as unknown };
    } catch {
      // The parser message quotes the text: it is not passed along.
      return { status, body: undefined };
    }
  }
}

function errorCode({ status, body }: { status: number; body: unknown }): string {
  if (status === 429) return 'rate_limited';
  if (status === 403) {
    const parsed = ErrorSchema.safeParse(body);
    if (parsed.success && parsed.data.error.errors.some((e) => RATE_LIMIT_REASONS.has(e.reason))) {
      return 'rate_limited';
    }
  }
  return `http_${status}`;
}
