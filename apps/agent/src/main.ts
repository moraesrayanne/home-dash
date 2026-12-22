import { readCpu, readMemory } from './collectors/cpu-memory.js';
import { startGpuCollector } from './collectors/gpu.js';
import { startSampler } from './sampler.js';

const SAMPLE_INTERVAL_MS = 1_000;

const gpu = startGpuCollector({
  intervalMs: SAMPLE_INTERVAL_MS,
  onStatus: (available) => {
    console.error(available ? 'gpu: reading' : 'gpu: no reading from nvidia-smi');
  },
});

// Prints each message, one JSON per line, until the WebSocket link arrives in E14-03.
const stopSampler = startSampler({
  intervalMs: SAMPLE_INTERVAL_MS,
  readCpu,
  readMemory,
  readGpu: gpu.read,
  onSample: (message) => {
    console.log(JSON.stringify(message));
  },
  onError: (error) => {
    console.error('sample failed:', error instanceof Error ? error.message : 'unknown error');
  },
});

const shutdown = () => {
  stopSampler();
  gpu.stop();
};
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
