// Web Locks (1.2.6). Browsers: navigator.locks (shared between tabs of one origin). Node has no navigator.locks:
// memoryLocks() is the same semantics inside ONE process (shared/exclusive, FIFO, ifAvailable), for Node apps and tests.
import type { LockManagerLike } from './types.ts';

export function webLocks(): LockManagerLike | undefined {
  const l = (globalThis as any).navigator?.locks;
  return l?.request ? l : undefined;
}

type Mode = 'shared' | 'exclusive';
export function memoryLocks(): LockManagerLike {
  const names = new Map<string, { held: { mode: Mode }[]; queue: { h: { mode: Mode }; go: () => void }[] }>();
  const slot = (n: string) => { let s = names.get(n); if (!s) names.set(n, (s = { held: [], queue: [] })); return s; };
  const fits = (s: ReturnType<typeof slot>, mode: Mode) => s.held.length === 0 || (mode === 'shared' && s.held.every((h) => h.mode === 'shared'));
  const pump = (n: string) => {
    const s = slot(n);
    while (s.queue.length && fits(s, s.queue[0].h.mode)) { const w = s.queue.shift()!; s.held.push(w.h); w.go(); }
  };
  return {
    async request(name, opts, cb) {
      const h = { mode: (opts.mode ?? 'exclusive') as Mode }; const s = slot(name);
      if (opts.ifAvailable) {
        if (s.queue.length || !fits(s, h.mode)) return cb(null);
        s.held.push(h);
      } else {
        await new Promise<void>((go) => { s.queue.push({ h, go }); pump(name); });
      }
      try { return await cb(h); } finally { s.held.splice(s.held.indexOf(h), 1); pump(name); }
    },
  };
}
