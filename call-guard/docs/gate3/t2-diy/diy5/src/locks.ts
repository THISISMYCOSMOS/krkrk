import type { Lock } from './types.ts';

const tails = new Map<string, Promise<unknown>>();

/** In-process mutex. Does NOT protect against a second tab or process. */
export const memoryLock: Lock = (key, fn) => {
  const prev = tails.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => undefined);
  tails.set(key, tail);
  void tail.then(() => { if (tails.get(key) === tail) tails.delete(key); });
  return run;
};

/** Cross-tab / cross-worker mutex via the Web Locks API (browsers, Node 22 workers lack it). */
export const webLocks: Lock = (key, fn) => {
  const locks = (globalThis as any).navigator?.locks;
  if (!locks) throw new Error('Web Locks API not available; pass your own `lock`');
  return locks.request(`durable-private-state:${key}`, fn);
};
