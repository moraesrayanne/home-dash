import type { Task } from '@hd/shared';
import { AppError } from '../../../app/errors.js';
import type { TaskProvider } from '../ports.js';
import { withAdded, withDone } from '../task-list.js';

/** In-memory tasks seeded with synthetic items. State lives only as long as the instance. */
export class FakeTaskProvider implements TaskProvider {
  private tasks: Task[] = [
    { id: 'fake-task-1', title: 'Comprar pão', done: false },
    { id: 'fake-task-2', title: 'Pagar a conta de luz', done: false, due: '2026-12-30' },
    { id: 'fake-task-3', title: 'Regar as plantas', done: true },
  ];
  private nextId = 4;

  listTasks(): Promise<Task[]> {
    return Promise.resolve(this.tasks.map((t) => ({ ...t })));
  }

  addTask(title: string): Promise<Task> {
    const task: Task = { id: `fake-task-${this.nextId++}`, title, done: false };
    this.tasks = withAdded(this.tasks, task);
    return Promise.resolve({ ...task });
  }

  setDone(id: string, done: boolean): Promise<Task> {
    this.tasks = withDone(this.tasks, id, done);
    const task = this.tasks.find((t) => t.id === id);
    return task ? Promise.resolve({ ...task }) : Promise.reject(new AppError('NOT_FOUND'));
  }
}
