import { z } from 'zod';
import { getDayStart } from '../ptbr/index.js';

/** Which calendar an event is in: what the card needs to draw its colour bar and label. */
export const EventCalendarSchema = z.object({
  name: z.string().min(1),
  /** Colour chosen in Google Calendar, `#rrggbb`. */
  color: z.string().regex(/^#[0-9a-f]{6}$/),
});
export type EventCalendar = z.infer<typeof EventCalendarSchema>;

/**
 * One calendar entry. Timed events carry UTC instants (ISO 8601 with offset);
 * all-day events carry plain dates (`YYYY-MM-DD`, end exclusive) so no time zone shifts them.
 */
const base = {
  /** Opaque: only for telling events apart. Stable between updates. */
  id: z.string().min(1),
  title: z.string().min(1),
  /** Short text: the place, or the name of the meeting service ("Google Meet"). Never a link. */
  location: z.string().min(1).optional(),
  calendar: EventCalendarSchema,
};

const IsoInstant = z.iso.datetime({ offset: true });
const IsoDate = z.iso.date();

export const CalendarEventSchema = z.discriminatedUnion('allDay', [
  z.object({ ...base, allDay: z.literal(false), start: IsoInstant, end: IsoInstant }),
  z.object({ ...base, allDay: z.literal(true), start: IsoDate, end: IsoDate }),
]);

export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

export const AgendaSchema = z.object({
  /** Sorted by start: from 14 days ago to 7 days ahead, today included. */
  events: z.array(CalendarEventSchema),
  /** Some calendar could not be read this time: its events are missing from the list. */
  partial: z.boolean(),
});
export type Agenda = z.infer<typeof AgendaSchema>;

/**
 * When an event starts and ends (exclusive), in epoch milliseconds. An all-day event goes from
 * midnight to midnight in America/Sao_Paulo.
 */
export function eventBounds(event: Pick<CalendarEvent, 'allDay' | 'start' | 'end'>): {
  start: number;
  end: number;
} {
  const at = (value: string) =>
    event.allDay ? getDayStart(value).getTime() : new Date(value).getTime();
  return { start: at(event.start), end: at(event.end) };
}
