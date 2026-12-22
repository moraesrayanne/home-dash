import { spawn, type ChildProcess } from 'node:child_process';
import { createInterface } from 'node:readline';
import type { PcGpuMetrics } from '@hd/shared';

const BYTES_PER_MIB = 1024 * 1024;

/** Order of the fields in each CSV line. */
const QUERY = 'utilization.gpu,temperature.gpu,memory.used,memory.total';

/** A reading older than this is not reported any more. */
export const GPU_STALE_MS = 3_000;
/** Silence after which nvidia-smi is considered stuck and is killed. */
export const GPU_TIMEOUT_MS = 10_000;
export const GPU_RETRY_MIN_MS = 5_000;
export const GPU_RETRY_MAX_MS = 5 * 60_000;

/**
 * Parses one line of `--format=csv,noheader,nounits` output. A field the driver does not report
 * (`[N/A]`, `[Not Supported]`) is left out; returns undefined when the line has no usable field.
 */
export function parseGpuLine(line: string): PcGpuMetrics | undefined {
  const fields = line.split(',').map((field) => field.trim());
  if (fields.length !== 4) return undefined;
  const [usage, temperature, used, total] = fields.map((field) =>
    /^-?\d+(\.\d+)?$/.test(field) ? Number(field) : undefined,
  );

  const metrics: PcGpuMetrics = {};
  if (usage !== undefined && usage >= 0 && usage <= 100) metrics.usagePercent = usage;
  if (temperature !== undefined) metrics.temperatureC = temperature;
  if (used !== undefined && used >= 0) metrics.vramUsedBytes = Math.round(used * BYTES_PER_MIB);
  if (total !== undefined && total >= 0) metrics.vramTotalBytes = Math.round(total * BYTES_PER_MIB);
  return Object.keys(metrics).length > 0 ? metrics : undefined;
}

const spawnNvidiaSmi = (intervalMs: number): ChildProcess =>
  spawn(
    'nvidia-smi',
    [
      '--id=0',
      `--query-gpu=${QUERY}`,
      '--format=csv,noheader,nounits',
      `--loop-ms=${String(intervalMs)}`,
    ],
    { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true },
  );

export interface GpuCollector {
  /** Latest reading, or undefined without a recent one. Never waits for nvidia-smi. */
  read(): PcGpuMetrics | undefined;
  stop(): void;
}

export interface GpuCollectorOptions {
  intervalMs: number;
  onStatus?: (available: boolean) => void;
  spawnProcess?: (intervalMs: number) => ChildProcess;
}

/**
 * Keeps one nvidia-smi running in loop mode: starting a process per reading costs far more CPU.
 * There is never a second process, because a new one starts only after the previous one has ended.
 */
export function startGpuCollector({
  intervalMs,
  onStatus,
  spawnProcess = spawnNvidiaSmi,
}: GpuCollectorOptions): GpuCollector {
  let latest: { metrics: PcGpuMetrics; at: number } | undefined;
  let available: boolean | undefined;
  let retryMs = GPU_RETRY_MIN_MS;
  let retryTimer: NodeJS.Timeout | undefined;
  let child: ChildProcess | undefined;
  let stopped = false;

  const setAvailable = (value: boolean) => {
    if (stopped || available === value) return;
    available = value;
    onStatus?.(value);
  };

  const start = () => {
    const current = spawnProcess(intervalMs);
    child = current;
    let ended = false;
    const watchdog = setTimeout(() => {
      setAvailable(false);
      current.kill();
    }, GPU_TIMEOUT_MS);

    const end = () => {
      if (ended) return;
      ended = true;
      clearTimeout(watchdog);
      child = undefined;
      if (stopped) return;
      setAvailable(false);
      retryTimer = setTimeout(start, retryMs);
      retryMs = Math.min(retryMs * 2, GPU_RETRY_MAX_MS);
    };

    if (current.stdout) {
      createInterface({ input: current.stdout }).on('line', (line) => {
        const metrics = parseGpuLine(line);
        if (!metrics || ended) return;
        latest = { metrics, at: performance.now() };
        retryMs = GPU_RETRY_MIN_MS;
        watchdog.refresh();
        setAvailable(true);
      });
    }
    current.once('exit', end);
    // Without nvidia-smi (no NVIDIA driver) there is only 'error'. A failed kill() also emits it,
    // but then the process is still alive (it has a pid) and must not be replaced.
    current.on('error', () => {
      if (current.pid === undefined) end();
    });
  };

  start();

  return {
    read: () =>
      latest && performance.now() - latest.at <= GPU_STALE_MS ? latest.metrics : undefined,
    stop: () => {
      stopped = true;
      clearTimeout(retryTimer);
      child?.kill();
    },
  };
}
