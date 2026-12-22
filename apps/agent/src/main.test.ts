import { HealthSchema } from '@hd/shared';
import { describe, expect, it } from 'vitest';

describe('agent', () => {
  it('imports the shared schema', () => {
    expect(HealthSchema.safeParse({ status: 'ok', version: '0.0.0' }).success).toBe(true);
  });
});
