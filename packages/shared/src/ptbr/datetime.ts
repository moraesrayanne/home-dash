import { type DateInput, LOCALE, TIME_ZONE, getZonedParts, toDate } from './zone.js';

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const timeSecondsFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

const weekdayFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  weekday: 'long',
});

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'long',
});

const dateWithYearFormatter = new Intl.DateTimeFormat(LOCALE, {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** "14:05" (24 hours, always two digits). */
export function formatTime(input: DateInput, options: { seconds?: boolean } = {}): string {
  const formatter = options.seconds ? timeSecondsFormatter : timeFormatter;
  return formatter.format(toDate(input));
}

/** "terça-feira". */
export function formatWeekday(input: DateInput): string {
  return weekdayFormatter.format(toDate(input));
}

/** "22 de dezembro", or "22 de dezembro de 2026" with `year: true`. */
export function formatDate(input: DateInput, options: { year?: boolean } = {}): string {
  const formatter = options.year ? dateWithYearFormatter : dateFormatter;
  return formatter.format(toDate(input));
}

/**
 * Greeting by period of the day (RF-01), in America/Sao_Paulo.
 *
 * Limits (start hour, inclusive): "Bom dia" from 05:00, "Boa tarde" from 12:00,
 * "Boa noite" from 15:00 until 04:59. The 15:00 limit follows the acceptance
 * criterion of the task (14:59 and 15:00 must give different greetings), since
 * the PRD does not define the hours. Change it only here.
 */
export const GREETING_LIMITS = {
  morningFrom: 5,
  afternoonFrom: 12,
  eveningFrom: 15,
} as const;

export type Greeting = 'Bom dia' | 'Boa tarde' | 'Boa noite';

export function getGreeting(input: DateInput): Greeting {
  const { hour } = getZonedParts(input);
  if (hour >= GREETING_LIMITS.eveningFrom || hour < GREETING_LIMITS.morningFrom) {
    return 'Boa noite';
  }
  if (hour >= GREETING_LIMITS.afternoonFrom) {
    return 'Boa tarde';
  }
  return 'Bom dia';
}

/** Calendar day key "YYYY-MM-DD" in America/Sao_Paulo (for day rollover checks). */
export function getDayKey(input: DateInput): string {
  const { year, month, day } = getZonedParts(input);
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Relative time to `target` from `now`, rounded to the nearest minute:
 * "agora", "daqui a 5 min", "daqui a 1 h 5 min", "há 5 min".
 */
export function formatRelativeMinutes(target: DateInput, now: DateInput): string {
  const diffMs = toDate(target).getTime() - toDate(now).getTime();
  const minutes = Math.round(Math.abs(diffMs) / 60_000);
  if (minutes === 0) {
    return 'agora';
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  let span: string;
  if (hours === 0) {
    span = `${rest} min`;
  } else if (rest === 0) {
    span = `${hours} h`;
  } else {
    span = `${hours} h ${rest} min`;
  }
  return diffMs > 0 ? `daqui a ${span}` : `há ${span}`;
}
