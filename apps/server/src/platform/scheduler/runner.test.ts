import { fileURLToPath } from 'node:url';
import type { IntegrationState, View } from '@hd/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeTaskProvider } from '../../modules/tasks/providers/fake-task-provider.js';
import { ReauthRequiredError } from '../../core/index.js';
import { FakeTimers } from '../../test/fake-timers.js';
import { createCacheStore } from '../cache/index.js';
import { openAndMigrate, type DbHandle } from '../db/index.js';
import { WsHub } from '../ws-hub/index.js';
import { IntegrationRunner, type IntegrationSpec } from './index.js';

const MIGRATIONS = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const MIN = 60_000;

let handle: DbHandle;
let clock: FakeTimers;
let hub: WsHub;
let sent: Array<{ type: string; payload: IntegrationState }>;
let runners: IntegrationRunner[];
let current: IntegrationRunner | undefined;

beforeEach(() => {
  handle = openAndMigrate(':memory:', MIGRATIONS);
  clock = new FakeTimers();
  sent = [];
  runners = [];
  current = undefined;
  hub = new WsHub({ now: clock.now, onViewChanged: (_c, view) => current?.onViewChanged(view) });
});
afterEach(async () => {
  await Promise.all(runners.map((r) => r.stop()));
  handle.close();
});

/** Connects a fake tablet and returns a way to set its screen. */
async function tablet(): Promise<{ setView(view: View): Promise<void> }> {
  const client = await hub.connect('tablet', {
    send: (data) => {
      const m = JSON.parse(data) as { type: string; payload: IntegrationState };
      if (m.type.endsWith('.updated')) sent.push(m);
    },
    close: () => undefined,
  });
  return {
    async setView(view) {
      await hub.receive(client, JSON.stringify({ type: 'view.changed', payload: { view }, ts: 1 }));
    },
  };
}

function makeRunner(
  integrations: IntegrationSpec[],
  extra: Partial<ConstructorParameters<typeof IntegrationRunner>[0]> = {},
) {
  const runner = new IntegrationRunner({
    integrations,
    cache: createCacheStore(handle.db),
    hub,
    now: clock.now,
    timers: clock,
    random: () => 0,
    ...extra,
  });
  runners.push(runner);
  current = runner;
  return runner;
}

const mainSpec = (
  fetch: IntegrationSpec['fetch'],
  extra: Partial<IntegrationSpec> = {},
): IntegrationSpec => ({
  key: 'calendar',
  message: 'calendar.updated',
  intervalMs: 15 * MIN,
  fetch,
  ...extra,
});

describe('polling', () => {
  it('runs right away, caches the value and publishes it as ok', async () => {
    await tablet();
    const runner = makeRunner([mainSpec(() => Promise.resolve({ t: 1 }))]);
    runner.start();
    await clock.advance(0);

    const state = runner.get('calendar')!;
    expect(state.status).toBe('ok');
    expect(state.fetchedAt).toBe(clock.now());
    expect(sent).toHaveLength(1);
    expect(sent[0]!.type).toBe('calendar.updated');
    expect(sent[0]!.payload.status).toBe('ok');
    expect(createCacheStore(handle.db).get('calendar')?.fetchedAt).toBe(clock.now());
  });

  it('repeats at each integration interval', async () => {
    const tasks = new FakeTaskProvider();
    const fetchTasks = vi.fn(() => tasks.listTasks());
    const fetchMain = vi.fn(() => Promise.resolve({ t: 1 }));
    const runner = makeRunner([
      { key: 'tasks', message: 'tasks.updated', intervalMs: 2 * MIN, fetch: fetchTasks },
      mainSpec(fetchMain),
    ]);
    runner.start();
    await clock.advance(0);
    await clock.advance(10 * MIN);
    expect(fetchTasks).toHaveBeenCalledTimes(6); // 0, 2, 4, 6, 8, 10 min
    expect(fetchMain).toHaveBeenCalledTimes(1);
    await clock.advance(5 * MIN);
    expect(fetchMain).toHaveBeenCalledTimes(2);
  });

  it('never overlaps runs of the same integration', async () => {
    let active = 0;
    let maxActive = 0;
    let calls = 0;
    const release: Array<() => void> = [];
    const runner = makeRunner([
      {
        key: 'tasks',
        message: 'tasks.updated',
        intervalMs: 1_000,
        timeoutMs: 10 * MIN,
        fetch: () => {
          calls++;
          active++;
          maxActive = Math.max(maxActive, active);
          return new Promise((resolve) =>
            release.push(() => {
              active--;
              resolve([]);
            }),
          );
        },
      },
    ]);
    runner.start();
    await clock.advance(30_000); // many intervals pass while the first call is slow
    const joined = runner.runNow('tasks'); // a manual run joins the one in progress
    expect(calls).toBe(1);
    release.shift()!();
    await joined;
    await clock.advance(1_000);
    expect(calls).toBe(2);
    expect(maxActive).toBe(1);
  });

  it('stops cleanly: no timers left, in-flight run aborted and discarded', async () => {
    let signal: AbortSignal | undefined;
    const runner = makeRunner([
      mainSpec((s) => {
        signal = s;
        return new Promise(() => undefined); // never answers
      }),
    ]);
    runner.start();
    await clock.advance(0);
    await runner.stop();
    expect(signal?.aborted).toBe(true);
    expect(clock.pending).toBe(0);
    expect(runner.get('calendar')).toBeUndefined();
    expect(sent).toHaveLength(0);
    expect(createCacheStore(handle.db).get('calendar')).toBeUndefined();
    await clock.advance(60 * MIN);
    expect(sent).toHaveLength(0);
  });

  it('does not publish or cache a result that arrives after stop', async () => {
    let resolve!: (v: unknown) => void;
    const runner = makeRunner([mainSpec(() => new Promise((r) => (resolve = r)))]);
    runner.start();
    await clock.advance(0);
    const stopped = runner.stop();
    resolve({ late: true });
    await stopped;
    expect(createCacheStore(handle.db).get('calendar')).toBeUndefined();
  });
});

describe('cache', () => {
  const seed = (fetchedAt: number) =>
    createCacheStore(handle.db).set('calendar', { t: 20 }, fetchedAt);

  it('serves the cached value at once after a restart, before any fetch (hit)', () => {
    seed(clock.now() - MIN);
    const runner = makeRunner([mainSpec(() => new Promise(() => undefined))]);
    expect(runner.snapshot()).toEqual({
      calendar: { status: 'ok', fetchedAt: clock.now() - MIN, data: { t: 20 } },
    });
  });

  it('has nothing to serve on a miss: the key is absent from the snapshot', () => {
    const runner = makeRunner([mainSpec(() => new Promise(() => undefined))]);
    expect(runner.snapshot()).toEqual({});
  });

  it('marks an expired value stale (older than 3 intervals)', () => {
    seed(clock.now() - 46 * MIN);
    const runner = makeRunner([mainSpec(() => new Promise(() => undefined))]);
    expect(runner.get('calendar')).toMatchObject({ status: 'stale', cause: 'expired' });
  });

  it('turns ok into stale as time passes, with no fetch', async () => {
    seed(clock.now());
    const runner = makeRunner([
      mainSpec(() => new Promise(() => undefined), { staleAfterMs: 5 * MIN }),
    ]);
    expect(runner.get('calendar')?.status).toBe('ok');
    await clock.advance(6 * MIN);
    expect(runner.get('calendar')?.status).toBe('stale');
  });

  it('refreshes right after a restart and replaces the cached value', async () => {
    seed(clock.now() - 10 * MIN);
    const runner = makeRunner([mainSpec(() => Promise.resolve({ t: 25 }))]);
    runner.start();
    await clock.advance(0);
    expect(runner.get('calendar')).toEqual({
      status: 'ok',
      fetchedAt: clock.now(),
      data: { t: 25 },
    });
  });

  it('delivers the cache in the hub snapshot to a new tablet', async () => {
    seed(clock.now());
    const runner = makeRunner([mainSpec(() => new Promise(() => undefined))]);
    const frames: string[] = [];
    const snapshotHub = new WsHub({ now: clock.now, snapshot: () => runner.snapshot() });
    await snapshotHub.connect('tablet', { send: (d) => frames.push(d), close: () => undefined });
    const snapshot = JSON.parse(frames[0]!) as {
      type: string;
      payload: Record<string, IntegrationState>;
    };
    expect(snapshot.type).toBe('snapshot');
    expect(snapshot.payload['calendar']).toMatchObject({ status: 'ok', data: { t: 20 } });
  });

  it('ignores a cache that cannot be read and still works', async () => {
    const broken = {
      get: () => {
        throw new Error('disk');
      },
      set: () => undefined,
      delete: () => undefined,
    };
    const runner = makeRunner([mainSpec(() => Promise.resolve(1))], { cache: broken });
    runner.start();
    await clock.advance(0);
    expect(runner.get('calendar')?.status).toBe('ok');
  });

  it('keeps serving a good fetch when the cache write fails', async () => {
    const broken = {
      get: () => undefined,
      set: () => {
        throw new Error('disk full');
      },
      delete: () => undefined,
    };
    const runner = makeRunner([mainSpec(() => Promise.resolve(1))], { cache: broken });
    runner.start();
    await clock.advance(0);
    expect(runner.get('calendar')).toMatchObject({ status: 'ok', data: 1 });
  });
});

describe('failure and recovery', () => {
  it('delivers the last value as stale when the provider throws, and the others carry on', async () => {
    await tablet();
    let broken = false;
    const tasks = new FakeTaskProvider();
    const runner = makeRunner([
      mainSpec(() => (broken ? Promise.reject(new Error('api down')) : Promise.resolve({ t: 1 }))),
      {
        key: 'tasks',
        message: 'tasks.updated',
        intervalMs: 2 * MIN,
        fetch: () => tasks.listTasks(),
      },
    ]);
    runner.start();
    await clock.advance(0);
    const goodData = runner.get('calendar')!.data;

    broken = true;
    await clock.advance(15 * MIN);
    const state = runner.get('calendar')!;
    expect(state.status).toBe('stale');
    expect(state.cause).toBe('provider_error');
    expect(state.data).toEqual(goodData); // failure does not erase the last value
    expect(createCacheStore(handle.db).get('calendar')?.value).toEqual(goodData);
    expect(sent.filter((m) => m.type === 'calendar.updated').at(-1)?.payload.status).toBe('stale');
    expect(runner.get('tasks')?.status).toBe('ok');
    expect(sent.filter((m) => m.type === 'tasks.updated').length).toBeGreaterThan(3);
  });

  it('reports error, with no data, when it fails before ever having a value', async () => {
    const runner = makeRunner([mainSpec(() => Promise.reject(new Error('nope')))]);
    runner.start();
    await clock.advance(0);
    expect(runner.get('calendar')).toEqual({
      status: 'error',
      fetchedAt: null,
      data: null,
      cause: 'provider_error',
    });
  });

  it('recovers to ok on the next success', async () => {
    let broken = true;
    const runner = makeRunner([
      mainSpec(() => (broken ? Promise.reject(new Error('x')) : Promise.resolve({ t: 1 })), {
        intervalMs: MIN,
      }),
    ]);
    runner.start();
    await clock.advance(0);
    expect(runner.get('calendar')?.status).toBe('error');
    broken = false;
    await clock.advance(MIN);
    expect(runner.get('calendar')).toMatchObject({ status: 'ok', data: { t: 1 } });
    expect(runner.get('calendar')).not.toHaveProperty('cause');
  });

  it('times out a provider that hangs and keeps the last value', async () => {
    let hang = false;
    const runner = makeRunner([
      mainSpec(() => (hang ? new Promise(() => undefined) : Promise.resolve({ t: 1 })), {
        intervalMs: MIN,
        timeoutMs: 5_000,
      }),
    ]);
    runner.start();
    await clock.advance(0);
    hang = true;
    await clock.advance(MIN);
    expect(runner.get('calendar')?.status).toBe('ok'); // attempt still running
    await clock.advance(5_000);
    expect(runner.get('calendar')).toMatchObject({
      status: 'stale',
      cause: 'timeout',
      data: { t: 1 },
    });
  });

  it('aborts the signal on timeout', async () => {
    let signal: AbortSignal | undefined;
    const runner = makeRunner([
      mainSpec(
        (s) => {
          signal = s;
          return new Promise(() => undefined);
        },
        { timeoutMs: 1_000 },
      ),
    ]);
    runner.start();
    await clock.advance(1_000);
    expect(signal?.aborted).toBe(true);
  });

  it('survives a provider that throws synchronously', async () => {
    const runner = makeRunner([
      mainSpec(() => {
        throw new Error('sync');
      }),
    ]);
    runner.start();
    await clock.advance(0);
    expect(runner.get('calendar')?.status).toBe('error');
  });

  it('never logs what an integration returned or its error text', async () => {
    const logs: string[] = [];
    const logger = {
      info: (o: object, m: string) => logs.push(JSON.stringify([o, m])),
      warn: (o: object, m: string) => logs.push(JSON.stringify([o, m])),
    };
    let fail = false;
    const runner = makeRunner(
      [
        mainSpec(
          () =>
            fail
              ? Promise.reject(new Error('token=SECRET'))
              : Promise.resolve({ secret: 'PAYLOAD' }),
          { intervalMs: MIN },
        ),
      ],
      { logger },
    );
    runner.start();
    await clock.advance(0);
    fail = true;
    await clock.advance(MIN);
    expect(logs.length).toBeGreaterThanOrEqual(2);
    const all = logs.join('\n');
    expect(all).not.toContain('PAYLOAD');
    expect(all).not.toContain('SECRET');
    expect(all).toContain('"key":"calendar"');
  });
});

describe('backoff and circuit breaker', () => {
  it('waits longer after each failure, never calling faster than the interval', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('down')));
    const runner = makeRunner([mainSpec(fetch, { intervalMs: 10_000 })], {
      policy: { jitter: 0, breakerThreshold: 99, maxBackoffMs: 80_000 },
    });
    runner.start();
    await clock.advance(0); // attempt 1 at t=0, fails -> wait 10s
    expect(fetch).toHaveBeenCalledTimes(1);
    await clock.advance(9_999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await clock.advance(1); // attempt 2 at t=10s, fails -> wait 20s
    expect(fetch).toHaveBeenCalledTimes(2);
    await clock.advance(19_999);
    expect(fetch).toHaveBeenCalledTimes(2);
    await clock.advance(1); // attempt 3 at t=30s -> wait 40s
    expect(fetch).toHaveBeenCalledTimes(3);
    await clock.advance(40_000); // attempt 4 at t=70s -> wait 80s (cap)
    expect(fetch).toHaveBeenCalledTimes(4);
    await clock.advance(80_000); // attempt 5 -> still 80s
    expect(fetch).toHaveBeenCalledTimes(5);
    await clock.advance(79_999);
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it('applies jitter to the wait', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('down')));
    const runner = makeRunner([mainSpec(fetch, { intervalMs: 10_000 })], {
      random: () => 0.5,
      policy: { jitter: 0.2 },
    });
    runner.start();
    await clock.advance(0);
    await clock.advance(10_999);
    expect(fetch).toHaveBeenCalledTimes(1);
    await clock.advance(1); // 10s + 10% jitter
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('returns to the normal interval after a success', async () => {
    let fail = true;
    const fetch = vi.fn(() => (fail ? Promise.reject(new Error('x')) : Promise.resolve(1)));
    const runner = makeRunner([mainSpec(fetch, { intervalMs: 10_000 })], {
      policy: { jitter: 0 },
    });
    runner.start();
    await clock.advance(0); // fail, wait 10s
    await clock.advance(10_000); // fail, wait 20s
    fail = false;
    await clock.advance(20_000); // success, wait 10s
    expect(fetch).toHaveBeenCalledTimes(3);
    await clock.advance(10_000);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('opens the circuit after repeated failures: long cooldown and cause circuit_open', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('down')));
    const runner = makeRunner([mainSpec(fetch, { intervalMs: 1_000 })], {
      policy: { jitter: 0, breakerThreshold: 3, breakerCooldownMs: 10 * MIN, maxBackoffMs: 4_000 },
    });
    runner.start();
    await clock.advance(0); // 1
    await clock.advance(1_000); // 2
    await clock.advance(2_000); // 3 -> circuit opens
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(runner.get('calendar')?.cause).toBe('circuit_open');
    await clock.advance(10 * MIN - 1);
    expect(fetch).toHaveBeenCalledTimes(3);
    await clock.advance(1); // trial call after the cooldown
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe('view window', () => {
  const playerSpec = (fetch: IntegrationSpec['fetch']): IntegrationSpec => ({
    key: 'player',
    message: 'player.updated',
    intervalMs: 3_000,
    views: ['home'],
    fetch,
  });

  it('does not call the provider while no tablet shows the screen', async () => {
    const fetch = vi.fn(() => Promise.resolve({ playing: false }));
    const t = await tablet();
    await t.setView('pc');
    const runner = makeRunner([playerSpec(fetch)]);
    runner.start();
    await clock.advance(60_000);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('refreshes at once when the screen opens, then polls at the interval', async () => {
    const fetch = vi.fn(() => Promise.resolve({ playing: true }));
    const t = await tablet();
    const runner = makeRunner([playerSpec(fetch)]);
    runner.start();
    await clock.advance(30_000);
    expect(fetch).not.toHaveBeenCalled();

    await t.setView('home');
    await clock.advance(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    await clock.advance(3_000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(runner.get('player')?.status).toBe('ok');
  });

  it('stops polling when the tablet leaves the screen', async () => {
    const fetch = vi.fn(() => Promise.resolve({ playing: true }));
    const t = await tablet();
    await t.setView('home');
    const runner = makeRunner([playerSpec(fetch)]);
    runner.start();
    await clock.advance(6_000);
    const before = fetch.mock.calls.length;
    expect(before).toBeGreaterThanOrEqual(2);
    await t.setView('agenda');
    await clock.advance(3_000); // a run may already be due
    const after = fetch.mock.calls.length;
    await clock.advance(60_000);
    expect(fetch.mock.calls.length).toBe(after);
  });

  it('does not refresh again when the screen reopens inside the minimum gap', async () => {
    const fetch = vi.fn(() => Promise.resolve(1));
    const t = await tablet();
    const runner = makeRunner([playerSpec(fetch)], { minRefreshGapMs: 10_000 });
    runner.start();
    await t.setView('home');
    await clock.advance(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    await t.setView('agenda');
    await t.setView('home');
    await clock.advance(0);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not skip the backoff of a failing integration when the screen opens', async () => {
    const fetch = vi.fn(() => Promise.reject(new Error('down')));
    const t = await tablet();
    await t.setView('home');
    const runner = makeRunner([playerSpec(fetch)], { minRefreshGapMs: 0, policy: { jitter: 0 } });
    runner.start();
    await clock.advance(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    await t.setView('agenda');
    await t.setView('home'); // would refresh a healthy integration; this one waits its backoff
    await clock.advance(0);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('account changes', () => {
  const cached = () => createCacheStore(handle.db).get('calendar');

  it('restart erases the value at once and ignores the run of the previous account', async () => {
    await tablet();
    const answers: Array<(value: unknown) => void> = [];
    const runner = makeRunner([mainSpec(() => new Promise((resolve) => answers.push(resolve)))]);
    runner.start();
    await clock.advance(0);
    answers[0]!('first');
    await clock.flush();
    expect(cached()?.value).toBe('first');

    void runner.runNow('calendar');
    await clock.flush();
    const restarted = runner.restart('calendar');
    expect(runner.get('calendar')).toBeUndefined();
    expect(cached()).toBeUndefined();
    await clock.flush();
    answers[1]!('of the old account');
    await clock.flush();
    expect(runner.get('calendar')).toBeUndefined();

    answers[2]!('of the new account');
    await restarted;
    expect(runner.get('calendar')).toMatchObject({ status: 'ok', data: 'of the new account' });
    expect(sent.map((m) => m.payload.data)).toEqual(['first', 'of the new account']);
    expect(clock.pending).toBe(1); // a single schedule, not one for each run
  });

  it('restart after stop only erases', async () => {
    const fetch = vi.fn(() => Promise.resolve(1));
    const runner = makeRunner([mainSpec(fetch)]);
    runner.start();
    await clock.advance(0);
    await runner.stop();
    await runner.restart('calendar');
    expect(cached()).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('keeps the last value as needs_reauth, without backing off or opening the circuit', async () => {
    let ended = false;
    const fetch = vi.fn(() =>
      ended ? Promise.reject(new ReauthRequiredError()) : Promise.resolve({ t: 1 }),
    );
    const runner = makeRunner([mainSpec(fetch, { intervalMs: MIN })]);
    runner.start();
    await clock.advance(0);
    ended = true;
    await clock.advance(10 * MIN);
    expect(runner.get('calendar')).toMatchObject({
      status: 'stale',
      cause: 'needs_reauth',
      data: { t: 1 },
    });
    expect(fetch).toHaveBeenCalledTimes(11);
  });
});

describe('refreshOn and a changing interval', () => {
  it('polls on every screen and also refreshes when one opens', async () => {
    const screen = await tablet();
    const fetch = vi.fn(() => Promise.resolve(1));
    const runner = makeRunner([mainSpec(fetch, { refreshOn: ['agenda'], intervalMs: MIN })]);
    runner.start();
    await clock.advance(0);
    await clock.advance(MIN);
    expect(fetch).toHaveBeenCalledTimes(2);
    await clock.advance(30_000);
    await screen.setView('pc');
    expect(fetch).toHaveBeenCalledTimes(2);
    await screen.setView('agenda');
    await clock.flush();
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('follows an interval that changes', async () => {
    let interval = MIN;
    const fetch = vi.fn(() => Promise.resolve(1));
    const runner = makeRunner([mainSpec(fetch, { intervalMs: () => interval })]);
    runner.start();
    await clock.advance(0);
    interval = 5 * MIN;
    await clock.advance(MIN);
    await clock.advance(4 * MIN);
    expect(fetch).toHaveBeenCalledTimes(2);
    await clock.advance(MIN);
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});

describe('values changed by a write', () => {
  it('update replaces the value here and in the cache, keeping its age and status', async () => {
    await tablet();
    let works = true;
    const runner = makeRunner([
      mainSpec(() => (works ? Promise.resolve('read') : Promise.reject(new Error('down')))),
    ]);
    runner.update('calendar', 'too early');
    expect(runner.get('calendar')).toBeUndefined();
    runner.start();
    await clock.advance(0);
    const { fetchedAt } = runner.get('calendar')!;
    works = false;
    await clock.advance(MIN);
    await runner.runNow('calendar');

    runner.update('calendar', 'written');
    expect(sent.at(-1)!.payload).toMatchObject({ status: 'stale', data: 'written', fetchedAt });
    expect(createCacheStore(handle.db).get('calendar')).toEqual({ value: 'written', fetchedAt });

    await runner.stop();
    runner.update('calendar', 'too late');
    expect(runner.get('calendar')!.data).toBe('written');
  });

  it('accept has the last word on a read, unless the read was discarded', async () => {
    const accept = vi.fn((value: unknown) => `${String(value)}!`);
    const onForget = vi.fn();
    let answer!: (value: string) => void;
    const runner = makeRunner([
      mainSpec(() => new Promise((resolve) => (answer = resolve)), { accept, onForget }),
    ]);
    runner.start();
    await clock.advance(0);
    const old = answer;
    void runner.restart('calendar');
    await clock.flush();
    expect(onForget).toHaveBeenCalledTimes(1);
    old('old');
    answer('new');
    await clock.flush();
    expect(accept.mock.calls).toEqual([['new']]);
    expect(runner.get('calendar')!.data).toBe('new!');
  });
});
