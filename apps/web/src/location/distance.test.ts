import { describe, expect, it } from 'vitest';
import { distanceKm, hasMoved, MIN_MOVE_KM, roundCoordinates } from './distance.js';

// Synthetic positions, on the equator: one degree there is about 111 km.
const at = (latitude: number, longitude: number) => ({ latitude, longitude });
const saved = (latitude: number | null, longitude: number | null) => ({
  city: null,
  latitude,
  longitude,
});

describe('roundCoordinates', () => {
  it('keeps two decimal places and nothing else of the reading', () => {
    const reading = { ...at(10.12345, -20.98765), accuracy: 12, altitude: 3 };
    expect(roundCoordinates(reading)).toEqual(at(10.12, -20.99));
  });
});

describe('distanceKm', () => {
  it('measures along the surface of the globe', () => {
    expect(distanceKm(at(0, 0), at(0, 0))).toBe(0);
    expect(distanceKm(at(0, 0), at(0, 1))).toBeCloseTo(111.19, 1);
    expect(distanceKm(at(60, 0), at(60, 1))).toBeCloseTo(55.6, 1);
    expect(distanceKm(at(0, 0), at(0, 180))).toBeCloseTo(20015, 0);
  });

  it('is short across the 180th meridian', () => {
    expect(distanceKm(at(0, 179.99), at(0, -179.99))).toBeLessThan(MIN_MOVE_KM);
  });
});

describe('hasMoved', () => {
  it('is true while no position is saved', () => {
    expect(hasMoved(saved(null, null), at(0, 0))).toBe(true);
  });

  it('takes 0 as a saved position, not as a missing one', () => {
    expect(hasMoved(saved(0, 0), at(0, 0))).toBe(false);
  });

  it('ignores a move of less than 5 km', () => {
    expect(hasMoved(saved(0, 0), at(0, 0.04))).toBe(false); // 4.4 km
    expect(hasMoved(saved(0, 0), at(0, 0.05))).toBe(true); // 5.6 km
  });
});
