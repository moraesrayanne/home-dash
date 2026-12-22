import { weatherLook, type Weather, type WeatherCondition, type WeatherLook } from '@hd/shared';

const HOUR_MS = 3_600_000;
const HOURS_SHOWN = 6;

const CONDITION_LABELS: Record<WeatherCondition, string> = {
  clear: 'Ensolarado',
  partly_cloudy: 'Parcialmente nublado',
  cloudy: 'Nublado',
  fog: 'Neblina',
  rain: 'Chuva',
  storm: 'Tempestade',
  snow: 'Neve',
};

type Reading = Parameters<typeof weatherLook>[0];

/** Text of a reading. The moon also covers a partly cloudy night, which is not a clear one. */
export function conditionLabel(reading: Reading): string {
  const look = weatherLook(reading);
  if (look === 'heat') return 'Calor intenso';
  if (look === 'night_rain') return 'Chuva à noite';
  if (look === 'night' && reading.condition === 'clear') return 'Noite limpa';
  return CONDITION_LABELS[reading.condition];
}

// Times of the weather follow the zone of the device, not America/Sao_Paulo like the rest of the
// panel: the forecast is of the place where the device is, also on a trip.
const twoDigits = (value: number) => String(value).padStart(2, '0');

/** "Atualizado às 08:10", with the day when it is not today. */
export function readingTime(updatedAt: string, now: number): string {
  const at = new Date(updatedAt);
  const time = `${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}`;
  if (at.toDateString() === new Date(now).toDateString()) return `Atualizado às ${time}`;
  return `Atualizado em ${twoDigits(at.getDate())}/${twoDigits(at.getMonth() + 1)}, ${time}`;
}

/** The reading no longer describes this moment, even if the server never said so (no connection). */
export function isOutdated(weather: Weather, stale: boolean, now: number): boolean {
  return stale || now - Date.parse(weather.updatedAt) >= HOUR_MS;
}

export type HourItem = {
  time: string;
  label: string;
  temperatureC: number;
  look: WeatherLook;
  condition: string;
};

/**
 * The hours to show, from the current one on; the ones already over are skipped. "Agora" repeats
 * the reading above it, unless that reading is old: then the forecast of this hour is closer.
 */
export function upcomingHours(weather: Weather, outdated: boolean, now: number): HourItem[] {
  return weather.hourly
    .filter((hour) => Date.parse(hour.time) + HOUR_MS > now)
    .slice(0, HOURS_SHOWN)
    .map((hour) => {
      const start = new Date(hour.time);
      const current = start.getTime() <= now;
      const reading = current && !outdated ? weather.current : hour;
      return {
        time: hour.time,
        label: current ? 'Agora' : `${twoDigits(start.getHours())}h`,
        temperatureC: reading.temperatureC,
        look: weatherLook(reading),
        condition: conditionLabel(reading),
      };
    });
}

const RAINY: readonly WeatherCondition[] = ['rain', 'storm'];

/** Chance of rain until the end of this hour, only while it rains; null when there is none to show. */
export function rainChance(weather: Weather, now: number): number | null {
  if (!RAINY.includes(weather.current.condition)) return null;
  // `precipitationChance` is about the hour that ends at `time`.
  return weather.hourly.find((hour) => Date.parse(hour.time) > now)?.precipitationChance ?? null;
}
