import { eventBounds, getDayKey } from '@hd/shared';
import { describe, expect, it } from 'vitest';
import { describeCalendarProviderContract } from '../../../test/provider-contracts.js';
import { agendaRange } from '../calendar-integration.js';
import { FakeCalendarProvider } from './fake-calendar-provider.js';

const NOW = new Date('2026-12-22T15:30:00Z');
const make = (now = NOW) => new FakeCalendarProvider({ now: () => now });

describeCalendarProviderContract('fake', make, { busyRange: agendaRange(NOW) });

describe('FakeCalendarProvider', () => {
  it('is deterministic for the same clock', async () => {
    const range = agendaRange(NOW);
    expect(await make().listEvents(range)).toEqual(await make().listEvents(range));
  });

  it.each(['2026-12-22T03:00:00Z', '2026-12-22T15:59:59Z', '2026-12-23T02:59:00Z'])(
    'always has something now, next, all day and tomorrow (%s)',
    async (at) => {
      const now = new Date(at);
      const { events } = await make(now).listEvents(agendaRange(now));
      const timed = events.filter((e) => !e.allDay).map(eventBounds);
      expect(timed.some((e) => e.start <= now.getTime() && e.end > now.getTime())).toBe(true);
      expect(timed.filter((e) => e.start > now.getTime()).length).toBeGreaterThan(2);
      expect(events.some((e) => e.allDay && e.start === getDayKey(now))).toBe(true);
      const tomorrow = getDayKey(now.getTime() + 24 * 3_600_000);
      expect(events.some((e) => !e.allDay && getDayKey(new Date(e.start)) === tomorrow)).toBe(true);
    },
  );
});
