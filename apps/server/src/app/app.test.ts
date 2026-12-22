import { HealthSchema } from '@hd/shared';
import { describe, expect, it } from 'vitest';
import { withTestApp } from '../test/app.js';

describe('server', () => {
  it('answers GET /api/health with the shared schema', () =>
    withTestApp(async (app) => {
      const res = await app.inject({ method: 'GET', url: '/api/health' });
      expect(res.statusCode).toBe(200);
      expect(HealthSchema.parse(res.json())).toEqual({ status: 'ok', version: '0.0.0-test' });
    }));

  it('returns 404 for an unknown route', () =>
    withTestApp(async (app) => {
      const res = await app.inject({ method: 'GET', url: '/api/nope' });
      expect(res.statusCode).toBe(404);
    }));
});
