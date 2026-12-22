import { describe, expect, it } from 'vitest';
import { describeCalendarProviderContract } from '../../../test/provider-contracts.js';
import { FakeCalendarProvider } from './fake-calendar-provider.js';

const NOW = new Date('2026-12-22T15:30:00Z');
const make = () => new FakeCalendarProvider({ now: () => NOW });
const week = { from: new Date('2026-12-22T00:00:00Z'), to: new Date('2026-12-29T00:00:00Z') };

describeCalendarProviderContract('fake', make, { busyRange: week });

describe('FakeCalendarProvider', () => {
  it('is deterministic for the same clock', async () => {
    expect(await make().listEvents(week)).toEqual(await make().listEvents(week));
  });

  it('includes an all-day event and filters by range', async () => {
    const events = await make().listEvents(week);
    expect(events.some((e) => e.allDay)).toBe(true);
    const first = await make().listEvents({
      from: new Date('2026-12-22T00:00:00Z'),
      to: new Date('2026-12-22T01:00:00Z'),
    });
    expect(first).toEqual([]);
  });
});
