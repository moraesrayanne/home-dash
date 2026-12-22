import type { AgentMessage, PcGpuMetrics, PcMetrics } from '@hd/shared';

export type MetricsMessage = Extract<AgentMessage, { type: 'agent.metrics' }>;

export interface SamplerOptions {
  intervalMs: number;
  readCpu: () => Promise<PcMetrics['cpu']>;
  readMemory: () => PcMetrics['memory'];
  readGpu: () => PcGpuMetrics | undefined;
  onSample: (message: MetricsMessage) => void;
  onError: (error: unknown) => void;
}

/** Emits one `agent.metrics` message per interval. Returns the function that stops it. */
export function startSampler(options: SamplerOptions): () => void {
  const { intervalMs, readCpu, readMemory, readGpu, onSample, onError } = options;
  let busy = false;
  let stopped = false;

  const run = async (emit: boolean) => {
    // A slow reading skips ticks instead of piling up.
    if (busy) return;
    busy = true;
    try {
      const cpu = await readCpu();
      if (!emit || stopped) return;
      const gpu = readGpu();
      const payload: PcMetrics = { cpu, memory: readMemory(), ...(gpu && { gpu }) };
      onSample({ type: 'agent.metrics', payload, ts: Date.now() });
    } catch (error) {
      onError(error);
    } finally {
      busy = false;
    }
  };

  // CPU usage is a difference between two readings: the first one only sets the baseline.
  void run(false);
  const timer = setInterval(() => void run(true), intervalMs);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
