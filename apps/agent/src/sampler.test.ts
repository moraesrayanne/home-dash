import { AgentMessageSchema, type PcMetrics } from '@hd/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startSampler } from './sampler.js';

const memory = { usedBytes: 9_000, totalBytes: 24_000 };
const gpu = { usagePercent: 54, temperatureC: 71 };

describe('startSampler', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = (
    readCpu: () => Promise<PcMetrics['cpu']>,
    readGpu: () => PcMetrics['gpu'] = () => undefined,
  ) => {
    const onSample = vi.fn();
    const onError = vi.fn();
    const stop = startSampler({
      intervalMs: 1_000,
      readCpu,
      readMemory: () => memory,
      readGpu,
      onSample,
      onError,
    });
    return { onSample, onError, stop };
  };

  it('discards the baseline and then emits one valid message per second', async () => {
    let usage = 90;
    const { onSample, stop } = setup(
      () => Promise.resolve({ usagePercent: usage++ }),
      () => gpu,
    );
    await vi.advanceTimersByTimeAsync(3_000);
    expect(onSample).toHaveBeenCalledTimes(3);
    const first: unknown = onSample.mock.calls[0]?.[0];
    expect(first).toMatchObject({ payload: { cpu: { usagePercent: 91 }, memory, gpu } });
    expect(AgentMessageSchema.safeParse(first).success).toBe(true);
    stop();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(onSample).toHaveBeenCalledTimes(3);
  });

  it('leaves the gpu key out without a GPU reading', async () => {
    const { onSample } = setup(() => Promise.resolve({ usagePercent: 1 }));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(onSample.mock.calls[0]?.[0].payload).toStrictEqual({ cpu: { usagePercent: 1 }, memory });
  });

  it('does not pile up slow readings', async () => {
    const readCpu = vi.fn(
      () =>
        new Promise<PcMetrics['cpu']>((resolve) =>
          setTimeout(() => resolve({ usagePercent: 1 }), 2_500),
        ),
    );
    setup(readCpu);
    await vi.advanceTimersByTimeAsync(2_400);
    expect(readCpu).toHaveBeenCalledTimes(1);
  });

  it('reports a failed reading and keeps going', async () => {
    const readCpu = vi
      .fn<() => Promise<PcMetrics['cpu']>>()
      .mockResolvedValue({ usagePercent: 1 })
      .mockResolvedValueOnce({ usagePercent: 1 })
      .mockRejectedValueOnce(new Error('boom'));
    const { onSample, onError } = setup(readCpu);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onSample).toHaveBeenCalledTimes(1);
  });
});
