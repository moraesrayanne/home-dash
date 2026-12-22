import { z } from 'zod';

/**
 * State of one integration as the tablet sees it, in `snapshot` and in the `*.updated`
 * messages (docs/architecture.md, "Integracoes"). A failure never erases `data`:
 * the card keeps the last value and shows a warning.
 *
 * - `ok`: the last fetch worked and is recent.
 * - `stale`: showing the last known value; the fetch failed or the value is old.
 * - `error`: nothing to show yet and the fetch failed.
 */
export const INTEGRATION_STATUSES = ['ok', 'stale', 'error'] as const;
export const IntegrationStatusSchema = z.enum(INTEGRATION_STATUSES);
export type IntegrationStatus = z.infer<typeof IntegrationStatusSchema>;

/**
 * Short reason codes. Never the provider's own error text, which may carry response data.
 * Two of them come with `error` and no data although nothing failed: `not_configured` (a setting
 * is missing, such as the location) and `source_changed` (the old value was dropped because it
 * belonged to another source, such as the previous city, and the first fetch is on its way).
 */
export const INTEGRATION_CAUSES = [
  'timeout',
  'provider_error',
  'circuit_open',
  'expired',
  'not_configured',
  'source_changed',
] as const;
export const IntegrationCauseSchema = z.enum(INTEGRATION_CAUSES);
export type IntegrationCause = z.infer<typeof IntegrationCauseSchema>;

export const IntegrationStateSchema = z.object({
  status: IntegrationStatusSchema,
  /** Epoch milliseconds of the last successful fetch; null when there never was one. */
  fetchedAt: z.number().int().nonnegative().nullable(),
  data: z.unknown(),
  cause: IntegrationCauseSchema.optional(),
});
export type IntegrationState<T = unknown> = Omit<z.infer<typeof IntegrationStateSchema>, 'data'> & {
  data: T | null;
};
