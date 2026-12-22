import { getZonedParts, type AppearanceSettings, type DateInput, type Theme } from '@hd/shared';

const START = 22 * 60;
const END = 6 * 60 + 30;

/** From 22:00 to 06:30 in the time of the panel (America/Sao_Paulo), not of the device. */
export function isNight(now: DateInput): boolean {
  const { hour, minute } = getZonedParts(now);
  const minutes = hour * 60 + minute;
  return minutes >= START || minutes < END;
}

/** The theme on the screen now: the chosen one, or "noite" while the automatic night is on. */
export function activeTheme({ theme, autoNight }: AppearanceSettings, now: DateInput): Theme {
  return autoNight && isNight(now) ? 'noite' : theme;
}
