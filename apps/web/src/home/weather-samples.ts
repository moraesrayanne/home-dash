import type { Weather, WeatherCondition } from '@hd/shared';
import type { ClimaData } from './cards/index.js';

const HOUR_MS = 3_600_000;

type Sky = [condition: WeatherCondition, temperatureC: number];
type Sample = {
  isDay: boolean;
  maxC: number;
  minC: number;
  humidity: number;
  chance?: number;
  /** Six hours from the current one on. */
  hours: [Sky, Sky, Sky, Sky, Sky, Sky];
};

// Invented readings with the numbers of DS_08, to put the card side by side with the design.
const SAMPLES = {
  sol: {
    isDay: true,
    maxC: 28,
    minC: 18,
    humidity: 62,
    hours: [
      ['clear', 24],
      ['clear', 25],
      ['clear', 26],
      ['partly_cloudy', 27],
      ['partly_cloudy', 28],
      ['cloudy', 27],
    ],
  },
  parcial: {
    isDay: true,
    maxC: 26,
    minC: 17,
    humidity: 70,
    hours: [
      ['partly_cloudy', 22],
      ['partly_cloudy', 23],
      ['cloudy', 24],
      ['cloudy', 25],
      ['partly_cloudy', 26],
      ['clear', 25],
    ],
  },
  nublado: {
    isDay: true,
    maxC: 22,
    minC: 16,
    humidity: 78,
    hours: [
      ['cloudy', 19],
      ['cloudy', 19],
      ['cloudy', 20],
      ['cloudy', 21],
      ['cloudy', 21],
      ['cloudy', 20],
    ],
  },
  chuva: {
    isDay: true,
    maxC: 20,
    minC: 15,
    humidity: 88,
    chance: 80,
    hours: [
      ['rain', 18],
      ['rain', 18],
      ['rain', 17],
      ['rain', 17],
      ['cloudy', 18],
      ['cloudy', 19],
    ],
  },
  tempestade: {
    isDay: true,
    maxC: 23,
    minC: 17,
    humidity: 92,
    chance: 95,
    hours: [
      ['storm', 20],
      ['storm', 19],
      ['storm', 19],
      ['rain', 18],
      ['rain', 18],
      ['cloudy', 19],
    ],
  },
  neblina: {
    isDay: true,
    maxC: 22,
    minC: 14,
    humidity: 95,
    hours: [
      ['fog', 16],
      ['fog', 17],
      ['fog', 18],
      ['cloudy', 20],
      ['partly_cloudy', 22],
      ['clear', 23],
    ],
  },
  calor: {
    isDay: true,
    maxC: 38,
    minC: 24,
    humidity: 28,
    hours: [
      ['clear', 36],
      ['clear', 37],
      ['clear', 38],
      ['clear', 38],
      ['clear', 38],
      ['clear', 37],
    ],
  },
  noite: {
    isDay: false,
    maxC: 28,
    minC: 17,
    humidity: 68,
    hours: [
      ['clear', 19],
      ['clear', 18],
      ['clear', 18],
      ['clear', 17],
      ['clear', 17],
      ['clear', 17],
    ],
  },
  'noite-com-chuva': {
    isDay: false,
    maxC: 24,
    minC: 16,
    humidity: 90,
    chance: 70,
    hours: [
      ['rain', 17],
      ['rain', 17],
      ['rain', 16],
      ['rain', 16],
      ['cloudy', 16],
      ['clear', 16],
    ],
  },
  neve: {
    isDay: true,
    maxC: 1,
    minC: -6,
    humidity: 86,
    hours: [
      ['snow', -2],
      ['snow', -2],
      ['snow', -1],
      ['snow', 0],
      ['cloudy', 1],
      ['cloudy', 0],
    ],
  },
} satisfies Record<string, Sample>;

export type WeatherSampleName = keyof typeof SAMPLES;
export const WEATHER_SAMPLE_NAMES = Object.keys(SAMPLES) as WeatherSampleName[];

/** A synthetic reading made `ageMs` ago. For tests and for the previews of development. */
export function weatherSample(name: WeatherSampleName, now: number, ageMs = 0): Weather {
  const { isDay, maxC, minC, humidity, hours, ...rest }: Sample = SAMPLES[name];
  const readAt = now - ageMs;
  const first = Math.floor(readAt / HOUR_MS) * HOUR_MS;
  const [condition, temperatureC] = hours[0];
  return {
    updatedAt: new Date(readAt).toISOString(),
    current: { condition, temperatureC, feelsLikeC: temperatureC, isDay, humidity, windKmh: 8 },
    today: { maxC, minC, sunrise: null, sunset: null },
    hourly: Array.from({ length: 12 }, (_, i) => {
      const [sky, temperature] = hours[Math.min(i, hours.length - 1)]!;
      return {
        time: new Date(first + i * HOUR_MS).toISOString(),
        condition: sky,
        temperatureC: temperature,
        isDay,
        precipitationChance: rest.chance ?? 0,
      };
    }),
  };
}

export function climaSample(
  name: WeatherSampleName,
  now: number,
  {
    stale = false,
    simulated = false,
    ageMs = 0,
    placeName = 'Belo Horizonte',
  }: { stale?: boolean; simulated?: boolean; ageMs?: number; placeName?: string | null } = {},
): ClimaData {
  return {
    weather: weatherSample(name, now, ageMs),
    placeName: placeName ?? undefined,
    stale,
    simulated,
  };
}
