import { describe, expect, it } from 'vitest';
import { CalendarEventSchema, DeviceCommandSchema, NowPlayingSchema, TaskSchema } from './index.js';

describe('domain schemas', () => {
  it('accepts timed and all-day events, and rejects mixed shapes', () => {
    const base = { id: 'e1', title: 'X' };
    const timed = {
      ...base,
      allDay: false,
      start: '2026-12-22T10:00:00Z',
      end: '2026-12-22T11:00:00Z',
    };
    const allDay = { ...base, allDay: true, start: '2026-12-22', end: '2026-12-23' };
    expect(CalendarEventSchema.safeParse(timed).success).toBe(true);
    expect(CalendarEventSchema.safeParse(allDay).success).toBe(true);
    expect(
      CalendarEventSchema.safeParse({ ...allDay, start: '2026-12-22T10:00:00Z' }).success,
    ).toBe(false);
    expect(CalendarEventSchema.safeParse({ ...timed, start: '2026-12-22' }).success).toBe(false);
  });

  it('validates tasks', () => {
    expect(
      TaskSchema.safeParse({ id: 't', title: 'x', done: false, due: '2026-12-30' }).success,
    ).toBe(true);
    expect(TaskSchema.safeParse({ id: 't', title: '', done: false }).success).toBe(false);
  });

  it('validates device commands by their value type', () => {
    expect(DeviceCommandSchema.safeParse({ command: 'power', value: true }).success).toBe(true);
    expect(DeviceCommandSchema.safeParse({ command: 'brightness', value: 101 }).success).toBe(
      false,
    );
    expect(DeviceCommandSchema.safeParse({ command: 'color', value: 'red' }).success).toBe(false);
    expect(DeviceCommandSchema.safeParse({ command: 'explode', value: 1 }).success).toBe(false);
  });

  it('allows now-playing without a track', () => {
    expect(NowPlayingSchema.safeParse({ playing: false, positionMs: 0 }).success).toBe(true);
  });
});
