import { z } from 'zod';

/** Response of `GET /api/health`, shared by the server (producer) and the web app (consumer). */
export const HealthSchema = z.object({
  status: z.literal('ok'),
  version: z.string(),
});

export type Health = z.infer<typeof HealthSchema>;
