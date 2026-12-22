import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { installGracefulShutdown } from './shutdown.js';

const setup = (close: () => Promise<unknown>, extra = {}) => {
  const source = new EventEmitter();
  const exit = vi.fn();
  const onError = vi.fn();
  const dispose = installGracefulShutdown(
    { close },
    { source: source as unknown as NodeJS.Process, exit, onError, ...extra },
  );
  return { source, exit, onError, dispose };
};

describe('installGracefulShutdown', () => {
  it('closes the app and exits 0 on SIGTERM', async () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const { source, exit } = setup(close);
    source.emit('SIGTERM');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
    expect(close).toHaveBeenCalledOnce();
  });

  it('exits 1 and reports when close fails', async () => {
    const { source, exit, onError } = setup(() => Promise.reject(new Error('x')));
    source.emit('SIGINT');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
    expect(onError).toHaveBeenCalledOnce();
  });

  it('forces the exit on a second signal', () => {
    const { source, exit } = setup(() => new Promise(() => {}));
    source.emit('SIGTERM');
    source.emit('SIGTERM');
    expect(exit).not.toHaveBeenCalled();
    source.emit('SIGINT');
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('forces the exit when close hangs past the timeout', async () => {
    const { source, exit } = setup(() => new Promise(() => {}), { timeoutMs: 10 });
    source.emit('SIGTERM');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
  });

  it('removes the listeners on dispose', () => {
    const close = vi.fn().mockResolvedValue(undefined);
    const { source, dispose } = setup(close);
    dispose();
    source.emit('SIGTERM');
    expect(close).not.toHaveBeenCalled();
  });
});
