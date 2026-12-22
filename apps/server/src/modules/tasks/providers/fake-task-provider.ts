import type { Task } from '@hd/shared';
import { AppError } from '../../../app/errors.js';
import type { TaskProvider } from '../ports.js';

/** In-memory tasks seeded with synthetic items. State lives only as long as the instance. */
export class FakeTaskProvider implements TaskProvider {
  private tasks: Task[] = [
    { id: 'fake-task-1', title: 'Comprar pão', done: false },
    { id: 'fake-task-2', title: 'Pagar a conta de luz', done: false, due: '2026-12-30' },
    { id: 'fake-task-3', title: 'Regar as plantas', done: true },
  ];
  private nextId = 4;

  listTasks(): Promise<Task[]> {
    const open = this.tasks.filter((t) => !t.done);
    const done = this.tasks.filter((t) => t.done);
    return Promise.resolve([...open, ...done].map((t) => ({ ...t })));
  }

  addTask(title: string): Promise<Task> {
    const task: Task = { id: `fake-task-${this.nextId++}`, title, done: false };
    this.tasks.push(task);
    return Promise.resolve({ ...task });
  }

  setDone(id: string, done: boolean): Promise<Task> {
    const task = this.tasks.find((t) => t.id === id);
    if (!task) return Promise.reject(new AppError('NOT_FOUND'));
    task.done = done;
    return Promise.resolve({ ...task });
  }
}
