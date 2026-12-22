import type { WeatherCondition } from '@hd/shared';

/** WMO weather codes as published by Open-Meteo (https://open-meteo.com/en/docs). */
const CONDITION_OF: Readonly<Record<number, WeatherCondition>> = {
  0: 'clear',
  1: 'clear', // mainly clear
  2: 'partly_cloudy',
  3: 'cloudy', // overcast
  45: 'fog',
  48: 'fog', // depositing rime fog
  // Drizzle, freezing drizzle
  51: 'rain',
  53: 'rain',
  55: 'rain',
  56: 'rain',
  57: 'rain',
  // Rain, freezing rain
  61: 'rain',
  63: 'rain',
  65: 'rain',
  66: 'rain',
  67: 'rain',
  // Snowfall, snow grains
  71: 'snow',
  73: 'snow',
  75: 'snow',
  77: 'snow',
  // Rain showers
  80: 'rain',
  81: 'rain',
  82: 'rain',
  // Snow showers
  85: 'snow',
  86: 'snow',
  // Thunderstorm, with hail in 96 and 99
  95: 'storm',
  96: 'storm',
  97: 'storm',
  99: 'storm',
};

/** Undefined for a code outside the table. */
export const conditionFromWmo = (code: number): WeatherCondition | undefined => CONDITION_OF[code];
