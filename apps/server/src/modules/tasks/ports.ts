import type { Task } from '@hd/shared';

/** Where tasks live (Google Tasks, a fake...). */
export interface TaskProvider {
  /** Open tasks in the order of the user, then the ones done today, the latest first. */
  listTasks(signal?: AbortSignal): Promise<Task[]>;
  /**
   * Creates an open task, at the top. The title is already trimmed and non-empty. Never tries
   * twice by itself: see `TaskWriteError.uncertain`.
   */
  addTask(title: string, signal?: AbortSignal): Promise<Task>;
  /** Returns the updated task. Throws `AppError('NOT_FOUND')` for an unknown id. */
  setDone(id: string, done: boolean, signal?: AbortSignal): Promise<Task>;
}

/** A write that did not go through, or that nobody knows whether it did. */
export class TaskWriteError extends Error {
  constructor(
    readonly reason: 'offline' | 'rate_limited' | 'failed',
    /** The provider may have carried it out: sending it again could do it twice. */
    readonly uncertain: boolean,
  ) {
    super(`task not written: ${reason}`);
    this.name = 'TaskWriteError';
  }
}
