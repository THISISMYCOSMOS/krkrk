// Web Locks (1.2.6). Browsers: navigator.locks (shared between tabs of one origin). Node has no navigator.locks:
// memoryLocks() is the same semantics inside ONE process (shared/exclusive, FIFO, ifAvailable), for Node apps and tests.
// REPORT 2026-12-22 §2 바: memoryLocks() returns ONE lock table per process (as navigator.locks is one per origin), so
// two vaults on the same store in one process serialize even when each is made with its own memoryLocks() call (the
// README's Node line). Lock names carry the store name (`call-guard-vault:<name>:…`); vaults on other stores share
// the table but no names, except two stores with the same name, which then wait for each other (never a lost write).
import type { LockManagerLike } from './types.ts';

export function webLocks(): LockManagerLike | undefined {
  const l = (globalThis as any).navigator?.locks;
  return l?.request ? l : undefined;
}

// One table per process, across copies of this package too (a second copy finds the first one's manager).
const SHARED = Symbol.for('@proof-kit/call-guard/vault:memoryLocks');

/** The process-wide lock manager for Node (one table, like navigator.locks for an origin). Every call returns the same one. */
export function memoryLocks(): LockManagerLike {
  const g = globalThis as Record<symbol, LockManagerLike | undefined>;
  return (g[SHARED] ??= isolatedLocks());
}

type Mode = 'shared' | 'exclusive';
/**
 * A lock table of its own. Not exported from the package: two vaults on one store with two of these lose writes
 * (REPORT §2 바); test/vault.unit.ts uses it only to pin that this is what memoryLocks() no longer does.
 */
export function isolatedLocks(): LockManagerLike {
  type Held = { mode: Mode; lose?: () => void };
  const names = new Map<string, { held: Held[]; queue: { h: Held; go: () => void }[] }>();
  const slot = (n: string) => { let s = names.get(n); if (!s) names.set(n, (s = { held: [], queue: [] })); return s; };
  const fits = (s: ReturnType<typeof slot>, mode: Mode) => s.held.length === 0 || (mode === 'shared' && s.held.every((h) => h.mode === 'shared'));
  const pump = (n: string) => {
    const s = slot(n);
    while (s.queue.length && fits(s, s.queue[0].h.mode)) { const w = s.queue.shift()!; s.held.push(w.h); w.go(); }
    if (!s.held.length && !s.queue.length) names.delete(n);   // a process-wide table must not grow with every key
  };
  return {
    async request(name, opts, cb) {
      const h: Held = { mode: (opts.mode ?? 'exclusive') as Mode }; const s = slot(name);
      const lost = new Promise<never>((_, no) => { h.lose = () => no(Object.assign(new Error('The lock was stolen by another request.'), { name: 'AbortError' })); }); lost.catch(() => {});
      if (opts.steal) { for (const x of s.held.splice(0)) x.lose!(); s.held.push(h); } // (what they run goes on, without the lock)
      else if (opts.ifAvailable) {
        if (s.queue.length || !fits(s, h.mode)) return cb(null);
        s.held.push(h);
      } else {
        await new Promise<void>((go) => { s.queue.push({ h, go }); pump(name); });
      }
      try { return await Promise.race([cb(h), lost]); } finally { const i = s.held.indexOf(h); if (i >= 0) s.held.splice(i, 1); pump(name); }
    },
    async query() { return { held: [...names].flatMap(([name, s]) => s.held.map(({ mode }) => ({ name, mode }))) }; },
  };
}
