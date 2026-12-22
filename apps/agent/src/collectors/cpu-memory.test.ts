import { describe, expect, it } from 'vitest';
import { readMemory, toPercent } from './cpu-memory.js';

describe('cpu and memory', () => {
  it('keeps percentages between 0 and 100 with one decimal', () => {
    expect(toPercent(38.2461)).toBe(38.2);
    expect(toPercent(-0.01)).toBe(0);
    expect(toPercent(100.0001)).toBe(100);
  });

  it('reads used memory within the total', () => {
    const { usedBytes, totalBytes } = readMemory();
    expect(usedBytes).toBeGreaterThan(0);
    expect(usedBytes).toBeLessThanOrEqual(totalBytes);
  });
});
