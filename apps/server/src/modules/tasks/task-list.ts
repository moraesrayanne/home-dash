import { MAX_MESSAGE_BYTES, type Task } from '@hd/shared';

/** The `snapshot` carries the tasks together with the agenda, which takes up to 60%. */
export const MAX_TASKS_BYTES = MAX_MESSAGE_BYTES * 0.3;
/** Kept for the done ones, or completing a task of a long list would make it vanish. */
const MAX_DONE_BYTES = MAX_TASKS_BYTES * 0.25;

/**
 * The list with one task done or open again. It goes to where the two groups meet: first of the
 * done ones, or last of the open ones until the next read brings its real place.
 */
export function withDone(tasks: readonly Task[], id: string, done: boolean): Task[] {
  const task = tasks.find((t) => t.id === id);
  if (!task || task.done === done) return [...tasks];
  const others = tasks.filter((t) => t !== task);
  return [...others.filter((t) => !t.done), { ...task, done }, ...others.filter((t) => t.done)];
}

export function withAdded(tasks: readonly Task[], task: Task): Task[] {
  return tasks.some((t) => t.id === task.id) ? [...tasks] : [task, ...tasks];
}

/** What fits in a message: the first open ones and the latest done ones. */
export function fitTasks(tasks: readonly Task[]): Task[] {
  const take = (group: Task[], limit: number) => {
    let bytes = 0;
    const kept: Task[] = [];
    for (const task of group) {
      const size = Buffer.byteLength(JSON.stringify(task)) + 1;
      if (bytes + size > limit) break;
      bytes += size;
      kept.push(task);
    }
    return { kept, bytes };
  };
  const done = take(
    tasks.filter((t) => t.done),
    MAX_DONE_BYTES,
  );
  const open = take(
    tasks.filter((t) => !t.done),
    MAX_TASKS_BYTES - done.bytes,
  );
  return [...open.kept, ...done.kept];
}
