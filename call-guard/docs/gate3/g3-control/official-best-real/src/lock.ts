interface LockManagerLike {
  request<T>(name: string, options: { mode: 'exclusive' }, fn: () => Promise<T>): Promise<T>;
}

/** An in-process lock table: one queue per name. A page or process that dies takes its table with it. */
export function createLocalLock() {
  const chains = new Map<string, Promise<void>>();
  return async function localLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
    const prev = chains.get(name) ?? Promise.resolve();
    let release!: () => void;
    const mine = new Promise<void>((r) => (release = r));
    const tail = prev.then(() => mine);
    chains.set(name, tail);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (chains.get(name) === tail) chains.delete(name);
    }
  };
}

const local = createLocalLock();

/**
 * Runs `fn` while holding the named lock. In a browser this is the Web Locks API, so two tabs of the
 * same DApp take turns (and a closed or reloaded tab releases its locks); elsewhere an in-process queue.
 */
export function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const locks = (globalThis as { navigator?: { locks?: LockManagerLike } }).navigator?.locks;
  if (locks?.request) return locks.request(name, { mode: 'exclusive' }, fn);
  return local(name, fn);
}
