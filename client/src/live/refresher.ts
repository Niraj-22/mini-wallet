interface RefresherOptions<T> {
  load: (signal: AbortSignal) => Promise<T>;
  onData: (data: T) => void;
  onError: () => void;
}

export interface Refresher {
  /** Load now, or once more after the running load. A burst of calls never aborts anything. */
  request(): void;
  /** Drop the running load and start a new one. */
  requestNow(): void;
  /** Load only if nothing is running. */
  poll(): void;
  dispose(): void;
}

/** Runs one load at a time and only reports the newest one. */
export function createRefresher<T>({ load, onData, onError }: RefresherOptions<T>): Refresher {
  let running: AbortController | undefined;
  let queued = false;
  let disposed = false;

  async function run() {
    if (disposed) return;
    const current = new AbortController();
    running = current;
    queued = false;
    try {
      const data = await load(current.signal);
      if (running === current) onData(data);
    } catch {
      if (running === current) onError();
    }
    if (running !== current) return;
    running = undefined;
    if (queued) void run();
  }

  return {
    request() {
      if (running) queued = true;
      else void run();
    },
    requestNow() {
      running?.abort();
      void run();
    },
    poll() {
      if (!running) void run();
    },
    dispose() {
      disposed = true;
      running?.abort();
      running = undefined;
    },
  };
}
