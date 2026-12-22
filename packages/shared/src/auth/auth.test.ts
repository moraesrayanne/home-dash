import { describe, expect, it } from 'vitest';
import { LoginRequestSchema } from './auth.js';

describe('LoginRequestSchema', () => {
  it('accepts a password with an optional device label', () => {
    expect(LoginRequestSchema.safeParse({ password: 'x' }).success).toBe(true);
    expect(LoginRequestSchema.parse({ password: 'x', deviceLabel: '  Tablet  ' }).deviceLabel).toBe(
      'Tablet',
    );
  });

  it('rejects an empty or huge password and a blank label', () => {
    expect(LoginRequestSchema.safeParse({ password: '' }).success).toBe(false);
    expect(LoginRequestSchema.safeParse({ password: 'x'.repeat(1025) }).success).toBe(false);
    expect(LoginRequestSchema.safeParse({ password: 'x', deviceLabel: '   ' }).success).toBe(false);
  });
});
