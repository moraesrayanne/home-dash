import { apiError, CSRF_HEADER, CSRF_HEADER_VALUE } from '@hd/shared';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { server } from '../test/server.js';
import { apiRequest, HttpError, onUnauthorized, UnreachableError } from './index.js';

const Name = {
  parse: (data: unknown) => {
    const { name } = data as { name?: unknown };
    if (typeof name !== 'string') throw new Error('invalid contract');
    return { name };
  },
};

const listener = vi.fn();
const stop = onUnauthorized(listener);
afterEach(() => listener.mockClear());

describe('apiRequest', () => {
  it('sends the CSRF header and JSON on a POST, and no CSRF header on a GET', async () => {
    const seen: Request[] = [];
    server.use(
      http.all('/api/x', ({ request }) => {
        seen.push(request.clone());
        return HttpResponse.json({ name: 'ok' });
      }),
    );
    await expect(apiRequest('/api/x', Name)).resolves.toEqual({ name: 'ok' });
    await apiRequest('/api/x', Name, { method: 'POST', body: { a: 1 } });
    expect(seen[0]!.headers.has(CSRF_HEADER)).toBe(false);
    expect(seen[1]!.headers.get(CSRF_HEADER)).toBe(CSRF_HEADER_VALUE);
    expect(await seen[1]!.json()).toEqual({ a: 1 });
  });

  it('sends a FormData as multipart, and gives up after the given time', async () => {
    let type: string | null = null;
    let field: FormDataEntryValue | null = null;
    server.use(
      http.post('/api/file', async ({ request }) => {
        type = request.headers.get('content-type');
        field = (await request.formData()).get('a');
        return HttpResponse.json({ name: 'ok' });
      }),
      http.post('/api/slow', () => new Promise<never>(() => undefined)),
    );
    const body = new FormData();
    body.append('a', '1');
    await apiRequest('/api/file', Name, { method: 'POST', body });
    expect(type).toMatch(/^multipart\/form-data; boundary=/);
    expect(field).toBe('1');
    await expect(
      apiRequest('/api/slow', Name, { method: 'POST', body, timeoutMs: 20 }),
    ).rejects.toBeInstanceOf(UnreachableError);
  });

  it('accepts an empty answer when there is no contract, and refuses one that breaks it', async () => {
    server.use(
      http.post('/api/empty', () => new HttpResponse(null, { status: 204 })),
      http.get('/api/wrong', () => HttpResponse.json({ name: 1 })),
    );
    await expect(apiRequest('/api/empty', null, { method: 'POST' })).resolves.toBeUndefined();
    await expect(apiRequest('/api/wrong', Name)).rejects.toThrow('invalid contract');
  });

  it('turns an API error into HttpError with status, code, text and retry-after', async () => {
    server.use(
      http.get('/api/x', () =>
        HttpResponse.json(apiError('TOO_MANY_REQUESTS', undefined, 'Espere.'), {
          status: 429,
          headers: { 'retry-after': '30' },
        }),
      ),
    );
    const error = await apiRequest('/api/x', Name).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({
      status: 429,
      code: 'TOO_MANY_REQUESTS',
      message: 'Espere.',
      retryAfterSeconds: 30,
    });
    expect(listener).not.toHaveBeenCalled();
  });

  it('reports a 401 to the listeners, except on the login', async () => {
    server.use(
      http.get('/api/x', () => HttpResponse.json(apiError('UNAUTHORIZED'), { status: 401 })),
    );
    await expect(apiRequest('/api/x', Name, { isLogin: true })).rejects.toBeInstanceOf(HttpError);
    expect(listener).not.toHaveBeenCalled();
    await expect(apiRequest('/api/x', Name)).rejects.toBeInstanceOf(HttpError);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    await expect(apiRequest('/api/x', Name)).rejects.toBeInstanceOf(HttpError);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('tells "no server" (network failure or a bare proxy 5xx) from an error of the API', async () => {
    server.use(
      http.get('/api/network', () => HttpResponse.error()),
      http.get('/api/proxy', () => new HttpResponse('Bad gateway', { status: 502 })),
      http.get('/api/bug', () => HttpResponse.json(apiError('INTERNAL_ERROR'), { status: 500 })),
    );
    await expect(apiRequest('/api/network', Name)).rejects.toBeInstanceOf(UnreachableError);
    await expect(apiRequest('/api/proxy', Name)).rejects.toBeInstanceOf(UnreachableError);
    await expect(apiRequest('/api/bug', Name)).rejects.toBeInstanceOf(HttpError);
  });
});
