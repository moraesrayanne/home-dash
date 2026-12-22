import { z } from 'zod';

/** Stable, machine-readable error codes of the HTTP API. */
export const ErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'TOO_MANY_REQUESTS',
  'INTERNAL_ERROR',
]);

export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

/** One invalid field. Never carries the received value, so a secret cannot leak into a response. */
export const ErrorIssueSchema = z.object({
  /** Dotted path to the field, prefixed by where it came from (e.g. `body.name`). */
  path: z.string(),
  /** Zod issue code (e.g. `invalid_type`, `too_small`). */
  code: z.string(),
});

export type ErrorIssue = z.infer<typeof ErrorIssueSchema>;

/** The single error format of the API: every non-2xx response has this shape. */
export const ApiErrorSchema = z.object({
  error: z.object({
    code: ErrorCodeSchema,
    /** Text for the user, in pt-BR. */
    message: z.string(),
    issues: z.array(ErrorIssueSchema).optional(),
  }),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;

/** Default pt-BR message of each code. */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: 'Os dados enviados são inválidos.',
  BAD_REQUEST: 'Requisição inválida.',
  UNAUTHORIZED: 'Você precisa entrar para continuar.',
  FORBIDDEN: 'Você não tem permissão para fazer isso.',
  NOT_FOUND: 'Não encontramos o que você procurou.',
  CONFLICT: 'Esta ação conflita com o estado atual.',
  PAYLOAD_TOO_LARGE: 'O conteúdo enviado é grande demais.',
  UNSUPPORTED_MEDIA_TYPE: 'Tipo de conteúdo não suportado.',
  TOO_MANY_REQUESTS: 'Muitas requisições. Tente de novo em instantes.',
  INTERNAL_ERROR: 'Ocorreu um erro interno. Tente novamente mais tarde.',
};

/** HTTP status each code is sent with. */
export const ERROR_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_ERROR: 500,
};

/** Builds an error body with the default pt-BR message of the code. */
export function apiError(code: ErrorCode, issues?: ErrorIssue[], message?: string): ApiError {
  return {
    error: {
      code,
      message: message ?? ERROR_MESSAGES[code],
      ...(issues && issues.length > 0 ? { issues } : {}),
    },
  };
}
