// Side check: two transactions from the same wallet spending the same coin (shielded nullifier or DUST nullifier).
// Only one can land; the other is refused by the node with 239 (zswap) or 196 (DUST).
// A small registry shared by every process on this machine records the nullifiers of txs on their way to the node.
// Note: in the midnight-js contract-call path coins are picked at balance time, AFTER the contract proof,
// so this check saves the submit and the confusing rejection, not the contract proof itself.
import { rmSync, statSync } from 'node:fs';
import { changeLock, linkNew, readOrNull, replaceFile } from './lock/lockfile.ts';
import { ownerState, thisOwner } from './lock/owner.ts';

const STALE_MS = 30_000; // what is done under the lock takes a millisecond: a lock this old is nobody's, wherever its owner is

export interface InflightRecord { label: string; pid: number; at: number; ttl: number; zswap: string[]; dust: string[] }
export interface Conflict { other: InflightRecord; zswap: string[]; dust: string[] }

export { nullifiersOf } from './core/nullifiers.ts';

export class InflightRegistry {
  private file: string;
  constructor(file = process.env.CALL_GUARD_INFLIGHT ?? '/tmp/midnight-call-guard-inflight.json') { this.file = file; }
  private read(): InflightRecord[] {
    const raw = readOrNull(this.file); if (raw === null) return []; // I334: a list that cannot be read now is not an empty one: thrown (it was then written over, with every other claim in it)
    let all: InflightRecord[]; try { all = JSON.parse(raw); } catch { return []; } const now = Date.now(); return Array.isArray(all) ? all.filter((e) => e.ttl > now) : [];
  }
  private async locked<T>(fn: () => T): Promise<T> {
    const lock = `${this.file}.lock`, t = Date.now(), token = () => JSON.stringify({ ...thisOwner(), at: Date.now(), n: globalThis.crypto.randomUUID() }), mine = token();
    const gone = (seen: string): boolean => {
      try { const o = JSON.parse(seen); return ownerState(o) === 'gone' || Date.now() - o.at > STALE_MS; }
      catch { try { return Date.now() - statSync(lock).mtimeMs > STALE_MS; } catch { return true; } }
    };
    for (; !linkNew(lock, mine, false);) {
      const seen = readOrNull(lock);
      if (seen !== null && gone(seen) && changeLock(lock, seen, gone, token)) continue; // (I220: only one takes it away)
      if (Date.now() - t > STALE_MS + 5_000) throw new Error('in-flight registry lock timeout');
      await new Promise((r) => setTimeout(r, 20));
    }
    try { return fn(); } finally { try { if (readOrNull(lock) === mine) rmSync(lock, { force: true }); } catch { /* it is old in a moment (STALE_MS); what was asked is done, and that is the answer */ } }
  }
  /** (Beside it, then renamed: whoever reads finds the old list or the new one, also after a kill.) */
  private write(all: InflightRecord[]) { replaceFile(this.file, JSON.stringify(all), false); }
  /** Check against other in-flight txs and, if clear, register this one. Atomic across processes. */
  async claim(rec: InflightRecord): Promise<Conflict[]> {
    return this.locked(() => {
      const all = this.read();
      const conflicts = all
        .map((o) => ({ other: o, zswap: rec.zswap.filter((n) => o.zswap.includes(n)), dust: rec.dust.filter((n) => o.dust.includes(n)) }))
        .filter((c) => c.zswap.length || c.dust.length);
      if (!conflicts.length) this.write([...all, rec]);
      return conflicts;
    });
  }
  async release(label: string) {
    await this.locked(() => this.write(this.read().filter((e) => e.label !== label)));
  }
}
