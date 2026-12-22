import { z } from 'zod';

const PercentSchema = z.number().min(0).max(100);
const BytesSchema = z.number().int().nonnegative();

/**
 * NVIDIA GPU reading. Each field is optional on its own: the driver may not report one of them.
 */
export const PcGpuMetricsSchema = z.object({
  usagePercent: PercentSchema.optional(),
  temperatureC: z.number().optional(),
  vramUsedBytes: BytesSchema.optional(),
  vramTotalBytes: BytesSchema.optional(),
});
export type PcGpuMetrics = z.infer<typeof PcGpuMetricsSchema>;

/**
 * One reading of the PC (RF-70), sent by the agent about once per second. A metric that could not
 * be read is absent, never zero or null. The time of the reading is the `ts` of the envelope.
 */
export const PcMetricsSchema = z.object({
  cpu: z.object({
    usagePercent: PercentSchema,
    temperatureC: z.number().optional(),
  }),
  memory: z.object({
    usedBytes: BytesSchema,
    totalBytes: BytesSchema.positive(),
  }),
  /** Absent when there is no NVIDIA GPU or its reading is stale. */
  gpu: PcGpuMetricsSchema.optional(),
});
export type PcMetrics = z.infer<typeof PcMetricsSchema>;
