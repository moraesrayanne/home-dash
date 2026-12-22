import { describe, expect, it } from 'vitest';
import { conditionFromWmo } from './wmo.js';

// Every code in the Open-Meteo documentation.
const TABLE = {
  clear: [0, 1],
  partly_cloudy: [2],
  cloudy: [3],
  fog: [45, 48],
  rain: [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82],
  snow: [71, 73, 75, 77, 85, 86],
  storm: [95, 96, 97, 99],
};
const known = Object.values(TABLE).flat();

describe('conditionFromWmo', () => {
  it.each(Object.entries(TABLE))('maps the codes of %s', (condition, codes) => {
    for (const code of codes) expect(conditionFromWmo(code), String(code)).toBe(condition);
  });

  it('has no condition for any other code', () => {
    for (let code = -1; code <= 120; code++)
      if (!known.includes(code)) expect(conditionFromWmo(code), String(code)).toBeUndefined();
  });
});
