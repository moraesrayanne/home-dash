// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { activeTheme, isNight } from './active-theme.ts';

// America/Sao_Paulo is UTC-3 all year.
const at = (time: string) => new Date(`2026-12-22T${time}-03:00`);

describe('automatic night', () => {
  it.each([
    ['21:59:59', false],
    ['22:00:00', true],
    ['23:59:59', true],
    ['00:00:00', true],
    ['06:29:59', true],
    ['06:30:00', false],
    ['12:00:00', false],
  ])('%s: %s', (time, night) => {
    expect(isNight(at(time))).toBe(night);
  });

  it('uses "noite" only at night and only when it is on', () => {
    const on = { theme: 'floresta', autoNight: true } as const;
    expect(activeTheme(on, at('23:00:00'))).toBe('noite');
    expect(activeTheme(on, at('09:00:00'))).toBe('floresta');
    expect(activeTheme({ ...on, autoNight: false }, at('23:00:00'))).toBe('floresta');
  });
});
