import type { Task } from '@hd/shared';

/** Where tasks live (Google Tasks, a fake...). */
export interface TaskProvider {
  /** All tasks: open ones first, then done, each group in creation order. */
  listTasks(): Promise<Task[]>;
  /** Creates an open task. The title is already trimmed and non-empty. */
  addTask(title: string): Promise<Task>;
  /** Returns the updated task. Throws `AppError('NOT_FOUND')` for an unknown id. */
  setDone(id: string, done: boolean): Promise<Task>;
}
