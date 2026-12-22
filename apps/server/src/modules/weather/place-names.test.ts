import type { Position } from '@hd/shared';
import { beforeEach, expect, it, vi } from 'vitest';
import { LOOKUP_GAP_MS, LOOKUP_RETRY_MS, MAX_NAMES, PlaceNames } from './place-names.js';
import type { PlaceNameProvider } from './ports.js';

// Synthetic positions, in the middle of the ocean.
const A = { latitude: 0.12, longitude: -20.57 };
const B = { latitude: 5.43, longitude: -25.88 };
const PENDING = { retryInMs: LOOKUP_GAP_MS };

let now: number;
const lookUp = vi.fn<PlaceNameProvider['getPlaceName']>();
const logger = { info: vi.fn(), warn: vi.fn() };
const build = (timeoutMs?: number) =>
  new PlaceNames({
    provider: { getPlaceName: lookUp },
    logger,
    now: () => now,
    random: () => 0,
    ...(timeoutMs ? { timeoutMs } : {}),
  });
/** Lets the lookup in progress finish. */
const settle = () => new Promise((resolve) => setImmediate(resolve));
const hang = (_position: Position, signal?: AbortSignal) =>
  new Promise<never>((_, reject) => {
    signal!.addEventListener('abort', () => reject(signal!.reason as Error));
  });

beforeEach(() => {
  now = 1_000_000;
  vi.resetAllMocks();
  lookUp.mockImplementation(({ latitude }) => Promise.resolve(`Lugar ${latitude}`));
});

it('never waits: the name comes with the next question, and is looked up once', async () => {
  const names = build();
  expect(names.get(A)).toEqual(PENDING);
  expect(names.get(A)).toEqual(PENDING);
  await settle();
  expect(names.get(A)).toEqual({ name: 'Lugar 0.12' });
  now += 365 * 24 * 60 * 60_000;
  expect(names.get(A)).toEqual({ name: 'Lugar 0.12' });
  expect(lookUp).toHaveBeenCalledTimes(1);
});

it('does not look up again a place without a name', async () => {
  lookUp.mockResolvedValue(null);
  const names = build();
  names.get(A);
  await settle();
  now += LOOKUP_GAP_MS;
  expect(names.get(A)).toEqual({});
  expect(lookUp).toHaveBeenCalledTimes(1);
});

it('looks up one place at a time, with a gap between them', async () => {
  const names = build();
  names.get(A);
  expect(names.get(B)).toEqual(PENDING);
  await settle();
  now += LOOKUP_GAP_MS - 1;
  expect(names.get(B)).toEqual(PENDING);
  expect(lookUp).toHaveBeenCalledTimes(1);
  now += 1;
  names.get(B);
  await settle();
  expect(names.get(B)).toEqual({ name: 'Lugar 5.43' });
  expect(names.get(A)).toEqual({ name: 'Lugar 0.12' });
});

it('after a failure leaves the source alone, for every place, longer each time', async () => {
  lookUp.mockRejectedValue(new Error('near 0.12,-20.57'));
  const names = build();
  names.get(A);
  await settle();
  for (const place of [A, B, A]) expect(names.get(place)).toEqual({});
  now += LOOKUP_RETRY_MS - 1;
  names.get(B);
  expect(lookUp).toHaveBeenCalledTimes(1);
  now += 1;
  names.get(A);
  await settle();
  expect(lookUp).toHaveBeenCalledTimes(2);

  lookUp.mockResolvedValue('Lugar');
  now += LOOKUP_RETRY_MS;
  names.get(A);
  expect(lookUp).toHaveBeenCalledTimes(2);
  now += LOOKUP_RETRY_MS;
  names.get(A);
  await settle();
  expect(names.get(A)).toEqual({ name: 'Lugar' });
  expect(JSON.stringify([logger.warn.mock.calls, logger.info.mock.calls])).not.toMatch(
    /0\.12|20\.57|Lugar/,
  );
});

it('gives up a lookup that takes too long', async () => {
  lookUp.mockImplementation(hang);
  const names = build(5);
  names.get(A);
  await vi.waitFor(() => expect(logger.warn).toHaveBeenCalled());
  expect(logger.warn.mock.calls[0]![0]).toMatchObject({ errorName: 'TimeoutError' });
});

it('stop ends the lookup in progress and starts no other', async () => {
  lookUp.mockImplementation(hang);
  const names = build();
  names.get(A);
  await names.stop();
  now += LOOKUP_GAP_MS;
  expect(names.get(A)).toEqual({});
  expect(lookUp).toHaveBeenCalledTimes(1);
  expect(logger.warn).not.toHaveBeenCalled();
});

it('forgets the place not used for longest when there are too many', async () => {
  const names = build();
  const ask = async (latitude: number) => {
    now += LOOKUP_GAP_MS;
    names.get({ latitude, longitude: 0 });
    await settle();
  };
  for (let i = 0; i < MAX_NAMES; i++) await ask(i);
  await ask(0); // used again: now the oldest is 1
  await ask(MAX_NAMES);
  lookUp.mockClear();
  await ask(0);
  expect(lookUp).not.toHaveBeenCalled();
  await ask(1);
  expect(lookUp).toHaveBeenCalledTimes(1);
});
