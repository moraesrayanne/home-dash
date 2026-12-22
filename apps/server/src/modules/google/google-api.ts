import { z } from 'zod';
import type { GoogleConnection } from './google-connection.js';

const TIMEOUT_MS = 10_000;

/** A 403 with one of these is about how much was asked, not about what is allowed. */
const RATE_LIMIT_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded']);

const ErrorSchema = z.object({
  error: z.object({ errors: z.array(z.object({ reason: z.string() })) }),
});

/** The connection was never made, so the request did not leave. Seen in `cause` of `fetch`. */
const ConnectErrorSchema = z.union([
  z.object({ syscall: z.enum(['connect', 'getaddrinfo']) }),
  z.object({ code: z.literal('UND_ERR_CONNECT_TIMEOUT') }),
]);

/**
 * `code` is ours: `rate_limited`, `network`, `timeout`, `invalid_response` or `http_<status>`.
 * Never carries the address (it has ids of the account) or the answer.
 */
export class GoogleApiError extends Error {
  constructor(
    readonly code: string,
    /** Google may have carried the request out all the same. Only matters for a write. */
    readonly uncertain = false,
  ) {
    super(`Google API request failed: ${code}`);
    this.name = 'GoogleApiError';
  }
}

export type AccessTokens = Pick<GoogleConnection, 'getAccessToken' | 'discardAccessToken'>;

/** Calls the Google APIs with the account of the panel. Used by the calendar and the tasks. */
export class GoogleApi {
  constructor(private readonly tokens: AccessTokens) {}

  /**
   * One GET, validated. A 401 renews the token and tries once more; nothing else is repeated here:
   * the integration runner decides when to ask again. Besides `GoogleApiError`, it throws what
   * `getAccessToken` throws.
   */
  async get<S extends z.ZodType>(url: URL, schema: S, signal?: AbortSignal): Promise<z.infer<S>> {
    return this.request({ method: 'GET', url }, schema, signal);
  }

  /**
   * One write, validated. As in `get`, only a 401 is tried again: Google refused it, so nothing
   * was written. After an `uncertain` error the caller must not repeat what is not idempotent.
   */
  async write<S extends z.ZodType>(
    method: 'POST' | 'PATCH',
    url: URL,
    body: object,
    schema: S,
    signal?: AbortSignal,
  ): Promise<z.infer<S>> {
    return this.request({ method, url, body }, schema, signal);
  }

  private async request<S extends z.ZodType>(
    request: ApiRequest,
    schema: S,
    signal?: AbortSignal,
  ): Promise<z.infer<S>> {
    let response = await this.send(request, signal);
    if (response.status === 401) response = await this.send(request, signal);
    if (response.status !== 200) {
      throw new GoogleApiError(errorCode(response), response.status >= 500);
    }
    const parsed = schema.safeParse(response.body);
    if (!parsed.success) throw new GoogleApiError('invalid_response', true);
    return parsed.data;
  }

  private async send(
    { method, url, body }: ApiRequest,
    signal?: AbortSignal,
  ): Promise<{ status: number; body: unknown }> {
    const token = await this.tokens.getAccessToken();
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    let status: number;
    let text: string;
    try {
      const response = await fetch(url, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/json',
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        // A redirect would hand the token to another address.
        redirect: 'error',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      status = response.status;
      text = await response.text();
    } catch (err) {
      signal?.throwIfAborted();
      if (timeout.aborted) throw new GoogleApiError('timeout', true);
      const unsent = err instanceof Error && ConnectErrorSchema.safeParse(err.cause).success;
      throw new GoogleApiError('network', !unsent);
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

interface ApiRequest {
  method: 'GET' | 'POST' | 'PATCH';
  url: URL;
  body?: object;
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
