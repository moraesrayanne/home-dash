import { describe, expect, it } from 'vitest';
import { distanceKm, isSamePlace, SAME_PLACE_KM } from './distance.js';

// Synthetic positions, on the equator: one degree there is about 111 km.
const at = (latitude: number, longitude: number) => ({ latitude, longitude });
describe('distanceKm', () => {
  it('measures along the surface of the globe', () => {
    expect(distanceKm(at(0, 0), at(0, 0))).toBe(0);
    expect(distanceKm(at(0, 0), at(0, 1))).toBeCloseTo(111.19, 1);
    expect(distanceKm(at(60, 0), at(60, 1))).toBeCloseTo(55.6, 1);
    expect(distanceKm(at(0, 0), at(0, 180))).toBeCloseTo(20015, 0);
  });

  it('is short across the 180th meridian', () => {
    expect(distanceKm(at(0, 179.99), at(0, -179.99))).toBeLessThan(SAME_PLACE_KM);
  });
});

describe('isSamePlace', () => {
  it('is any position closer than 5 km', () => {
    expect(isSamePlace(at(0, 0), at(0, 0))).toBe(true);
    expect(isSamePlace(at(0, 0), at(0, 0.04))).toBe(true); // 4.4 km
    expect(isSamePlace(at(0, 0), at(0, 0.05))).toBe(false); // 5.6 km
  });
});
