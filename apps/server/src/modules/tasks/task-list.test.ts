import type { Task } from '@hd/shared';
import { describe, expect, it } from 'vitest';
import { fitTasks, MAX_TASKS_BYTES, withAdded, withDone } from './task-list.js';

const task = (id: string, done = false, title = id): Task => ({ id, title, done });
const ids = (tasks: Task[]) => tasks.map((t) => t.id);

describe('withDone', () => {
  const list = [task('a'), task('b'), task('c', true)];

  it('moves a completed task to the top of the done ones, and back to the end of the open ones', () => {
    const completed = withDone(list, 'a', true);
    expect(completed).toEqual([task('b'), task('a', true), task('c', true)]);
    expect(ids(withDone(completed, 'c', false))).toEqual(['b', 'c', 'a']);
  });

  it('changes nothing when there is nothing to change', () => {
    expect(withDone(list, 'a', false)).toEqual(list);
    expect(withDone(list, 'missing', true)).toEqual(list);
  });
});

it('withAdded puts a new task first, once', () => {
  const list = withAdded([task('a')], task('b'));
  expect(ids(list)).toEqual(['b', 'a']);
  expect(withAdded(list, task('b'))).toEqual(list);
});

describe('fitTasks', () => {
  const many = (prefix: string, done: boolean) =>
    Array.from({ length: 200 }, (_, i) => task(`${prefix}${i}`, done, 'é'.repeat(100)));

  it('keeps a normal list whole', () => {
    const list = [task('a'), task('b', true)];
    expect(fitTasks(list)).toEqual(list);
  });

  it('cuts the end of each group, always leaving room for the done ones', () => {
    const kept = fitTasks([...many('open', false), ...many('done', true)]);
    const done = kept.filter((t) => t.done);
    expect(kept[0]!.id).toBe('open0');
    expect(done[0]!.id).toBe('done0');
    expect(kept.length - done.length).toBeGreaterThan(done.length);
    expect(Buffer.byteLength(JSON.stringify(kept))).toBeLessThanOrEqual(MAX_TASKS_BYTES + 2);
  });
});
