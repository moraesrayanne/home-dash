import { CSRF_HEADER, CSRF_HEADER_VALUE } from '@hd/shared';
import type { FastifyRequest } from 'fastify';
import { AppError } from './errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF defence for `/api` routes that change state, on top of SameSite=Strict:
 * 1. the request must carry the custom header (a cross-site form cannot add one);
 * 2. if the browser sent an `Origin`, its host must be the host being called.
 * Throws FORBIDDEN otherwise. Safe methods and non-API paths pass.
 */
export function assertCsrf(request: FastifyRequest): void {
  if (SAFE_METHODS.has(request.method)) return;
  if (!request.url.startsWith('/api/')) return;

  if (request.headers[CSRF_HEADER] !== CSRF_HEADER_VALUE) {
    throw new AppError('FORBIDDEN');
  }
  const origin = request.headers.origin;
  if (origin !== undefined) {
    let originHost: string | undefined;
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = undefined;
    }
    if (originHost === undefined || originHost !== request.host) {
      throw new AppError('FORBIDDEN');
    }
  }
}
