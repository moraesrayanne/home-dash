import { describe, expect, it } from 'vitest';
import { PcMetricsSchema } from './pc.js';

const base = {
  cpu: { usagePercent: 38.2 },
  memory: { usedBytes: 9_000_000_000, totalBytes: 24_000_000_000 },
};

describe('PcMetricsSchema', () => {
  it('accepts a PC without GPU and without temperatures', () => {
    expect(PcMetricsSchema.parse(base)).toEqual(base);
  });

  it('accepts the full reading, CPU temperature included', () => {
    const full = {
      ...base,
      cpu: { usagePercent: 38.2, temperatureC: 62 },
      gpu: {
        usagePercent: 54,
        temperatureC: 71,
        vramUsedBytes: 1_000_000_000,
        vramTotalBytes: 6_000_000_000,
      },
    };
    expect(PcMetricsSchema.parse(full)).toEqual(full);
  });

  it('accepts a GPU that reports only some fields', () => {
    expect(PcMetricsSchema.safeParse({ ...base, gpu: { temperatureC: 50 } }).success).toBe(true);
  });

  it.each([
    ['usage above 100', { ...base, cpu: { usagePercent: 101 } }],
    ['missing memory', { cpu: base.cpu }],
    ['null instead of absent', { ...base, gpu: null }],
    ['negative VRAM', { ...base, gpu: { vramUsedBytes: -1 } }],
  ])('refuses %s', (_name, value) => {
    expect(PcMetricsSchema.safeParse(value).success).toBe(false);
  });
});
