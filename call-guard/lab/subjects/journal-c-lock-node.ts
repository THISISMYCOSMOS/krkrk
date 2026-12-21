// journal-c+lock, Node side of the lock rule: one lock file per device storage and name, created exclusively (O_EXCL),
// waited for up to 5 s, removed when the call ends. No owner-alive check (that is src/lock/owner.ts's 15–25 lines):
// a SIGKILLed holder leaves the file and every later call on that storage is busy.
import { openSync, closeSync, rmSync } from 'node:fs';
import path from 'node:path';
import { LockBusy, type CLock } from './journal-c-lock.ts';

export const fileLock = (dir: string): CLock => async (name, fn) => {
  const f = path.join(dir, `journal-c-${Buffer.from(name).toString('hex').slice(-40)}.lock`), until = Date.now() + 5_000;
  for (;;) { try { closeSync(openSync(f, 'wx')); break; } catch (e: any) { if (e?.code !== 'EEXIST' || Date.now() > until) throw new LockBusy(); await new Promise((r) => setTimeout(r, 10)); } }
  try { return await fn(); } finally { rmSync(f, { force: true }); }
};
