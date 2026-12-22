import { eventBounds, type CalendarEvent } from '@hd/shared';
import type { TimeRange } from './ports.js';

/** Keeps what overlaps the range, sorted by start; what lasts longer comes first in a tie. */
export function selectEvents(events: readonly CalendarEvent[], range: TimeRange): CalendarEvent[] {
  const from = range.from.getTime();
  const to = range.to.getTime();
  return events
    .map((event) => ({ event, ...eventBounds(event) }))
    .filter(({ start, end }) => start < to && end > from)
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .map(({ event }) => event);
}
