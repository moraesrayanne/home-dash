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

/**
 * Installs the central error handler and the 404 handler.
 * Internal errors are logged in full but answered with a generic message, never the real one.
 */
export function installErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
    const { status, body } = classify(error);
    if (status >= 500) request.log.error({ err: error }, 'request failed');
    return reply.status(status).send(body);
  });

  app.setNotFoundHandler((_request, reply) => reply.status(404).send(apiError('NOT_FOUND')));
}
