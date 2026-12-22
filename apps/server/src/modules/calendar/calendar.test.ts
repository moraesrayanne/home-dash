import { fileURLToPath } from 'node:url';
import {
  type Agenda,
  type CalendarEvent,
  type CalendarState,
  MAX_MESSAGE_BYTES,
  ServerMessageSchema,
} from '@hd/shared';
import { HttpResponse } from 'msw';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCacheStore } from '../../platform/cache/index.js';
import { createAesGcmCipher } from '../../platform/crypto/index.js';
import { createCredentialStore, openAndMigrate, type DbHandle } from '../../platform/db/index.js';
import { createCapturedLogger, type CapturedLogger } from '../../platform/logger/index.js';
import { IntegrationRunner } from '../../platform/scheduler/index.js';
import { WsHub } from '../../platform/ws-hub/index.js';
import { FakeTimers } from '../../test/fake-timers.js';
import { createFakeGoogleCalendar, googleError } from '../../test/google-calendar-server.js';
import { createFakeGoogle, mswServer } from '../../test/google-server.js';
import { describeCalendarProviderContract } from '../../test/provider-contracts.js';
import {
  followGoogleAccount,
  GoogleApi,
  GoogleConnection,
  GoogleOAuthClient,
} from '../google/index.js';
import {
  agendaRange,
  CALENDAR_KEY,
  calendarIntegration,
  fitAgenda,
  MAX_AGENDA_BYTES,
} from './calendar-integration.js';
import {
  DEFAULT_COLOR,
  GoogleCalendarProvider,
  MAIN_CALENDAR,
  OTHER_CALENDAR,
  UNTITLED,
} from './providers/google-calendar-provider.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const MIN = 60_000;
/** 12:30 in Sao Paulo. */
const NOW = new Date('2026-12-22T15:30:00Z');
const WORK = 'work@example.com';
const HOME = 'home#x@group.calendar.example.com';

const calendarItem = (id: string, extra: object = {}) => ({
  id,
  summary: 'Trabalho',
  backgroundColor: '#8FB8E8',
  selected: true,
  ...extra,
});
const timed = (id: string, start: string, end: string, extra: object = {}) => ({
  id,
  status: 'confirmed',
  summary: `Evento ${id}`,
  start: { dateTime: start },
  end: { dateTime: end },
  ...extra,
});
const wholeDay = (id: string, start: string, end: string, extra: object = {}) => ({
  id,
  summary: `Evento ${id}`,
  start: { date: start },
  end: { date: end },
  ...extra,
});
const lunch = (id = 'lunch', extra: object = {}) =>
  timed(id, '2026-12-22T12:00:00-03:00', '2026-12-22T13:00:00-03:00', extra);

let handle: DbHandle;
let log: CapturedLogger;
let google: ReturnType<typeof createFakeGoogle>;
let calendar: ReturnType<typeof createFakeGoogleCalendar>;
let connection: GoogleConnection;
let clock: FakeTimers;
let runner: IntegrationRunner;
let provider: GoogleCalendarProvider;
let hub: WsHub;
/** Raw frames, as they leave to the tablet. */
let frames: string[];

beforeAll(() => mswServer.listen({ onUnhandledFrame: 'error' }));
afterAll(() => mswServer.close());

beforeEach(() => {
  handle = openAndMigrate(':memory:', MIGRATIONS);
  log = createCapturedLogger();
  google = createFakeGoogle();
  calendar = createFakeGoogleCalendar();
  calendar.calendars = [calendarItem(WORK)];
  calendar.events = { [WORK]: [lunch()] };
  clock = new FakeTimers();
  frames = [];
  connection = new GoogleConnection({
    setup: {
      client: new GoogleOAuthClient({
        clientId: 'synthetic-client-id',
        clientSecret: 'SECRET-client',
        publicUrl: 'http://localhost:5173',
      }),
      credentials: createCredentialStore(handle.db, createAesGcmCipher(Buffer.alloc(32, 7))),
    },
    logger: log.logger,
    onChange: (status) => followGoogleAccount(runner, [CALENDAR_KEY], status),
  });
  provider = new GoogleCalendarProvider(new GoogleApi(connection), log.logger);
  hub = new WsHub({
    now: clock.now,
    snapshot: () => runner.snapshot(),
    onViewChanged: (_client, view) => runner.onViewChanged(view),
  });
  runner = new IntegrationRunner({
    integrations: [
      calendarIntegration({
        provider,
        intervalMs: () => 5 * MIN,
        logger: log.logger,
        now: () => NOW,
      }),
    ],
    cache: createCacheStore(handle.db),
    hub,
    logger: log.logger,
    now: clock.now,
    timers: clock,
    random: () => 0,
  });
});

afterEach(async () => {
  await runner.stop();
  handle.close();
  mswServer.resetHandlers();
});

const connect = () => connection.connect('code', 'verifier');
const list = async () => (await provider.listEvents(agendaRange(NOW))).events;
const state = () => runner.get(CALENDAR_KEY) as CalendarState | undefined;
const cached = () => createCacheStore(handle.db).get(CALENDAR_KEY)?.value as Agenda | undefined;
const titles = () => state()?.data?.events.map((e) => e.title);

/** Real HTTP (intercepted) takes more than the fake clock knows: joins the run in progress. */
const settle = () => runner.runNow(CALENDAR_KEY);
async function startConnected() {
  await connect();
  runner.start();
  await settle();
}
const tablet = () =>
  hub.connect('tablet', { send: (data) => frames.push(data), close: () => undefined });

describeCalendarProviderContract(
  'google',
  () => ({
    // Each test of the contract gets a fresh account.
    async listEvents(range, signal) {
      await connect();
      return provider.listEvents(range, signal);
    },
  }),
  { busyRange: agendaRange(NOW) },
);

describe('events of Google', () => {
  beforeEach(connect);

  it('normalizes a timed event to UTC, with its calendar', async () => {
    calendar.events[WORK] = [lunch('a', { summary: 'Almoço', location: 'Restaurante Vila' })];
    expect(await list()).toEqual([
      {
        id: expect.stringMatching(/^[\w-]{22}$/) as string,
        title: 'Almoço',
        location: 'Restaurante Vila',
        calendar: { name: 'Trabalho', color: '#8fb8e8' },
        allDay: false,
        start: '2026-12-22T15:00:00.000Z',
        end: '2026-12-22T16:00:00.000Z',
      },
    ]);
  });

  it('asks for expanded repetitions of whole days in Sao Paulo, and nothing private', async () => {
    await list();
    const params = calendar.requests[0]!.searchParams;
    expect(Object.fromEntries(params)).toMatchObject({
      singleEvents: 'true',
      orderBy: 'startTime',
      timeZone: 'America/Sao_Paulo',
      timeMin: '2026-12-08T03:00:00.000Z',
      timeMax: '2026-12-30T03:00:00.000Z',
    });
    expect(params.get('fields')).not.toMatch(/description|email|uri|hangoutLink|htmlLink/);
  });

  it('keeps each repetition of an event apart, with ids that do not change', async () => {
    calendar.events[WORK] = [21, 22, 23].map((day) =>
      timed(`gym_${day}`, `2026-12-${day}T19:00:00-03:00`, `2026-12-${day}T20:00:00-03:00`, {
        summary: 'Treino',
        recurringEventId: 'gym',
      }),
    );
    const events = await list();
    expect(new Set(events.map((e) => e.id)).size).toBe(3);
    expect(await list()).toEqual(events);
  });

  it('keeps the plain dates of all-day events, also over many days', async () => {
    calendar.events[WORK] = [
      wholeDay('one', '2026-12-22', '2026-12-23'),
      wholeDay('trip', '2026-12-01', '2026-12-09'),
      wholeDay('broken-end', '2026-12-24', '2026-12-24'),
      // Ended before the range, and starts after it.
      wholeDay('old', '2026-12-07', '2026-12-08'),
      wholeDay('far', '2026-12-30', '2026-12-31'),
    ];
    expect((await list()).map((e) => [e.title, e.start, e.end])).toEqual([
      ['Evento trip', '2026-12-01', '2026-12-09'],
      ['Evento one', '2026-12-22', '2026-12-23'],
      ['Evento broken-end', '2026-12-24', '2026-12-25'],
    ]);
  });

  it('sorts around the Sao Paulo midnight, not the UTC one', async () => {
    calendar.events[WORK] = [
      wholeDay('day-23', '2026-12-23', '2026-12-24'),
      timed('late-22', '2026-12-22T23:30:00-03:00', '2026-12-23T00:30:00-03:00'),
      timed('early-23', '2026-12-23T00:00:00-03:00', '2026-12-23T01:00:00-03:00'),
    ];
    expect((await list()).map((e) => e.title)).toEqual([
      'Evento late-22',
      'Evento day-23',
      'Evento early-23',
    ]);
  });

  it('leaves out what was cancelled or declined, birthdays and work places', async () => {
    const guest = (responseStatus: string) => ({ attendees: [{ self: true, responseStatus }] });
    calendar.events[WORK] = [
      { id: 'gone', status: 'cancelled' },
      lunch('cancelled', { status: 'cancelled' }),
      lunch('declined', guest('declined')),
      lunch('birthday', { eventType: 'birthday' }),
      lunch('office', { eventType: 'workingLocation' }),
      lunch('accepted', guest('accepted')),
      lunch('maybe', guest('needsAction')),
      lunch('other-declined', { attendees: [{ responseStatus: 'declined' }] }),
      lunch('focus', { eventType: 'focusTime' }),
    ];
    expect((await list()).map((e) => e.title)).toEqual(
      ['accepted', 'maybe', 'other-declined', 'focus'].map((id) => `Evento ${id}`),
    );
    expect(log.lines().join()).not.toContain('not understood');
  });

  it('names what has no title and sums up the place', async () => {
    const conferenceData = { conferenceSolution: { name: 'Google Meet' } };
    calendar.events[WORK] = [
      lunch('1', { summary: undefined }),
      lunch('2', { summary: '   ', conferenceData }),
      lunch('3', { location: 'https://empresa.zoom.us/j/1?pwd=SECRET-pwd' }),
      lunch('4', { location: 'Sala 2', conferenceData }),
      lunch('5', { location: 'https://example.com/SECRET-link' }),
    ];
    const events = await list();
    expect(events.map((e) => e.title).slice(0, 2)).toEqual([UNTITLED, UNTITLED]);
    expect(events.map((e) => e.location)).toEqual([
      undefined,
      'Google Meet',
      'Zoom',
      'Sala 2',
      undefined,
    ]);
    expect(JSON.stringify(events)).not.toContain('SECRET');
  });

  it('skips an item it does not understand, without losing the others', async () => {
    calendar.events[WORK] = [{ id: 'x', start: 'SECRET-odd' }, lunch()];
    expect(await list()).toHaveLength(1);
    expect(log.lines().join()).toContain('"invalid":1');
    expect(log.lines().join()).not.toContain('SECRET');
  });
});

describe('calendars of Google', () => {
  beforeEach(connect);

  it('reads the ones ticked in Google, with the name and colour the user gave', async () => {
    calendar.calendars = [
      calendarItem(WORK, { summaryOverride: 'Firma' }),
      calendarItem(HOME, { summary: 'Casa', backgroundColor: 'red' }),
      calendarItem('unticked', { selected: undefined }),
      calendarItem('hidden', { hidden: true }),
    ];
    // The same event in two calendars.
    calendar.events = { [WORK]: [lunch()], [HOME]: [lunch()] };
    const events = await list();
    expect(events.map((e) => e.calendar)).toEqual([
      { name: 'Firma', color: '#8fb8e8' },
      { name: 'Casa', color: DEFAULT_COLOR },
    ]);
    expect(events[0]!.id).not.toBe(events[1]!.id);
    expect(calendar.requests).toHaveLength(2);
    expect(calendar.list.mock.calls[0]![0].url.searchParams.get('minAccessRole')).toBe('reader');
  });

  it('never shows the e-mail that names a calendar', async () => {
    calendar.calendars = [
      calendarItem(WORK, { summary: WORK, primary: true }),
      calendarItem(HOME, { summary: 'someone@example.com' }),
    ];
    calendar.events[HOME] = [lunch()];
    const events = await list();
    expect(events.map((e) => e.calendar.name)).toEqual([MAIN_CALENDAR, OTHER_CALENDAR]);
    expect(JSON.stringify(events)).not.toContain('@');
  });

  it('follows the pages of both lists, also past an empty one', async () => {
    calendar.list.mockImplementation(({ url }) =>
      url.searchParams.has('pageToken')
        ? HttpResponse.json({ items: [calendarItem(HOME)] })
        : HttpResponse.json({ items: [calendarItem(WORK)], nextPageToken: 'p2' }),
    );
    calendar.answers[WORK] = ({ url }) => {
      const page = url.searchParams.get('pageToken');
      if (!page) return HttpResponse.json({ items: [lunch('1')], nextPageToken: 'a' });
      if (page === 'a') return HttpResponse.json({ nextPageToken: 'b' });
      return HttpResponse.json({ items: [lunch('2')] });
    };
    calendar.events[HOME] = [lunch('3')];
    expect((await list()).map((e) => e.title)).toEqual(['Evento 1', 'Evento 2', 'Evento 3']);
  });

  it('gives up on a list of pages that never ends', async () => {
    calendar.answers[WORK] = () => HttpResponse.json({ items: [], nextPageToken: 'again' });
    await expect(list()).rejects.toMatchObject({ code: 'too_many_pages' });
    expect(calendar.requests).toHaveLength(20);
  });

  it.each([
    ['refuses', () => googleError(404, 'notFound')],
    ['breaks', () => new HttpResponse('SECRET-html', { status: 500 })],
    ['drops the connection', () => HttpResponse.error()],
    ['answers nonsense', () => HttpResponse.json({ items: 'SECRET' })],
  ])('one calendar that %s does not take the others down', async (_name, answer) => {
    calendar.calendars = [calendarItem(HOME), calendarItem(WORK)];
    calendar.answers[HOME] = answer;
    const agenda = await provider.listEvents(agendaRange(NOW));
    expect(agenda.partial).toBe(true);
    expect(agenda.events.map((e) => e.title)).toEqual(['Evento lunch']);
    const lines = log.lines().join('\n');
    expect(lines).toContain('"failed":1');
    expect(lines).not.toMatch(/SECRET|example\.com|Trabalho|lunch/);
  });
});

describe('the calendar of the panel', () => {
  it('publishes a valid message, caches it and puts it in the snapshot', async () => {
    await tablet();
    await startConnected();
    expect(state()).toMatchObject({ status: 'ok', data: { partial: false } });
    expect(cached()).toEqual(state()!.data);
    const message = ServerMessageSchema.parse(JSON.parse(frames.at(-1)!));
    expect(message).toMatchObject({ type: 'calendar.updated', payload: state()! });

    await tablet();
    const snapshot = JSON.parse(frames.at(-1)!) as { payload: Record<string, unknown> };
    expect(snapshot.payload['calendar']).toEqual(state());
  });

  it('reads again every 5 minutes and when the Agenda opens', async () => {
    const client = await tablet();
    await startConnected();
    const open = (view: string) =>
      hub.receive(client, JSON.stringify({ type: 'view.changed', payload: { view }, ts: 1 }));
    expect(calendar.requests).toHaveLength(1);
    const reads = (count: number) =>
      vi.waitFor(() => {
        expect(calendar.requests).toHaveLength(count);
        expect(state()?.fetchedAt).toBe(clock.now());
      });
    await clock.advance(5 * MIN);
    await reads(2);
    await clock.advance(MIN);
    await open('home');
    await clock.flush();
    expect(calendar.requests).toHaveLength(2);
    await open('agenda');
    await reads(3);
  });

  it('is not_configured without an account, and never calls Google', async () => {
    runner.start();
    await settle();
    expect(state()).toEqual({
      status: 'error',
      cause: 'not_configured',
      data: null,
      fetchedAt: null,
    });
    expect(calendar.list).not.toHaveBeenCalled();
  });

  it('fills in as soon as the account is connected', async () => {
    runner.start();
    await settle();
    await connect();
    await settle();
    expect(titles()).toEqual(['Evento lunch']);
  });

  it('erases everything on a disconnection, also with an update on the way', async () => {
    await tablet();
    await startConnected();
    let answer!: (response: Response) => void;
    calendar.answers[WORK] = () => new Promise<Response>((resolve) => (answer = resolve));
    const before = calendar.requests.length;
    void runner.runNow(CALENDAR_KEY);
    while (calendar.requests.length === before) await clock.flush();

    const disconnected = connection.disconnect();
    expect(state()).toBeUndefined();
    expect(cached()).toBeUndefined();
    answer(HttpResponse.json({ items: [lunch('late')] }));
    await disconnected;
    await settle();

    expect(state()).toMatchObject({ cause: 'not_configured', data: null });
    expect(cached()).toBeUndefined();
    const last = JSON.parse(frames.at(-1)!) as { payload: CalendarState };
    expect(last.payload).toMatchObject({ cause: 'not_configured', data: null });
  });

  it('shows nothing of the previous account when another one is connected', async () => {
    await startConnected();
    calendar.list.mockImplementation(() => googleError(500, 'backendError'));
    await connect();
    await settle();
    expect(state()).toMatchObject({ status: 'error', data: null });
    expect(cached()).toBeUndefined();
  });

  it('renews the token once after a 401', async () => {
    const seen: Array<string | null> = [];
    calendar.list.mockImplementation(({ authorization }) => {
      seen.push(authorization);
      return seen.length === 1
        ? googleError(401, 'authError')
        : HttpResponse.json({ items: calendar.calendars });
    });
    await startConnected();
    expect(state()?.status).toBe('ok');
    expect(new Set(seen).size).toBe(2);
    expect(google.token).toHaveBeenCalledTimes(2); // the connection and one renewal
  });

  it('does not insist when the renewed token is refused too', async () => {
    calendar.list.mockImplementation(() => googleError(401, 'authError'));
    await connect();
    runner.start();
    await settle();
    expect(calendar.list).toHaveBeenCalledTimes(2);
    expect(state()).toMatchObject({ status: 'error', cause: 'provider_error' });
  });

  it('says needs_reauth, with the last value, when the access was revoked', async () => {
    await startConnected();
    google.token.mockImplementation(google.error('invalid_grant'));
    calendar.list.mockImplementation(() => googleError(401, 'authError'));
    await runner.runNow(CALENDAR_KEY);
    expect(state()).toMatchObject({ status: 'stale', cause: 'needs_reauth' });
    expect(titles()).toEqual(['Evento lunch']);

    const calls = calendar.list.mock.calls.length + google.token.mock.calls.length;
    await clock.advance(60 * MIN);
    expect(calendar.list.mock.calls.length + google.token.mock.calls.length).toBe(calls);
    expect(state()?.cause).toBe('needs_reauth');

    // Connecting again fixes it at once.
    google.token.mockImplementation(() => google.grant({ refresh_token: 'SECRET-refresh-new' }));
    calendar.list.mockImplementation(() => HttpResponse.json({ items: calendar.calendars }));
    await connect();
    await settle();
    expect(state()?.status).toBe('ok');
  });

  it.each([
    ['429', () => googleError(429, 'rateLimitExceeded')],
    ['403 of quota', () => googleError(403, 'userRateLimitExceeded')],
  ])('keeps the whole last value when the quota ends in one calendar (%s)', async (_n, answer) => {
    calendar.calendars = [calendarItem(HOME), calendarItem(WORK)];
    calendar.events[HOME] = [lunch('home')];
    await startConnected();
    calendar.answers[HOME] = answer;
    const before = calendar.requests.length;
    await runner.runNow(CALENDAR_KEY);
    expect(state()).toMatchObject({ status: 'stale', cause: 'provider_error' });
    expect(titles()).toEqual(['Evento home', 'Evento lunch']);
    expect(calendar.requests.length - before).toBe(2); // one each: nothing was repeated
  });

  it('keeps the last value as stale without a network', async () => {
    await startConnected();
    calendar.list.mockImplementation(() => HttpResponse.error());
    await runner.runNow(CALENDAR_KEY);
    expect(state()).toMatchObject({ status: 'stale', cause: 'provider_error' });
    expect(titles()).toEqual(['Evento lunch']);
    expect(calendar.list).toHaveBeenCalledTimes(2);
  });

  it('never writes data of the agenda to the log', async () => {
    calendar.calendars = [
      calendarItem(WORK, { summary: 'PRIVATE-calendar' }),
      calendarItem(HOME, { summary: 'PRIVATE-other' }),
    ];
    calendar.events[WORK] = [
      lunch('PRIVATE-id', { summary: 'PRIVATE-title', location: 'PRIVATE-place' }),
      { id: 'PRIVATE-odd' },
    ];
    calendar.answers[HOME] = () => googleError(404, 'notFound');
    await startConnected();
    expect(titles()).toEqual(['PRIVATE-title']);
    calendar.list.mockImplementation(() => googleError(500, 'backendError'));
    await runner.runNow(CALENDAR_KEY);
    await connection.disconnect();
    await settle();
    const lines = log.lines().join('\n');
    expect(log.lines().length).toBeGreaterThan(4);
    expect(lines).not.toMatch(/PRIVATE|SECRET|example\.com|googleapis/);
  });
});

describe('fitAgenda', () => {
  const event = (day: string, i: number): CalendarEvent => ({
    id: `${day}-${i}`,
    title: 'x'.repeat(120),
    calendar: { name: 'Trabalho', color: '#8fb8e8' },
    allDay: true,
    start: day,
    end: `${day.slice(0, 8)}${String(Number(day.slice(8)) + 1).padStart(2, '0')}`,
  });
  const many = (day: string, count: number) =>
    Array.from({ length: count }, (_, i) => event(day, i));

  it('keeps a normal agenda whole', () => {
    const events = [...many('2026-12-10', 5), ...many('2026-12-22', 5)];
    expect(fitAgenda(events, NOW)).toEqual(events);
  });

  it('drops the oldest first, never today, and fits in a message', () => {
    const events = [
      ...many('2026-12-09', 100),
      ...many('2026-12-21', 100),
      ...many('2026-12-22', 60),
    ];
    const kept = fitAgenda(events, NOW);
    const count = (day: string) => kept.filter((e) => e.start === day).length;
    expect(count('2026-12-22')).toBe(60);
    expect(count('2026-12-21')).toBeGreaterThan(0);
    expect(count('2026-12-09')).toBe(0);
    expect(Buffer.byteLength(JSON.stringify(kept))).toBeLessThanOrEqual(MAX_AGENDA_BYTES + 2);
    expect(MAX_AGENDA_BYTES).toBeLessThan(MAX_MESSAGE_BYTES);
  });
});
