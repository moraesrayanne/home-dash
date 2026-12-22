import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GPU_RETRY_MAX_MS,
  GPU_RETRY_MIN_MS,
  GPU_STALE_MS,
  GPU_TIMEOUT_MS,
  parseGpuLine,
  startGpuCollector,
} from './gpu.js';

const MIB = 1024 * 1024;

// Synthetic nvidia-smi output, in the format of --format=csv,noheader,nounits.
describe('parseGpuLine', () => {
  it('reads a full line and converts MiB to bytes', () => {
    expect(parseGpuLine('54, 71, 1331, 6144')).toEqual({
      usagePercent: 54,
      temperatureC: 71,
      vramUsedBytes: 1331 * MIB,
      vramTotalBytes: 6144 * MIB,
    });
  });

  it('accepts a trailing carriage return', () => {
    expect(parseGpuLine('0, 40, 0, 6144\r')?.vramTotalBytes).toBe(6144 * MIB);
  });

  it.each(['[N/A]', '[Not Supported]', '[Unknown Error]', '[GPU requires reset]', ''])(
    'leaves out a field reported as "%s"',
    (value) => {
      expect(parseGpuLine(`${value}, 71, 1331, 6144`)).toEqual({
        temperatureC: 71,
        vramUsedBytes: 1331 * MIB,
        vramTotalBytes: 6144 * MIB,
      });
    },
  );

  it.each([
    '',
    'No devices were found',
    'NVIDIA-SMI has failed because it could not communicate with the NVIDIA driver.',
    '[N/A], [N/A], [N/A], [N/A]',
    '54, 71',
  ])('returns nothing for "%s"', (line) => {
    expect(parseGpuLine(line)).toBeUndefined();
  });
});

class FakeProcess extends EventEmitter {
  pid: number | undefined = 1;
  stdout = new PassThrough();
  kill = vi.fn(() => true);

  async line(text: string) {
    this.stdout.write(`${text}\r\n`);
    await vi.advanceTimersByTimeAsync(0);
  }
}

describe('startGpuCollector', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = () => {
    const processes: FakeProcess[] = [];
    const onStatus = vi.fn();
    const spawnProcess = vi.fn(() => {
      const fake = new FakeProcess();
      processes.push(fake);
      return fake as unknown as ChildProcess;
    });
    const collector = startGpuCollector({ intervalMs: 1_000, onStatus, spawnProcess });
    const last = () => processes.at(-1) as FakeProcess;
    return { collector, spawnProcess, onStatus, last };
  };

  it('returns the latest line and drops it when it gets old', async () => {
    const { collector, last } = setup();
    expect(collector.read()).toBeUndefined();
    await last().line('10, 50, 100, 6144');
    await last().line('20, 51, 100, 6144');
    expect(collector.read()).toMatchObject({ usagePercent: 20, temperatureC: 51 });
    await vi.advanceTimersByTimeAsync(GPU_STALE_MS + 1);
    expect(collector.read()).toBeUndefined();
  });

  it('without nvidia-smi: no reading, one status, retries further and further apart', async () => {
    const { collector, spawnProcess, onStatus, last } = setup();
    const fail = () => {
      last().pid = undefined;
      last().emit('error', new Error('ENOENT'));
    };
    fail();
    await vi.advanceTimersByTimeAsync(GPU_RETRY_MIN_MS);
    expect(spawnProcess).toHaveBeenCalledTimes(2);
    fail();
    await vi.advanceTimersByTimeAsync(GPU_RETRY_MIN_MS);
    expect(spawnProcess).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(GPU_RETRY_MIN_MS);
    expect(spawnProcess).toHaveBeenCalledTimes(3);
    for (let i = 0; i < 10; i++) {
      fail();
      await vi.advanceTimersByTimeAsync(GPU_RETRY_MAX_MS);
    }
    expect(spawnProcess).toHaveBeenCalledTimes(13);
    expect(collector.read()).toBeUndefined();
    expect(onStatus.mock.calls).toEqual([[false]]);
  });

  it('kills a stuck process and starts another only after it has ended', async () => {
    const { collector, spawnProcess, last } = setup();
    await last().line('10, 50, 100, 6144');
    const stuck = last();
    await vi.advanceTimersByTimeAsync(GPU_TIMEOUT_MS);
    expect(stuck.kill).toHaveBeenCalledTimes(1);

    // The kill did not work: still one process, however long it takes.
    stuck.emit('error', new Error('kill EPERM'));
    await vi.advanceTimersByTimeAsync(GPU_RETRY_MAX_MS);
    expect(spawnProcess).toHaveBeenCalledTimes(1);

    stuck.emit('exit', null, 'SIGTERM');
    await vi.advanceTimersByTimeAsync(GPU_RETRY_MIN_MS);
    expect(spawnProcess).toHaveBeenCalledTimes(2);
    await last().line('30, 52, 100, 6144');
    expect(collector.read()?.usagePercent).toBe(30);
  });

  it('does not kill a process that keeps answering', async () => {
    const { last } = setup();
    for (let i = 0; i < 30; i++) {
      await last().line('10, 50, 100, 6144');
      await vi.advanceTimersByTimeAsync(1_000);
    }
    expect(last().kill).not.toHaveBeenCalled();
  });

  it('stop ends the process and does not restart it', async () => {
    const { collector, spawnProcess, last } = setup();
    collector.stop();
    expect(last().kill).toHaveBeenCalledTimes(1);
    last().emit('exit', null, 'SIGTERM');
    await vi.advanceTimersByTimeAsync(GPU_RETRY_MAX_MS);
    expect(spawnProcess).toHaveBeenCalledTimes(1);
  });
});
