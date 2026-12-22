import type { Agenda } from '@hd/shared';

/** Half-open interval `[from, to)` of instants. */
export interface TimeRange {
  from: Date;
  to: Date;
}

/** Where calendar events come from (Google Calendar, a fake...). Read-only in the MVP. */
export interface CalendarProvider {
  /**
   * Events that overlap `range`, sorted by start (an all-day event starts at the local midnight).
   * Empty list when there are none. A calendar that fails only makes the answer `partial`.
   */
  listEvents(range: TimeRange, signal?: AbortSignal): Promise<Agenda>;
}
