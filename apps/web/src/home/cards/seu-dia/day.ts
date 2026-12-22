import {
  addDays,
  eventBounds,
  formatDate,
  formatTime,
  getDayKey,
  getDayStart,
  getZonedParts,
  type CalendarEvent,
} from '@hd/shared';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** An event with a time, on the day it is shown. */
export type TimedEntry = {
  event: CalendarEvent;
  start: number;
  end: number;
  phase: 'past' | 'now' | 'next';
};

export type Tomorrow = {
  /** Has no time to show: it lasts the whole day. */
  allDay: boolean;
  event: CalendarEvent;
  start: number;
};

export type Day = {
  allDay: CalendarEvent[];
  /** The event on the highlight: the one going on, or the next one. None when nothing is left. */
  highlight: TimedEntry | undefined;
  /** What else goes on or is still to come today; when nothing is left, what already ended. */
  rows: TimedEntry[];
  /** Everything of today, whatever its time. */
  total: number;
  /** Events with a time that already ended. */
  past: number;
  tomorrow: Tomorrow[];
};

type Bounds = { event: CalendarEvent; start: number; end: number };

/** An event can have no duration: it belongs to the moment when it starts. */
const touches = ({ start, end }: Bounds, from: number, to: number) =>
  start < to && (end > from || start >= from);
/** An event with a time that takes the whole day is, for that day, an all-day one. */
const fills = ({ event, start, end }: Bounds, from: number, to: number) =>
  event.allDay || (start <= from && end >= to);

function phaseOf({ start, end }: Bounds, now: number): TimedEntry['phase'] {
  if (start > now) return 'next';
  return end > now || start === now ? 'now' : 'past';
}

/** Today and tomorrow (America/Sao_Paulo) as the card shows them. `events` is sorted by start. */
export function buildDay(events: readonly CalendarEvent[], now: number): Day {
  const today = getDayKey(now);
  const [from, to, end] = [0, 1, 2].map((n) => getDayStart(addDays(today, n)).getTime()) as [
    number,
    number,
    number,
  ];
  const all: Bounds[] = events.map((event) => ({ event, ...eventBounds(event) }));

  const ofToday = all.filter((e) => touches(e, from, to));
  const allDay = ofToday.filter((e) => fills(e, from, to));
  const timed = ofToday
    .filter((e) => !fills(e, from, to))
    .map((e) => ({ ...e, phase: phaseOf(e, now) }));

  const left = timed.filter((e) => e.phase !== 'past');
  // Of the ones going on, the last to start: a meeting inside a longer block is what matters now.
  const going = left
    .filter((e) => e.phase === 'now')
    .reduce<TimedEntry | undefined>(
      (best, e) =>
        !best || e.start > best.start || (e.start === best.start && e.end < best.end) ? e : best,
      undefined,
    );
  const highlight = going ?? left[0];

  const tomorrow = all
    .filter((e) => touches(e, to, end))
    .map((e) => ({ event: e.event, start: e.start, allDay: fills(e, to, end) }))
    // What comes from today is already on the list of today, with its end.
    .filter((e) => e.allDay || e.start >= to);

  return {
    allDay: allDay.map((e) => e.event),
    highlight,
    rows: highlight ? left.filter((e) => e !== highlight) : timed,
    total: ofToday.length,
    past: timed.length - left.length,
    // The card has room for few of them: the ones with a time matter more.
    tomorrow: [...tomorrow.filter((e) => !e.allDay), ...tomorrow.filter((e) => e.allDay)],
  };
}

/** Whole days between the day of `now` and the day of `at`. */
function dayDistance(at: number, now: number): number {
  const days = [at, now].map((input) => Date.parse(getDayKey(input))) as [number, number];
  return Math.round((days[0] - days[1]) / DAY_MS);
}

/** "14:00", "ontem, 22:00", "amanhã, 02:00" or "20 de dezembro, 22:00". */
function moment(at: number, now: number): string {
  const time = formatTime(at);
  const distance = dayDistance(at, now);
  if (distance === 0) return time;
  if (distance === 1) return `amanhã, ${time}`;
  if (distance === -1) return `ontem, ${time}`;
  return `${formatDate(at)}, ${time}`;
}

/** The same, for an end: midnight closes the day, it is not the next one. */
function endMoment(end: number, now: number): string {
  return dayDistance(end - 1, now) === 0 ? formatTime(end) : moment(end, now);
}

/** "10:00 – 11:00". An event without duration has only its start. */
export function timeRange({ start, end }: TimedEntry, now: number): string {
  return start === end ? moment(start, now) : `${moment(start, now)} – ${endMoment(end, now)}`;
}

/**
 * "45 min", "1 h 5 min". Rounded up, so it matches the clock of the panel, which shows no seconds:
 * at 09:15 an event of 10:00 is 45 min away until the clock turns.
 */
function span(ms: number): string {
  const minutes = Math.ceil(ms / MINUTE_MS);
  const [hours, rest] = [Math.floor(minutes / 60), minutes % 60];
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** "Agora · termina em 20 min" or "A seguir · em 45 min". */
export function countdown({ phase, start, end }: TimedEntry, now: number): string {
  if (phase !== 'now') return `A seguir · em ${span(start - now)}`;
  if (end <= now) return 'Agora';
  return end - now < DAY_MS
    ? `Agora · termina em ${span(end - now)}`
    : `Agora · termina ${endMoment(end, now)}`;
}

/** How much of an event already went by, from 0 to 1. */
export function progress({ start, end }: TimedEntry, now: number): number {
  return end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : 1;
}

/** Narrow time of a row: "14:30", and the day when it started before today. */
export function rowTime({ start }: TimedEntry, now: number): string {
  const distance = dayDistance(start, now);
  if (distance === 0) return formatTime(start);
  if (distance === -1) return 'ontem';
  const { day, month } = getZonedParts(start);
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}

/** What the time of a row does not say: that it is going on, or that it goes past today. */
export function rowNote({ phase, end }: TimedEntry, now: number): string | undefined {
  if (phase === 'now') return end > now ? `Agora, até ${endMoment(end, now)}` : 'Agora';
  if (phase === 'next' && dayDistance(end - 1, now) > 0) return `Até ${endMoment(end, now)}`;
  return undefined;
}

/** "09:00", or "dia todo" for what takes all of tomorrow. */
export function tomorrowTime({ allDay, start }: Tomorrow): string {
  return allDay ? 'dia todo' : formatTime(start);
}
