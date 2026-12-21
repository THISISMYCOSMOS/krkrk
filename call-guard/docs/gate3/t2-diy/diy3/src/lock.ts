// One call or recovery at a time per (contract, private state id): across tabs of one browser
// profile with the Web Locks API when present, and always within this JS realm.

const chains = new Map<string, Promise<unknown>>();

function local<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(name) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => undefined);
  chains.set(name, tail);
  void tail.then(() => { if (chains.get(name) === tail) chains.delete(name); });
  return run;
}

export function withLock<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const locks = (globalThis as { navigator?: { locks?: { request(n: string, f: () => Promise<T>): Promise<T> } } }).navigator?.locks;
  return local(name, locks ? () => locks.request(name, fn) : fn);
}
