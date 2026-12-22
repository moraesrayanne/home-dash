import {
  AgendaSchema,
  DeviceSchema,
  NowPlayingSchema,
  PLAYER_ACTIONS,
  TaskSchema,
  WeatherSchema,
  eventBounds,
  type DeviceCommand,
} from '@hd/shared';
import { describe, expect, it } from 'vitest';
import type { CalendarProvider } from '../modules/calendar/ports.js';
import type { DeviceProvider } from '../modules/devices/ports.js';
import type { MusicProvider } from '../modules/music/ports.js';
import type { TaskProvider } from '../modules/tasks/ports.js';
import type { WeatherProvider } from '../modules/weather/ports.js';

/**
 * Reusable contract tests: call one from the test file of any implementation of a port
 * (fake or real, the real ones with their HTTP calls mocked) and pass a factory that builds
 * a fresh, isolated instance. They check the shared rules every implementation must keep.
 */

const rejectsWith = async (promise: Promise<unknown>, code: string) =>
  expect(
    await promise.then(
      () => undefined,
      (e: unknown) => e,
    ),
  ).toMatchObject({ code });

export interface CalendarContractOptions {
  /** A range the provider has at least one event in. */
  busyRange: { from: Date; to: Date };
}

export function describeCalendarProviderContract(
  name: string,
  create: () => CalendarProvider,
  { busyRange }: CalendarContractOptions,
): void {
  describe(`CalendarProvider contract: ${name}`, () => {
    it('returns valid events sorted by start', async () => {
      const agenda = await create().listEvents(busyRange);
      expect(AgendaSchema.safeParse(agenda).error).toBeUndefined();
      expect(agenda.events.length).toBeGreaterThan(0);
      expect(new Set(agenda.events.map((e) => e.id)).size).toBe(agenda.events.length);
      const starts = agenda.events.map((e) => eventBounds(e).start);
      expect(starts).toEqual([...starts].sort((a, b) => a - b));
    });

    it('returns an empty list for a range with no events', async () => {
      const far = { from: new Date('1990-01-01T00:00:00Z'), to: new Date('1990-01-02T00:00:00Z') };
      expect(await create().listEvents(far)).toEqual({ events: [], partial: false });
    });
  });
}

export function describeTaskProviderContract(name: string, create: () => TaskProvider): void {
  describe(`TaskProvider contract: ${name}`, () => {
    it('lists valid tasks, open ones first', async () => {
      const tasks = await create().listTasks();
      for (const t of tasks) expect(TaskSchema.safeParse(t).success, t.id).toBe(true);
      const firstDone = tasks.findIndex((t) => t.done);
      if (firstDone >= 0) expect(tasks.slice(firstDone).every((t) => t.done)).toBe(true);
    });

    it('adds an open task that then shows up in the list', async () => {
      const provider = create();
      const added = await provider.addTask('Tarefa nova');
      expect(TaskSchema.safeParse(added).success).toBe(true);
      expect(added).toMatchObject({ title: 'Tarefa nova', done: false });
      expect((await provider.listTasks()).map((t) => t.id)).toContain(added.id);
    });

    it('toggles done in both directions and keeps the id', async () => {
      const provider = create();
      const { id } = await provider.addTask('Alternar');
      expect(await provider.setDone(id, true)).toMatchObject({ id, done: true });
      expect(await provider.setDone(id, false)).toMatchObject({ id, done: false });
    });

    it('rejects an unknown id with NOT_FOUND', async () => {
      await rejectsWith(create().setDone('does-not-exist', true), 'NOT_FOUND');
    });
  });
}

export function describeDeviceProviderContract(name: string, create: () => DeviceProvider): void {
  describe(`DeviceProvider contract: ${name}`, () => {
    it('lists valid devices with unique ids', async () => {
      const devices = await create().listDevices();
      expect(devices.length).toBeGreaterThan(0);
      for (const d of devices) expect(DeviceSchema.safeParse(d).success, d.id).toBe(true);
      expect(new Set(devices.map((d) => d.id)).size).toBe(devices.length);
    });

    it('applies a power command and reports the new state', async () => {
      const provider = create();
      const target = (await provider.listDevices()).find((d) => d.capabilities.includes('power'))!;
      const command: DeviceCommand = { command: 'power', value: !target.state.on };
      const updated = await provider.sendCommand(target.id, command);
      expect(DeviceSchema.safeParse(updated).success).toBe(true);
      expect(updated.state.on).toBe(!target.state.on);
      const listed = (await provider.listDevices()).find((d) => d.id === target.id);
      expect(listed?.state.on).toBe(updated.state.on);
    });

    it('rejects a command the device lacks the capability for', async () => {
      const provider = create();
      const plain = (await provider.listDevices()).find((d) => !d.capabilities.includes('color'));
      if (!plain) return;
      await rejectsWith(
        provider.sendCommand(plain.id, { command: 'color', value: '#112233' }),
        'BAD_REQUEST',
      );
    });

    it('rejects an unknown device with NOT_FOUND', async () => {
      await rejectsWith(
        create().sendCommand('nope', { command: 'power', value: true }),
        'NOT_FOUND',
      );
    });
  });
}

export function describeMusicProviderContract(name: string, create: () => MusicProvider): void {
  describe(`MusicProvider contract: ${name}`, () => {
    it('reports a valid now-playing state', async () => {
      expect(NowPlayingSchema.safeParse(await create().getNowPlaying()).success).toBe(true);
    });

    it('play and pause change the playing flag', async () => {
      const provider = create();
      expect((await provider.control('play')).playing).toBe(true);
      expect((await provider.control('pause')).playing).toBe(false);
    });

    it('answers every action with a valid state', async () => {
      const provider = create();
      for (const action of PLAYER_ACTIONS) {
        expect(NowPlayingSchema.safeParse(await provider.control(action)).success, action).toBe(
          true,
        );
      }
    });
  });
}

export function describeWeatherProviderContract(
  name: string,
  create: () => WeatherProvider,
  now: Date,
): void {
  describe(`WeatherProvider contract: ${name}`, () => {
    it('returns a valid forecast of 12 consecutive hours, starting at the current one', async () => {
      const weather = await create().getWeather({ latitude: 0.12, longitude: -20.57 });
      expect(WeatherSchema.safeParse(weather).success).toBe(true);
      expect(weather.hourly).toHaveLength(12);
      const times = weather.hourly.map((h) => Date.parse(h.time));
      const start = Math.floor(now.getTime() / 3_600_000) * 3_600_000;
      expect(times).toEqual(times.map((_, i) => start + i * 3_600_000));
    });
  });
}
