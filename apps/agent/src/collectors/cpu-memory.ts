import { freemem, totalmem } from 'node:os';
import type { PcMetrics } from '@hd/shared';
import { currentLoad, powerShellRelease } from 'systeminformation';

export const toPercent = (value: number): number =>
  Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;

/** CPU usage since the previous call. The first call returns the average since boot: discard it. */
export async function readCpu(): Promise<PcMetrics['cpu']> {
  const { currentLoad: usage } = await currentLoad();
  // The first call opens a PowerShell to map the cores and leaves it idle (about 80 MB). Close it;
  // later calls do not open another, and releasing without one open does nothing.
  await powerShellRelease();
  return { usagePercent: toPercent(usage) };
}

/**
 * `mem()` of systeminformation takes these same two numbers from `node:os`, but on Windows it also
 * runs a PowerShell query for the page file on every call (about 100 ms). We do not need that.
 */
export function readMemory(): PcMetrics['memory'] {
  const totalBytes = totalmem();
  return { usedBytes: totalBytes - freemem(), totalBytes };
}
