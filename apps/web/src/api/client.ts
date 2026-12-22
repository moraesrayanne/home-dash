import { ApiErrorSchema, CSRF_HEADER, CSRF_HEADER_VALUE, type ErrorCode } from '@hd/shared';

/** A request that takes longer than this counts as "server unreachable". */
export const REQUEST_TIMEOUT_MS = 15_000;

/** The server answered, with an error. `message` is the pt-BR text of the API. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: ErrorCode,
    /** From the `retry-after` header of a 429. */
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

/** No answer from our server: no network, timeout, or a proxy in front of a server that is down. */
export class UnreachableError extends Error {
  constructor(options?: ErrorOptions) {
    super('Server unreachable', options);
    this.name = 'UnreachableError';
  }
}

/** Anything with a Zod-like `parse`: pass a contract from `@hd/shared`. */
type Schema<T> = { parse(data: unknown): T };

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as JSON, except a `FormData`, which goes as multipart (file upload). */
  body?: unknown;
  /** For requests that are slow by nature, such as an upload. */
  timeoutMs?: number;
  signal?: AbortSignal | undefined;
  /** The login itself: a 401 there means "wrong password", not "the session ended". */
  isLogin?: boolean;
};

const unauthorizedListeners = new Set<() => void>();

/** Calls `listener` whenever a request is refused with 401 (except the login). */
export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function retryAfterOf(response: Response): number | undefined {
  const seconds = Number(response.headers.get('retry-after') ?? NaN);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : undefined;
}

/**
 * The one way the web app calls `/api/*`. Sends the CSRF header on everything that changes
 * state, checks the answer against its contract and turns failures into `HttpError` or
 * `UnreachableError`. The session cookie is HttpOnly: the browser sends it, this code never
 * sees it.
 */
export async function apiRequest<T>(
  path: `/api/${string}`,
  schema: Schema<T>,
  options?: RequestOptions,
): Promise<T>;
export async function apiRequest(
  path: `/api/${string}`,
  schema: null,
  options?: RequestOptions,
): Promise<void>;
export async function apiRequest<T>(
  path: `/api/${string}`,
  schema: Schema<T> | null,
  {
    method = 'GET',
    body,
    signal,
    isLogin = false,
    timeoutMs = REQUEST_TIMEOUT_MS,
  }: RequestOptions = {},
): Promise<T | void> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (method !== 'GET') headers[CSRF_HEADER] = CSRF_HEADER_VALUE;
  // For a FormData the browser writes the header itself, with the boundary.
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers['content-type'] = 'application/json';

  const timeout = AbortSignal.timeout(timeoutMs);
  let response: Response;
  let text: string;
  try {
    response = await fetch(path, {
      method,
      headers,
      cache: 'no-store',
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      ...(body === undefined ? {} : { body: isForm ? body : JSON.stringify(body) }),
    });
    text = await response.text();
  } catch (cause) {
    if (signal?.aborted) throw cause;
    throw new UnreachableError({ cause });
  }

  let data: unknown;
  try {
    data = text === '' ? undefined : JSON.parse(text);
  } catch {
    data = undefined;
  }

  if (!response.ok) {
    const parsed = ApiErrorSchema.safeParse(data);
    // Our server always answers errors in the standard format; a bare 5xx comes from a proxy.
    if (response.status >= 500 && !parsed.success) throw new UnreachableError();
    if (response.status === 401 && !isLogin) unauthorizedListeners.forEach((listen) => listen());
    const error = parsed.data?.error;
    throw new HttpError(
      response.status,
      error?.message ?? `HTTP ${response.status}`,
      error?.code,
      retryAfterOf(response),
    );
  }
  return schema?.parse(data);
}
