import { describe, expect, it } from 'vitest';
import { roundPosition, WeatherRequestSchema } from './request.js';

describe('roundPosition', () => {
  it('keeps two decimal places', () => {
    expect(roundPosition({ latitude: 0.1251, longitude: -20.5678 })).toEqual({
      latitude: 0.13,
      longitude: -20.57,
    });
  });

  it('has a single zero', () => {
    const { latitude } = roundPosition({ latitude: -0.001, longitude: 0 });
    expect(Object.is(latitude, 0)).toBe(true);
  });
});

describe('WeatherRequestSchema', () => {
  it.each([null, { latitude: 0, longitude: -20 }, { latitude: 90, longitude: 180 }])(
    'accepts %j',
    (position) => expect(WeatherRequestSchema.safeParse({ position }).success).toBe(true),
  );

  it.each([
    {},
    { position: { latitude: 1 } },
    { position: { latitude: 91, longitude: 0 } },
    { position: { latitude: 0, longitude: -181 } },
    { position: { latitude: '1', longitude: 0 } },
    { position: null, city: 'x' },
  ])('refuses %j', (body) => expect(WeatherRequestSchema.safeParse(body).success).toBe(false));
});
