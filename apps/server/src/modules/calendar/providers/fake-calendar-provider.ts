import type { CalendarEvent } from '@hd/shared';
import type { CalendarProvider, TimeRange } from '../ports.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface FakeOptions {
  /** Clock; the data is a pure function of it. */
  now?: () => Date;
}

const dateOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Synthetic events around "today" (UTC), the same for the same clock. No network, no credentials. */
export class FakeCalendarProvider implements CalendarProvider {
  private readonly now: () => Date;

  constructor(options: FakeOptions = {}) {
    this.now = options.now ?? (() => new Date());
  }

  listEvents(range: TimeRange): Promise<CalendarEvent[]> {
    const today = Math.floor(this.now().getTime() / DAY) * DAY;
    const events: CalendarEvent[] = [];
    for (let d = -1; d <= 7; d++) {
      const day = today + d * DAY;
      events.push({
        id: `fake-standup-${dateOf(day)}`,
        title: 'Reunião de equipe',
        allDay: false,
        start: new Date(day + 12 * HOUR).toISOString(),
        end: new Date(day + 13 * HOUR).toISOString(),
        location: 'Sala 1',
      });
    }
    events.push(
      {
        id: 'fake-dinner',
        title: 'Jantar com a família',
        allDay: false,
        start: new Date(today + 22 * HOUR).toISOString(),
        end: new Date(today + 24 * HOUR).toISOString(),
      },
      {
        id: 'fake-holiday',
        title: 'Dia livre',
        allDay: true,
        start: dateOf(today + 2 * DAY),
        end: dateOf(today + 3 * DAY),
      },
    );

    const from = range.from.getTime();
    const to = range.to.getTime();
    const startMs = (e: CalendarEvent) => Date.parse(e.start);
    // All-day dates parse as UTC midnight, which matches how they are built above.
    const endMs = (e: CalendarEvent) => Date.parse(e.end);
    return Promise.resolve(
      events
        .filter((e) => startMs(e) < to && endMs(e) > from)
        .sort((a, b) => startMs(a) - startMs(b)),
    );
  }
}
