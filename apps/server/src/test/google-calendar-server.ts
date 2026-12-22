import { http, HttpResponse } from 'msw';
import { vi, type Mock } from 'vitest';
import { GOOGLE_CALENDAR_LIST_URL } from '../modules/calendar/providers/google-calendar-provider.js';
import { mswServer } from './google-server.js';

type Item = Record<string, unknown>;
type Answer = (request: { url: URL; authorization: string | null }) => Response | Promise<Response>;

interface FakeGoogleCalendar {
  calendars: Item[];
  /** Events by calendar id. */
  events: Record<string, Item[]>;
  list: Mock<Answer>;
  /** Replaces the answer of one calendar. */
  answers: Record<string, Answer>;
  /** Every request for events, in order. */
  requests: URL[];
}

export const googleError = (status: number, reason: string) =>
  HttpResponse.json(
    { error: { code: status, message: 'SECRET-message', errors: [{ reason }] } },
    { status },
  );

/** Fake of the two Google Calendar routes the panel uses. Everything in it is synthetic. */
export function createFakeGoogleCalendar() {
  const calendar: FakeGoogleCalendar = {
    calendars: [],
    events: {},
    list: vi.fn<Answer>(() => HttpResponse.json({ items: calendar.calendars })),
    answers: {},
    requests: [],
  };
  const read = (request: Request) => ({
    url: new URL(request.url),
    authorization: request.headers.get('authorization'),
  });
  mswServer.use(
    http.get(GOOGLE_CALENDAR_LIST_URL, ({ request }) => calendar.list(read(request))),
    http.get(
      'https://www.googleapis.com/calendar/v3/calendars/:id/events',
      ({ request, params }) => {
        const id = decodeURIComponent(String(params['id']));
        const seen = read(request);
        calendar.requests.push(seen.url);
        return (
          calendar.answers[id]?.(seen) ?? HttpResponse.json({ items: calendar.events[id] ?? [] })
        );
      },
    ),
  );
  return calendar;
}
