/**
 * Initial polling intervals (docs/architecture.md, "Integracoes"). They are proposals:
 * the composition root may override them from settings.
 */
export const INTEGRATION_INTERVALS_MS = {
  calendar: 5 * 60_000,
  tasks: 2 * 60_000,
  weather: 15 * 60_000,
  /** Only while the Home screen is visible. */
  player: 3_000,
  /** Only while the House screen is open. */
  device: 10_000,
} as const;
