import { ERROR_STATUS, type ErrorCode, type ErrorIssue } from '@hd/shared';

/**
 * Error a route or service can throw to answer with a specific code.
 * The central handler turns it into the standard error body.
 */
export class AppError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message?: string,
    readonly issues?: ErrorIssue[],
  ) {
    super(message ?? code);
    this.name = 'AppError';
    this.status = ERROR_STATUS[code];
  }
}
