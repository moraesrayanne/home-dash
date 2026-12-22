import { describe, expect, it } from 'vitest';
import { HealthSchema } from './index.js';

describe('HealthSchema', () => {
  it('accepts a valid payload', () => {
    expect(HealthSchema.parse({ status: 'ok', version: '0.0.0' })).toEqual({
      status: 'ok',
      version: '0.0.0',
    });
  });

  it('rejects an unknown status', () => {
    expect(HealthSchema.safeParse({ status: 'down', version: '0.0.0' }).success).toBe(false);
  });
});
