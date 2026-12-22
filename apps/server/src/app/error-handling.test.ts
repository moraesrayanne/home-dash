import { ApiErrorSchema, CSRF_HEADER, CSRF_HEADER_VALUE } from '@hd/shared';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { withTestApp } from '../test/app.js';
import { AppError } from './errors.js';
import type { AppModule } from './types.js';

const demoModule: AppModule = (app) => {
  app.post('/api/demo', { schema: { body: z.object({ name: z.string().min(2) }) } }, (request) => ({
    hello: request.body.name,
  }));
  app.get('/api/boom', () => {
    throw new Error('database password is hunter2');
  });
  app.get('/api/teapot', () => {
    throw new AppError('CONFLICT', 'Já existe uma tarefa com esse nome.');
  });
};

const opts = { modules: [demoModule] };

// Every state-changing /api request must carry the CSRF header (app/security.ts).
const csrf = { [CSRF_HEADER]: CSRF_HEADER_VALUE };

describe('standard error format', () => {
  it('answers an invalid body with VALIDATION_ERROR in pt-BR, without echoing values', () =>
    withTestApp(async (app) => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/demo',
        headers: csrf,
        payload: { name: 'x' },
      });
      expect(res.statusCode).toBe(400);
      const body = ApiErrorSchema.parse(res.json());
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.message).toBe('Os dados enviados são inválidos.');
      expect(body.error.issues).toEqual([{ path: 'body.name', code: 'too_small' }]);
    }, opts));

  it('answers a missing body field with the path', () =>
    withTestApp(async (app) => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/demo',
        headers: csrf,
        payload: {},
      });
      expect(res.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(res.json()).error.issues).toEqual([
        { path: 'body.name', code: 'invalid_type' },
      ]);
    }, opts));

  it('answers malformed JSON with BAD_REQUEST', () =>
    withTestApp(async (app) => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/demo',
        headers: { ...csrf, 'content-type': 'application/json' },
        payload: '{oops',
      });
      expect(res.statusCode).toBe(400);
      expect(ApiErrorSchema.parse(res.json()).error.code).toBe('BAD_REQUEST');
    }, opts));

  it('answers an unknown route with NOT_FOUND', () =>
    withTestApp(async (app) => {
      const res = await app.inject({ method: 'GET', url: '/api/nope' });
      expect(res.statusCode).toBe(404);
      expect(ApiErrorSchema.parse(res.json()).error).toEqual({
        code: 'NOT_FOUND',
        message: 'Não encontramos o que você procurou.',
      });
    }));

  it('hides the detail of an internal error', () =>
    withTestApp(async (app) => {
      const res = await app.inject({ method: 'GET', url: '/api/boom' });
      expect(res.statusCode).toBe(500);
      expect(res.body).not.toContain('hunter2');
      expect(ApiErrorSchema.parse(res.json()).error.code).toBe('INTERNAL_ERROR');
    }, opts));

  it('turns a thrown AppError into its code and message', () =>
    withTestApp(async (app) => {
      const res = await app.inject({ method: 'GET', url: '/api/teapot' });
      expect(res.statusCode).toBe(409);
      expect(res.json()).toEqual({
        error: { code: 'CONFLICT', message: 'Já existe uma tarefa com esse nome.' },
      });
    }, opts));
});
