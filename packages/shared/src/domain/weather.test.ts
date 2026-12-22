import { describe, expect, it } from 'vitest';
import { HEAT_FROM_C, WEATHER_CONDITIONS, weatherLook, type WeatherLook } from './weather.js';

describe('weatherLook', () => {
  it.each(WEATHER_CONDITIONS)('keeps %s on a mild day', (condition) => {
    expect(weatherLook({ condition, isDay: true, temperatureC: 22 })).toBe(condition);
  });

  it.each<[(typeof WEATHER_CONDITIONS)[number], WeatherLook]>([
    ['clear', 'night'],
    ['partly_cloudy', 'night'],
    ['cloudy', 'cloudy'],
    ['fog', 'fog'],
    ['rain', 'night_rain'],
    ['storm', 'storm'],
    ['snow', 'snow'],
  ])('shows %s at night as %s, even when hot', (condition, look) => {
    for (const temperatureC of [15, HEAT_FROM_C + 3])
      expect(weatherLook({ condition, isDay: false, temperatureC })).toBe(look);
  });

  it('is heat only on a dry day from the limit on', () => {
    const at = (condition: (typeof WEATHER_CONDITIONS)[number], temperatureC: number) =>
      weatherLook({ condition, isDay: true, temperatureC });
    expect(at('clear', HEAT_FROM_C)).toBe('heat');
    expect(at('cloudy', HEAT_FROM_C)).toBe('heat');
    expect(at('clear', HEAT_FROM_C - 0.1)).toBe('clear');
    expect(at('rain', HEAT_FROM_C)).toBe('rain');
    expect(at('storm', HEAT_FROM_C)).toBe('storm');
  });
});
