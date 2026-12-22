import {
  addDays,
  getDayKey,
  getDayStart,
  type Agenda,
  type CalendarEvent,
  type EventCalendar,
} from '@hd/shared';
import { selectEvents } from '../events.js';
import type { CalendarProvider, TimeRange } from '../ports.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

export interface FakeOptions {
  /** Clock; the data is a pure function of it. */
  now?: () => Date;
}

/** Names and colours of the design (DS_07_Cartao_SeuDia). */
const WORK: EventCalendar = { name: 'Trabalho', color: '#8fb8e8' };
const HEALTH: EventCalendar = { name: 'Saúde', color: '#f0b35f' };
const PERSONAL: EventCalendar = { name: 'Pessoal', color: '#6fd3c2' };
const FAMILY: EventCalendar = { name: 'Família', color: '#f29bc4' };

/**
 * Synthetic agenda for the simulated mode. At any time there is an event going on, others coming
 * up, an all-day one today and something tomorrow. No network, no credentials.
 */
export class FakeCalendarProvider implements CalendarProvider {
  private readonly now: () => Date;

  constructor(options: FakeOptions = {}) {
    this.now = options.now ?? (() => new Date());
  }

  listEvents(range: TimeRange): Promise<Agenda> {
    const now = this.now().getTime();
    const today = getDayKey(now);
    // The hour that is running, so the events stay put while it lasts.
    const hour = Math.floor(now / HOUR) * HOUR;

    const timed = (
      id: string,
      title: string,
      calendar: EventCalendar,
      start: number,
      minutes: number,
      location?: string,
    ): CalendarEvent => ({
      id: `fake-${id}`,
      title,
      ...(location ? { location } : {}),
      calendar,
      allDay: false,
      start: new Date(start).toISOString(),
      end: new Date(start + minutes * MINUTE).toISOString(),
    });
    const wholeDays = (id: string, title: string, from: number, days: number): CalendarEvent => ({
      id: `fake-${id}`,
      title,
      calendar: FAMILY,
      allDay: true,
      start: addDays(today, from),
      end: addDays(today, from + days),
    });

    const events = [
      timed('now', 'Alinhamento de projeto', WORK, hour, 60, 'Google Meet'),
      timed('next', 'Consulta médica', HEALTH, hour + 90 * MINUTE, 45, 'Presencial'),
      timed('later', 'Hora de treinar', PERSONAL, hour + 3 * HOUR, 60, 'Academia'),
      wholeDays('today', 'Feriado municipal', 0, 1),
      wholeDays('trip', 'Viagem com a família', 3, 3),
    ];
    // One a day, except today, which already has its own: tomorrow, and a past to browse.
    for (let d = -14; d <= 7; d++) {
      if (d === 0) continue;
      const day = addDays(today, d);
      const nineOClock = getDayStart(day).getTime() + 9 * HOUR;
      events.push(timed(`weekly-${day}`, 'Reunião semanal', WORK, nineOClock, 60, 'Sala 2'));
    }
    return Promise.resolve({ events: selectEvents(events, range), partial: false });
  }
}
