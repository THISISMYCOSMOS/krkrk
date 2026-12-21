// One call at a time per (contract, privateStateId).
// Browser: Web Locks API, so two tabs of the same profile also serialize.
// Elsewhere: an in-process queue.

export type LockFn = <T>(name: string, fn: () => Promise<T>) => Promise<T>;

const queues = new Map<string, Promise<unknown>>();

export const inProcessLock: LockFn = async (name, fn) => {
  const prev = queues.get(name) ?? Promise.resolve();
  let release!: () => void;
  const mine = new Promise<void>((r) => (release = r));
  const tail = prev.then(() => mine);
  queues.set(name, tail);
  await prev.catch(() => undefined);
  try {
    return await fn();
  } finally {
    release();
    if (queues.get(name) === tail) queues.delete(name);
  }
};

interface WebLocks {
  request<T>(name: string, cb: () => Promise<T>): Promise<T>;
}

export const defaultLock = (): LockFn => {
  const locks = (globalThis as { navigator?: { locks?: WebLocks } }).navigator?.locks;
  if (locks && typeof locks.request === 'function') {
    return (name, fn) => locks.request(name, fn);
  }
  return inProcessLock;
};
