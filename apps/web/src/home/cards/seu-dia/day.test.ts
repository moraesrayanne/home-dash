// @vitest-environment node
import type { CalendarEvent } from '@hd/shared';
import { describe, expect, it } from 'vitest';
import { at, timed, wholeDays } from '../../day-samples.js';
import { buildDay, countdown, progress, rowNote, rowTime, timeRange } from './day.js';

const titles = (events: { event: CalendarEvent }[]) => events.map((e) => e.event.title);
const only = (event: CalendarEvent, now: number) => buildDay([event], now).highlight!;

describe('highlight', () => {
  it('counts down to the next event, rounding up like the clock of the panel', () => {
    const event = timed('A', at(10), 60);
    const says = (now: number) => countdown(only(event, now), now);
    expect(says(at(9, 35))).toBe('A seguir · em 25 min');
    expect(says(at(9, 35) + 40_000)).toBe('A seguir · em 25 min');
    expect(says(at(9))).toBe('A seguir · em 1 h');
    expect(says(at(7, 55))).toBe('A seguir · em 2 h 5 min');
    expect(says(at(9, 59) + 59_000)).toBe('A seguir · em 1 min');
    expect(says(at(10))).toBe('Agora · termina em 1 h');
    expect(says(at(10, 40))).toBe('Agora · termina em 20 min');
  });

  it('measures how much went by', () => {
    const event = timed('A', at(10), 60);
    expect(progress(only(event, at(10)), at(10))).toBe(0);
    expect(progress(only(event, at(10, 45)), at(10, 45))).toBe(0.75);
  });

  it('is over at the exact end', () => {
    const day = buildDay([timed('A', at(10), 60)], at(11));
    expect(day).toMatchObject({ highlight: undefined, past: 1, total: 1 });
    expect(titles(day.rows)).toEqual(['A']);
  });

  it('of overlapping events, takes the last to start; the others stay on the list as going on', () => {
    const day = buildDay(
      [timed('Longo', at(9), 240), timed('Curto', at(10), 60), timed('Depois', at(12), 60)],
      at(10, 20),
    );
    expect(day.highlight?.event.title).toBe('Curto');
    expect(titles(day.rows)).toEqual(['Longo', 'Depois']);
    expect(day.rows.map((e) => rowNote(e, at(10, 20)))).toEqual(['Agora, até 13:00', undefined]);
  });

  it('of two at the same time, shows one and lists the other', () => {
    const both = [timed('A', at(10), 60), timed('B', at(10), 30)];
    const before = buildDay(both, at(9));
    expect([before.highlight?.event.title, ...titles(before.rows)]).toEqual(['A', 'B']);
    const during = buildDay(both, at(10, 5));
    expect([during.highlight?.event.title, ...titles(during.rows)]).toEqual(['B', 'A']);
  });

  it('an event without duration lasts its minute', () => {
    const event = timed('Lembrete', at(10), 0);
    const now = only(event, at(10));
    expect(countdown(now, at(10))).toBe('Agora');
    expect(timeRange(now, at(10))).toBe('10:00');
    expect(progress(now, at(10))).toBe(1);
    expect(buildDay([event], at(10, 1)).highlight).toBeUndefined();
  });
});

describe('across midnight', () => {
  const shift = timed('Plantão', at(22, 0, 13), 14 * 60); // until 12:00 of the 14th

  it('one that began yesterday goes on today, with its day', () => {
    const now = at(8);
    const entry = only(shift, now);
    expect(timeRange(entry, now)).toBe('ontem, 22:00 – 12:00');
    expect(rowTime(entry, now)).toBe('ontem');
    expect(buildDay([shift], at(8, 0, 15)).total).toBe(0);
  });

  it('one that ends tomorrow says so, and is not repeated in tomorrow', () => {
    const party = timed('Festa', at(21), 300); // until 02:00
    const day = buildDay([timed('A', at(10), 60), party], at(9));
    expect(rowNote(day.rows[0]!, at(9))).toBe('Até amanhã, 02:00');
    expect(day.tomorrow).toEqual([]);
    expect(countdown(only(party, at(23, 30)), at(23, 30))).toBe('Agora · termina em 2 h 30 min');
  });

  it('midnight closes the day', () => {
    const late = timed('Filme', at(22), 120);
    const day = buildDay([late], at(20));
    expect(timeRange(day.highlight!, at(20))).toBe('22:00 – 00:00');
    expect(rowNote(day.highlight!, at(20))).toBeUndefined();
    expect(buildDay([late], at(0, 0, 15)).total).toBe(0);
  });

  it('one that takes the whole day counts as an all-day one', () => {
    const trip = timed('Viagem', at(8, 0, 12), 4 * 24 * 60);
    const day = buildDay([trip, timed('A', at(10), 60)], at(9));
    expect(day.allDay.map((e) => e.title)).toEqual(['Viagem']);
    expect(day.highlight?.event.title).toBe('A');
    expect(day.tomorrow).toMatchObject([{ allDay: true }]);
  });

  it('more than a day away, says the end instead of the hours', () => {
    const trip = timed('Viagem', at(8), 3 * 24 * 60);
    expect(countdown(only(trip, at(9)), at(9))).toBe('Agora · termina 17 de dezembro, 08:00');
    expect(rowTime(only(trip, at(7, 0, 17)), at(7, 0, 17))).toBe('14/12');
  });
});

describe('today and tomorrow', () => {
  it('all-day events use the date, and their end is exclusive', () => {
    const events = [wholeDays('Ontem', 13), wholeDays('Hoje', 14), wholeDays('Amanhã', 15)];
    const day = buildDay(events, at(23, 59));
    expect(day.allDay.map((e) => e.title)).toEqual(['Hoje']);
    expect(titles(day.tomorrow)).toEqual(['Amanhã']);
    expect(day).toMatchObject({ total: 1, past: 0, highlight: undefined });
  });

  it('tomorrow has the ones with a time first and nothing of the day after', () => {
    const day = buildDay(
      [timed('Cedo', at(0, 30, 15), 30), wholeDays('Feriado', 15), timed('X', at(0, 0, 16), 60)],
      at(23, 50),
    );
    expect(titles(day.tomorrow)).toEqual(['Cedo', 'Feriado']);
  });

  it('turns the day at midnight of Sao Paulo', () => {
    const events = [timed('A', at(9, 0, 15), 60)];
    expect(buildDay(events, at(23, 59))).toMatchObject({ total: 0, highlight: undefined });
    expect(buildDay(events, at(0, 0, 15)).highlight?.event.title).toBe('A');
  });
});
