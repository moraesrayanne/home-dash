import type { Settings } from '@hd/shared';

export type Coordinates = { latitude: number; longitude: number };

/** A smaller move than this keeps the saved position: the weather would be the same. */
export const MIN_MOVE_KM = 5;

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;
const twoDecimals = (value: number) => Math.round(value * 100) / 100;

/** Two decimal places, about 1 km: enough for the weather, and not the exact address. */
export function roundCoordinates({ latitude, longitude }: Coordinates): Coordinates {
  return { latitude: twoDecimals(latitude), longitude: twoDecimals(longitude) };
}

/** Great-circle distance (haversine). */
export function distanceKm(a: Coordinates, b: Coordinates): number {
  const h =
    Math.sin(radians(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(radians(b.longitude - a.longitude) / 2) ** 2;
  // Rounding errors may push `h` slightly over 1 for opposite points of the globe.
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(Math.min(1, h)));
}

/** Whether the device is far enough from the position saved on the server to replace it. */
export function hasMoved(
  { latitude, longitude }: Settings['weather'],
  position: Coordinates,
): boolean {
  if (latitude === null || longitude === null) return true;
  return distanceKm({ latitude, longitude }, position) >= MIN_MOVE_KM;
}
