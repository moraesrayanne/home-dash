export interface ShutdownTarget {
  close(): Promise<unknown>;
}

export interface ShutdownOptions {
  signals?: NodeJS.Signals[];
  /** Forces the exit when `close()` hangs. */
  timeoutMs?: number;
  exit?: (code: number) => void;
  /** Where signals come from; defaults to `process`. Injected in tests. */
  source?: Pick<NodeJS.Process, 'once' | 'off'>;
  onError?: (error: unknown) => void;
}

/**
 * Closes the server (stops accepting, waits for in-flight requests, runs onClose hooks)
 * on SIGINT/SIGTERM. A second signal or the timeout forces the exit.
 * Returns a function that removes the listeners.
 */
export function installGracefulShutdown(
  app: ShutdownTarget,
  {
    signals = ['SIGINT', 'SIGTERM'],
    timeoutMs = 10_000,
    exit = (code) => process.exit(code),
    source = process,
    onError = (error) => console.error('shutdown failed', error),
  }: ShutdownOptions = {},
): () => void {
  let closing = false;

  const handler = (): void => {
    if (closing) {
      exit(1);
      return;
    }
    closing = true;
    const timer = setTimeout(() => exit(1), timeoutMs);
    timer.unref();
    app.close().then(
      () => {
        clearTimeout(timer);
        exit(0);
      },
      (error: unknown) => {
        clearTimeout(timer);
        onError(error);
        exit(1);
      },
    );
  };

  for (const signal of signals) source.once(signal, handler);
  return () => {
    for (const signal of signals) source.off(signal, handler);
  };
}
