const HOUR = 3600;

/** Synthetic Open-Meteo answer: 48 hours from the local midnight, the temperature is the index. */
export function openMeteoResponse(now: Date, utcOffsetHours = -3) {
  const offset = utcOffsetHours * HOUR;
  const nowS = Math.floor(now.getTime() / 1000);
  const midnight = Math.floor((nowS + offset) / 86_400) * 86_400 - offset;
  const hours = Array.from({ length: 48 }, (_, i) => i);
  return {
    utc_offset_seconds: offset,
    current: {
      time: Math.floor(nowS / 900) * 900,
      interval: 900,
      temperature_2m: 21.4,
      apparent_temperature: 22.1,
      relative_humidity_2m: 64,
      wind_speed_10m: 7.5,
      weather_code: 2,
      is_day: 1,
    },
    hourly: {
      time: hours.map((i) => midnight + i * HOUR),
      temperature_2m: hours as number[],
      weather_code: hours.map(() => 61),
      is_day: hours.map((i) => (i % 24 >= 6 && i % 24 < 18 ? 1 : 0)),
      precipitation_probability: hours.map((i) => i * 2) as Array<number | null>,
    },
    daily: {
      time: [midnight, midnight + 24 * HOUR],
      temperature_2m_max: [28, 30],
      temperature_2m_min: [17, 18],
      sunrise: [midnight + 6 * HOUR, midnight + 30 * HOUR] as Array<number | null>,
      sunset: [midnight + 18 * HOUR, midnight + 42 * HOUR] as Array<number | null>,
    },
  };
}
