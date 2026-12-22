import type { Position } from '@hd/shared';

/**
 * Closer than this it is the same place: the weather would be the same, and a reading that
 * wavers between two rounded positions does not make the card load again.
 */
export const SAME_PLACE_KM = 5;

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance (haversine). */
export function distanceKm(a: Position, b: Position): number {
  const h =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  // Rounding errors may push `h` slightly over 1 for opposite points of the globe.
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, h)));
}

export const isSamePlace = (a: Position, b: Position) => distanceKm(a, b) < SAME_PLACE_KM;
