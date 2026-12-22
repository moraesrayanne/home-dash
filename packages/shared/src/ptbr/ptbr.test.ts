import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatNumber,
  formatRelativeMinutes,
  formatTime,
  formatWeekday,
  addDays,
  getDayKey,
  getDayStart,
  getGreeting,
  getZonedParts,
} from '../index.js';

// Sao Paulo is UTC-3 all year today (no DST since 2019).
const at = (iso: string) => new Date(iso);

describe('time zone independence', () => {
  it('uses America/Sao_Paulo regardless of the instant offset', () => {
    // 02:30 UTC is 23:30 of the previous day in Sao Paulo.
    expect(formatTime(at('2026-12-23T02:30:00Z'))).toBe('23:30');
    expect(getDayKey(at('2026-12-23T02:30:00Z'))).toBe('2026-12-22');
  });

  it('accepts timestamps in milliseconds', () => {
    expect(formatTime(at('2026-12-22T15:05:00Z').getTime())).toBe('12:05');
  });

  it('rejects invalid dates', () => {
    expect(() => formatTime(new Date('nope'))).toThrow(RangeError);
  });
});

describe('day rollover', () => {
  it('rolls the day at local midnight, not UTC midnight', () => {
    expect(getDayKey(at('2026-12-22T02:59:59Z'))).toBe('2026-12-21');
    expect(getDayKey(at('2026-12-22T03:00:00Z'))).toBe('2026-12-22');
  });

  it('rolls the year', () => {
    expect(getDayKey(at('2027-01-01T02:59:00Z'))).toBe('2026-12-31');
    expect(getDayKey(at('2027-01-01T03:00:00Z'))).toBe('2027-01-01');
  });

  it('shows 00:00 and never 24:00', () => {
    expect(formatTime(at('2026-12-22T03:00:00Z'))).toBe('00:00');
    expect(getZonedParts(at('2026-12-22T03:00:00Z')).hour).toBe(0);
  });
});

describe('day arithmetic', () => {
  it('moves day keys across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('starts a day at the local midnight, also when there was DST', () => {
    expect(getDayStart('2026-12-22').toISOString()).toBe('2026-12-22T03:00:00.000Z');
    expect(getDayStart('2018-12-22').toISOString()).toBe('2018-12-22T02:00:00.000Z');
  });
});

describe('daylight saving time', () => {
  // Brazil has no DST today, but historic dates must still resolve correctly:
  // DST was in force in January 2018 (UTC-2) and ended in February 2019.
  it('applies the historic offset when DST existed', () => {
    expect(formatTime(at('2018-01-15T12:00:00Z'))).toBe('10:00');
  });

  it('uses the standard offset after DST was abolished', () => {
    expect(formatTime(at('2019-12-15T12:00:00Z'))).toBe('09:00');
    expect(formatTime(at('2026-01-15T12:00:00Z'))).toBe('09:00');
  });

  it('keeps day boundaries correct across the DST end', () => {
    // DST ended 2019-02-16 23:59 local (UTC-2 -> UTC-3).
    expect(getDayKey(at('2019-02-17T01:59:00Z'))).toBe('2019-02-16');
    expect(getDayKey(at('2019-02-17T02:00:00Z'))).toBe('2019-02-16');
    expect(getDayKey(at('2019-02-17T03:00:00Z'))).toBe('2019-02-17');
  });
});

describe('date and time formatting', () => {
  it('formats time with optional seconds', () => {
    expect(formatTime(at('2026-12-22T12:05:09Z'))).toBe('09:05');
    expect(formatTime(at('2026-12-22T12:05:09Z'), { seconds: true })).toBe('09:05:09');
  });

  it('formats weekday and date in Portuguese', () => {
    const d = at('2026-12-22T15:00:00Z');
    expect(formatWeekday(d)).toBe('terça-feira');
    expect(formatDate(d)).toBe('22 de dezembro');
    expect(formatDate(d, { year: true })).toBe('22 de dezembro de 2026');
  });

  it('uses the local weekday near midnight', () => {
    // Tuesday 2026-12-22 23:30 local is Wednesday in UTC.
    expect(formatWeekday(at('2026-12-23T02:30:00Z'))).toBe('terça-feira');
  });
});

describe('getGreeting', () => {
  const local = (hhmm: string) => at(`2026-12-22T${hhmm}:00-03:00`);

  it('changes between 04:59 and 05:00', () => {
    expect(getGreeting(local('04:59'))).toBe('Boa noite');
    expect(getGreeting(local('05:00'))).toBe('Bom dia');
  });

  it('changes between 11:59 and 12:00', () => {
    expect(getGreeting(local('11:59'))).toBe('Bom dia');
    expect(getGreeting(local('12:00'))).toBe('Boa tarde');
  });

  it('changes between 17:59 and 18:00', () => {
    expect(getGreeting(local('17:59'))).toBe('Boa tarde');
    expect(getGreeting(local('18:00'))).toBe('Boa noite');
  });

  it('keeps "Boa noite" across midnight', () => {
    expect(getGreeting(local('23:59'))).toBe('Boa noite');
    expect(getGreeting(local('00:00'))).toBe('Boa noite');
  });

  it('does not depend on UTC', () => {
    // 20:59 UTC is 17:59 in Sao Paulo.
    expect(getGreeting(at('2026-12-22T20:59:00Z'))).toBe('Boa tarde');
    expect(getGreeting(at('2026-12-22T21:00:00Z'))).toBe('Boa noite');
  });
});

describe('formatRelativeMinutes', () => {
  const now = at('2026-12-22T12:00:00Z');
  const plus = (ms: number) => new Date(now.getTime() + ms);

  it('says "agora" under half a minute', () => {
    expect(formatRelativeMinutes(plus(29_000), now)).toBe('agora');
    expect(formatRelativeMinutes(plus(0), now)).toBe('agora');
  });

  it('rounds to the nearest minute', () => {
    expect(formatRelativeMinutes(plus(30_000), now)).toBe('daqui a 1 min');
    expect(formatRelativeMinutes(plus(5 * 60_000 + 29_000), now)).toBe('daqui a 5 min');
    expect(formatRelativeMinutes(plus(5 * 60_000 + 30_000), now)).toBe('daqui a 6 min');
  });

  it('switches to hours', () => {
    expect(formatRelativeMinutes(plus(59 * 60_000), now)).toBe('daqui a 59 min');
    expect(formatRelativeMinutes(plus(60 * 60_000), now)).toBe('daqui a 1 h');
    expect(formatRelativeMinutes(plus(65 * 60_000), now)).toBe('daqui a 1 h 5 min');
  });

  it('handles the past', () => {
    expect(formatRelativeMinutes(plus(-10 * 60_000), now)).toBe('há 10 min');
  });
});

describe('formatNumber', () => {
  it('uses comma decimals and dot thousands', () => {
    expect(formatNumber(21.5, { decimals: 1 })).toBe('21,5');
    expect(formatNumber(1234.5, { decimals: 1 })).toBe('1.234,5');
    expect(formatNumber(1234567)).toBe('1.234.567');
  });

  it('pads fixed decimals', () => {
    expect(formatNumber(3, { decimals: 2 })).toBe('3,00');
  });

  it('rounds half away from zero', () => {
    expect(formatNumber(2.5)).toBe('3');
    expect(formatNumber(21.55, { decimals: 1 })).toBe('21,6');
    expect(formatNumber(-2.5)).toBe('-3');
  });

  it('never shows negative zero', () => {
    expect(formatNumber(-0.04, { decimals: 1 })).toBe('0,0');
    expect(formatNumber(-0)).toBe('0');
  });

  it('appends units', () => {
    expect(formatNumber(21.5, { decimals: 1, unit: '°C' })).toBe('21,5\u00a0°C');
    expect(formatNumber(50, { unit: '%' })).toBe('50%');
    expect(formatNumber(12, { unit: 'km/h' })).toBe('12\u00a0km/h');
  });

  it('rejects non-finite values', () => {
    expect(() => formatNumber(Number.NaN)).toThrow(RangeError);
    expect(() => formatNumber(Infinity)).toThrow(RangeError);
  });
});
