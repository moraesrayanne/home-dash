import { describe, expect, it } from 'vitest';
import {
  ApiErrorSchema,
  ERROR_MESSAGES,
  ERROR_STATUS,
  ErrorCodeSchema,
  apiError,
} from './index.js';

describe('apiError', () => {
  it('uses the default pt-BR message and omits empty issues', () => {
    const body = apiError('NOT_FOUND');
    expect(body).toEqual({ error: { code: 'NOT_FOUND', message: ERROR_MESSAGES.NOT_FOUND } });
    expect(ApiErrorSchema.parse(body)).toEqual(body);
  });

  it('carries issues and a custom message', () => {
    const body = apiError(
      'VALIDATION_ERROR',
      [{ path: 'body.name', code: 'too_small' }],
      'Nome inválido.',
    );
    expect(body.error.issues).toHaveLength(1);
    expect(body.error.message).toBe('Nome inválido.');
  });

  it('has a message and a status for every code', () => {
    for (const code of ErrorCodeSchema.options) {
      expect(ERROR_MESSAGES[code].length).toBeGreaterThan(0);
      expect(ERROR_STATUS[code]).toBeGreaterThanOrEqual(400);
    }
  });
});
