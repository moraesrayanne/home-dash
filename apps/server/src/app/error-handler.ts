import { apiError, ERROR_STATUS, type ApiError, type ErrorCode, type ErrorIssue } from '@hd/shared';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { AppError } from './errors.js';

const CODE_BY_STATUS: Record<number, ErrorCode> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'TOO_MANY_REQUESTS',
};

/** Only the field path and the Zod issue code: never the received value or the English text. */
function toIssues(error: FastifyError): ErrorIssue[] {
  if (!hasZodFastifySchemaValidationErrors(error)) return [];
  return error.validation.map((issue) => {
    const path = issue.instancePath.split('/').filter(Boolean).join('.');
    const context = error.validationContext ?? 'body';
    return {
      path: path === '' ? context : `${context}.${path}`,
      code: issue.keyword,
    };
  });
}

function classify(error: FastifyError): { status: number; body: ApiError } {
  if (error instanceof AppError) {
    return {
      status: error.status,
      body: apiError(
        error.code,
        error.issues,
        error.message === error.code ? undefined : error.message,
      ),
    };
  }
  if (hasZodFastifySchemaValidationErrors(error)) {
    return { status: 400, body: apiError('VALIDATION_ERROR', toIssues(error)) };
  }
  const status = error.statusCode;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    const code = CODE_BY_STATUS[status] ?? 'BAD_REQUEST';
    return { status: ERROR_STATUS[code] === status ? status : 400, body: apiError(code) };
  }
  return { status: 500, body: apiError('INTERNAL_ERROR') };
}

export interface ErrorHandlingOptions {
  /**
   * When true, `@fastify/static` is registered (production) and client-side routes
   * (GET/HEAD, not `/api` or `/ws`, no file extension) answer with the web `index.html`.
   */
  spaFallback?: boolean;
}

/** True for a path the web router owns: not the API, not the socket, not a file request. */
export function isClientRoute(url: string): boolean {
  const path = url.split('?')[0] ?? '';
  if (path === '/api' || path.startsWith('/api/')) return false;
  if (path === '/ws' || path.startsWith('/ws/')) return false;
  const lastSegment = path.slice(path.lastIndexOf('/') + 1);
  return !lastSegment.includes('.');
}

/**
 * Installs the central error handler and the 404 handler.
 * Internal errors are logged in full but answered with a generic message, never the real one.
 */
export function installErrorHandling(
  app: FastifyInstance,
  { spaFallback = false }: ErrorHandlingOptions = {},
): void {
  app.setErrorHandler((error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
    const { status, body } = classify(error);
    if (status >= 500) request.log.error({ err: error }, 'request failed');
    return reply.status(status).send(body);
  });

  app.setNotFoundHandler((request, reply) => {
    const isRead = request.method === 'GET' || request.method === 'HEAD';
    if (spaFallback && isRead && isClientRoute(request.url)) {
      return reply
        .status(200)
        .header('Cache-Control', 'no-cache')
        .type('text/html; charset=utf-8')
        .sendFile('index.html');
    }
    return reply.status(404).send(apiError('NOT_FOUND'));
  });
}
