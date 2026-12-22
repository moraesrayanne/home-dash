import type { Timers } from '../platform/scheduler/index.js';

interface Scheduled {
  id: number;
  at: number;
  fn: () => void;
}

/**
 * Hand-driven clock for the scheduler: `advance(ms)` runs every timer that falls due, in
 * order, letting promises settle between them. Nothing waits in real time.
 */
export class FakeTimers implements Timers {
  private time = 1_000_000;
  private nextId = 1;
  private queue: Scheduled[] = [];

  readonly now = (): number => this.time;

  get pending(): number {
    return this.queue.length;
  }

  setTimer(fn: () => void, ms: number): unknown {
    const id = this.nextId++;
    this.queue.push({ id, at: this.time + ms, fn });
    return id;
  }

  clearTimer(handle: unknown): void {
    this.queue = this.queue.filter((t) => t.id !== handle);
  }

  /** Lets pending promise callbacks run. */
  async flush(): Promise<void> {
    for (let i = 0; i < 5; i++) await new Promise<void>((resolve) => setImmediate(resolve));
  }

  async advance(ms: number): Promise<void> {
    const target = this.time + ms;
    await this.flush();
    for (;;) {
      const due = this.queue
        .filter((t) => t.at <= target)
        .sort((a, b) => a.at - b.at || a.id - b.id)[0];
      if (!due) break;
      this.queue = this.queue.filter((t) => t !== due);
      this.time = Math.max(this.time, due.at);
      due.fn();
      await this.flush();
    }
    this.time = target;
    await this.flush();
  }
}
