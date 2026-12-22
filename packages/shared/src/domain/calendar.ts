import { z } from 'zod';

/**
 * One calendar entry. Timed events carry UTC instants (ISO 8601 with offset);
 * all-day events carry plain dates (`YYYY-MM-DD`, end exclusive) so no time zone shifts them.
 */
const base = {
  id: z.string().min(1),
  title: z.string().min(1),
  location: z.string().optional(),
};

const IsoInstant = z.iso.datetime({ offset: true });
const IsoDate = z.iso.date();

export const CalendarEventSchema = z.discriminatedUnion('allDay', [
  z.object({ ...base, allDay: z.literal(false), start: IsoInstant, end: IsoInstant }),
  z.object({ ...base, allDay: z.literal(true), start: IsoDate, end: IsoDate }),
]);

export type CalendarEvent = z.infer<typeof CalendarEventSchema>;
