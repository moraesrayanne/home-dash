import type { CalendarEvent } from '@hd/shared';

/** Half-open interval `[from, to)` of instants. */
export interface TimeRange {
  from: Date;
  to: Date;
}

/** Where calendar events come from (Google Calendar, a fake...). Read-only in the MVP. */
export interface CalendarProvider {
  /** Events that overlap `range`, sorted by start. Empty array when there are none. */
  listEvents(range: TimeRange): Promise<CalendarEvent[]>;
}
