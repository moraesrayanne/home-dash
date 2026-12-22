import { createHash } from 'node:crypto';
import {
  addDays,
  TIME_ZONE,
  type Agenda,
  type CalendarEvent,
  type EventCalendar,
} from '@hd/shared';
import { z } from 'zod';
import { GoogleApiError, type GoogleApi } from '../../google/index.js';
import { selectEvents } from '../events.js';
import type { CalendarProvider, TimeRange } from '../ports.js';
import { cleanText, meetingService } from '../text.js';

/**
 * Google Calendar API v3, with the scopes `calendar.calendarlist.readonly` and
 * `calendar.events.readonly`:
 * https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/list
 * https://developers.google.com/workspace/calendar/api/v3/reference/events/list
 */
export const GOOGLE_CALENDAR_LIST_URL =
  'https://www.googleapis.com/calendar/v3/users/me/calendarList';
export const googleEventsUrl = (calendarId: string): string =>
  `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;

export const UNTITLED = 'Sem título';
/** Google names the main calendar after the e-mail of the account. */
export const MAIN_CALENDAR = 'Minha agenda';
/** A calendar shared by another person is also named after an e-mail. */
export const OTHER_CALENDAR = 'Outra agenda';
export const DEFAULT_COLOR = '#8fb8e8';

const TITLE_MAX = 120;
const LOCATION_MAX = 80;
const CALENDAR_NAME_MAX = 40;

/** Calendars read at the same time: enough to be quick, few enough not to look like a burst. */
const CONCURRENCY = 4;
/** Far above any real answer; stops an endless chain of pages. */
const MAX_PAGES = 20;

/**
 * Not appointments: where the user works from, and the birthdays, which have their own epic (E9).
 */
const IGNORED_TYPES = new Set(['workingLocation', 'birthday']);

/** Pages of either list. Items are checked one by one, so a strange one does not cost the rest. */
const PageSchema = z.object({
  items: z.array(z.unknown()).default([]),
  nextPageToken: z.string().min(1).optional(),
});

const CalendarSchema = z.object({
  id: z.string().min(1),
  summary: z.string().optional(),
  summaryOverride: z.string().optional(),
  backgroundColor: z.string().optional(),
  selected: z.boolean().default(false),
  hidden: z.boolean().default(false),
  primary: z.boolean().default(false),
});
type GoogleCalendar = z.infer<typeof CalendarSchema>;

const timed = z.object({ dateTime: z.iso.datetime({ offset: true }) });
const wholeDay = z.object({ date: z.iso.date() });

const EventSchema = z.object({
  id: z.string().min(1),
  status: z.string().optional(),
  summary: z.string().optional(),
  location: z.string().optional(),
  start: z.union([timed, wholeDay]),
  end: z.union([timed, wholeDay]),
  eventType: z.string().optional(),
  attendees: z
    .array(z.object({ self: z.boolean().optional(), responseStatus: z.string().optional() }))
    .default([]),
  conferenceData: z
    .object({ conferenceSolution: z.object({ name: z.string().optional() }).optional() })
    .optional(),
});
type GoogleEvent = z.infer<typeof EventSchema>;

/** A cancelled item may come with little more than its id. */
const CancelledSchema = z.object({ status: z.literal('cancelled') });

/** Asked by name, so descriptions, links and the addresses of the guests never get here. */
const CALENDAR_FIELDS =
  'nextPageToken,items(id,summary,summaryOverride,backgroundColor,selected,hidden,primary)';
const EVENT_FIELDS =
  'nextPageToken,items(id,status,summary,location,start/date,start/dateTime,end/date,end/dateTime,' +
  'eventType,attendees/self,attendees/responseStatus,conferenceData/conferenceSolution/name)';

/** Only counts and codes: never a name, a title or an id. */
export interface CalendarLogger {
  warn(obj: object, msg: string): void;
}

export class GoogleCalendarProvider implements CalendarProvider {
  constructor(
    private readonly api: Pick<GoogleApi, 'get'>,
    private readonly logger?: CalendarLogger,
  ) {}

  async listEvents(range: TimeRange, signal?: AbortSignal): Promise<Agenda> {
    const calendars = await this.listCalendars(signal);
    const events: CalendarEvent[] = [];
    const failures: GoogleApiError[] = [];

    for (let i = 0; i < calendars.length; i += CONCURRENCY) {
      const batch = calendars.slice(i, i + CONCURRENCY);
      const results = await Promise.allSettled(
        batch.map((calendar) => this.readCalendar(calendar, range, signal)),
      );
      for (const result of results) {
        if (result.status === 'fulfilled') events.push(...result.value);
        else if (isOfOneCalendar(result.reason)) failures.push(result.reason);
        // The account, the quota or a shutdown: the other calendars would end the same way.
        else throw result.reason;
      }
    }

    if (failures.length > 0) {
      const codes = [...new Set(failures.map(({ code }) => code))];
      this.logger?.warn(
        { key: 'calendar', failed: failures.length, total: calendars.length, codes },
        'calendars not read',
      );
      if (failures.length === calendars.length) throw failures[0]!;
    }
    return { events: selectEvents(events, range), partial: failures.length > 0 };
  }

  /** The calendars ticked in Google Calendar: the panel shows what the user sees there. */
  private async listCalendars(signal?: AbortSignal): Promise<GoogleCalendar[]> {
    const url = new URL(GOOGLE_CALENDAR_LIST_URL);
    url.searchParams.set('maxResults', '250');
    // Below `reader` only busy times are visible, with no title.
    url.searchParams.set('minAccessRole', 'reader');
    url.searchParams.set('fields', CALENDAR_FIELDS);
    const calendars = await this.readPages(url, CalendarSchema, signal);
    return calendars.filter(({ selected, hidden }) => selected && !hidden);
  }

  private async readCalendar(
    calendar: GoogleCalendar,
    range: TimeRange,
    signal?: AbortSignal,
  ): Promise<CalendarEvent[]> {
    const url = new URL(googleEventsUrl(calendar.id));
    url.searchParams.set('timeMin', range.from.toISOString());
    url.searchParams.set('timeMax', range.to.toISOString());
    // Each repetition comes as an event of its own.
    url.searchParams.set('singleEvents', 'true');
    url.searchParams.set('orderBy', 'startTime');
    url.searchParams.set('timeZone', TIME_ZONE);
    // Only the user among the guests, to know whether they declined.
    url.searchParams.set('maxAttendees', '1');
    url.searchParams.set('maxResults', '250');
    url.searchParams.set('fields', EVENT_FIELDS);
    const events = await this.readPages(url, EventSchema, signal);
    const label = labelOf(calendar);
    return events.filter(isShown).flatMap((event) => toEvent(event, calendar.id, label) ?? []);
  }

  private async readPages<S extends z.ZodType>(
    url: URL,
    itemSchema: S,
    signal?: AbortSignal,
  ): Promise<z.infer<S>[]> {
    const items: z.infer<S>[] = [];
    let invalid = 0;
    // A page may be empty and still have a next one: only the token tells the end.
    for (let page = 0; page < MAX_PAGES; page++) {
      const body = await this.api.get(url, PageSchema, signal);
      for (const item of body.items) {
        const parsed = itemSchema.safeParse(item);
        if (parsed.success) items.push(parsed.data);
        else if (!CancelledSchema.safeParse(item).success) invalid += 1;
      }
      if (body.nextPageToken === undefined) {
        if (invalid > 0) this.logger?.warn({ key: 'calendar', invalid }, 'items not understood');
        return items;
      }
      url.searchParams.set('pageToken', body.nextPageToken);
    }
    throw new GoogleApiError('too_many_pages');
  }
}

const isOfOneCalendar = (err: unknown): err is GoogleApiError =>
  err instanceof GoogleApiError && err.code !== 'rate_limited';

const isShown = ({ status, eventType, attendees }: GoogleEvent): boolean =>
  status !== 'cancelled' &&
  !IGNORED_TYPES.has(eventType ?? 'default') &&
  !attendees.some((guest) => guest.self && guest.responseStatus === 'declined');

function labelOf(calendar: GoogleCalendar): EventCalendar {
  const color = calendar.backgroundColor?.toLowerCase() ?? '';
  return {
    name:
      cleanText(calendar.summaryOverride ?? calendar.summary, CALENDAR_NAME_MAX) ||
      (calendar.primary ? MAIN_CALENDAR : OTHER_CALENDAR),
    color: /^#[0-9a-f]{6}$/.test(color) ? color : DEFAULT_COLOR,
  };
}

function toEvent(
  event: GoogleEvent,
  calendarId: string,
  calendar: EventCalendar,
): CalendarEvent | undefined {
  const location =
    cleanText(event.location, LOCATION_MAX) ||
    meetingService(event.location) ||
    cleanText(event.conferenceData?.conferenceSolution?.name, LOCATION_MAX);
  const base = {
    // The id of a calendar is an e-mail address, and the same event may be in two calendars.
    id: createHash('sha256').update(`${calendarId}\n${event.id}`).digest('base64url').slice(0, 22),
    title: cleanText(event.summary, TITLE_MAX) || UNTITLED,
    ...(location ? { location } : {}),
    calendar,
  };

  if ('date' in event.start && 'date' in event.end) {
    const start = event.start.date;
    // Exclusive end; an event without a length still takes its day.
    const end = event.end.date > start ? event.end.date : addDays(start, 1);
    return { ...base, allDay: true, start, end };
  }
  if ('dateTime' in event.start && 'dateTime' in event.end) {
    const start = new Date(event.start.dateTime);
    const end = new Date(event.end.dateTime);
    return { ...base, allDay: false, start: start.toISOString(), end: end.toISOString() };
  }
  return undefined;
}
