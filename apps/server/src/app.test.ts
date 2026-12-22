import { HealthSchema } from '@hd/shared';
import { describe, expect, it } from 'vitest';
import { buildApp } from './app.js';

describe('server', () => {
  it('imports the shared schema and answers GET /api/health with it', async () => {
    const app = await buildApp({ version: '1.2.3' });
    const res = await app.inject({ method: 'GET', url: '/api/health' });
    expect(res.statusCode).toBe(200);
    expect(HealthSchema.parse(res.json())).toEqual({ status: 'ok', version: '1.2.3' });
    await app.close();
  });
});
