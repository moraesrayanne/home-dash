import { PositionSchema, type Position } from '@hd/shared';

/**
 * What this device remembers, only in its own browser: the last rounded position, for when a
 * reading fails, or that the permission was refused, so that opening the panel does not ask
 * again. Never both: a refusal erases the position.
 */
export type LocationMemory = Position | 'denied' | null;

export const LOCATION_KEY = 'hd.device-location';

export function recallLocation(): LocationMemory {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(LOCATION_KEY) ?? 'null');
    // Anything else, such as the "1" of older versions, counts as nothing.
    return value === 'denied' ? value : (PositionSchema.safeParse(value).data ?? null);
  } catch {
    return null;
  }
}

export function rememberLocation(value: Position | 'denied'): void {
  try {
    localStorage.setItem(LOCATION_KEY, JSON.stringify(value));
  } catch {
    // Without storage it lasts until the page closes.
  }
}
