import {
  addDays,
  eventBounds,
  getDayKey,
  getDayStart,
  MAX_MESSAGE_BYTES,
  type Agenda,
  type CalendarEvent,
} from '@hd/shared';
import type { IntegrationSpec } from '../../platform/scheduler/index.js';
import type { CalendarProvider, TimeRange } from './ports.js';

export const CALENDAR_KEY = 'calendar';

const PAST_DAYS = 14;
const DAYS_AHEAD = 7;

/**
 * The tablet refuses a bigger message, and the `snapshot` carries the agenda together with the
 * state of every other module.
 */
export const MAX_AGENDA_BYTES = MAX_MESSAGE_BYTES * 0.6;

/** Several calendars, each with its own timeout and maybe more than one page. */
const TIMEOUT_MS = 45_000;

/** Whole days in America/Sao_Paulo. */
export function agendaRange(now: Date): TimeRange {
  const today = getDayKey(now);
  return {
    from: getDayStart(addDays(today, -PAST_DAYS)),
    to: getDayStart(addDays(today, DAYS_AHEAD + 1)),
  };
}

/** What fits, by importance: from today on, the soonest first; then the past, the latest first. */
export function fitAgenda(events: readonly CalendarEvent[], now: Date): CalendarEvent[] {
  const today = getDayStart(getDayKey(now)).getTime();
  const current = events.filter((event) => eventBounds(event).end > today);
  const past = events.filter((event) => eventBounds(event).end <= today);
  const kept = new Set<CalendarEvent>();
  let bytes = 0;
  for (const event of [...current, ...past.reverse()]) {
    bytes += Buffer.byteLength(JSON.stringify(event)) + 1;
    if (bytes > MAX_AGENDA_BYTES) break;
    kept.add(event);
  }
  return events.filter((event) => kept.has(event));
}

export interface CalendarIntegrationOptions {
  provider: CalendarProvider;
  intervalMs: () => number;
  logger?: { warn(obj: object, msg: string): void };
  now?: () => Date;
}

/** The calendar in the integration runner: read on an interval and when the Agenda opens. */
export function calendarIntegration({
  provider,
  intervalMs,
  logger,
  now = () => new Date(),
}: CalendarIntegrationOptions): IntegrationSpec<Agenda> {
  return {
    key: CALENDAR_KEY,
    message: 'calendar.updated',
    intervalMs,
    refreshOn: ['agenda'],
    timeoutMs: TIMEOUT_MS,
    async fetch(signal) {
      const at = now();
      const { events, partial } = await provider.listEvents(agendaRange(at), signal);
      const kept = fitAgenda(events, at);
      const dropped = events.length - kept.length;
      if (dropped > 0) logger?.warn({ key: CALENDAR_KEY, dropped }, 'agenda too long');
      return { events: kept, partial };
    },
  };
}
