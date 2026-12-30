// Side check: two transactions from the same wallet spending the same coin (shielded nullifier or DUST nullifier).
// Only one can land; the other is refused by the node with 239 (zswap) or 196 (DUST).
// A small registry shared by every process on this machine records the nullifiers of txs on their way to the node.
// Note: in the midnight-js contract-call path coins are picked at balance time, AFTER the contract proof,
// so this check saves the submit and the confusing rejection, not the contract proof itself.
import { chmodSync, chownSync, mkdirSync, renameSync, rmSync, statSync, type Stats } from 'node:fs';
import { userInfo } from 'node:os';
import path from 'node:path';
import { NotSentError } from './core/errors.ts';
import { beside, changeLock, linkNew, readOrNull } from './lock/lockfile.ts';
import { ownerState, thisOwner } from './lock/owner.ts';

const STALE_MS = 30_000; // what is done under the lock takes a millisecond: a lock this old is nobody's, wherever its owner is

/** at: the time now, as the claimer knows it (the guard: the chain's, I529). ttl: until when it can land (epoch ms). */
export interface InflightRecord { label: string; pid: number; at: number; ttl: number; zswap: string[]; dust: string[] }
export interface Conflict { other: InflightRecord; zswap: string[]; dust: string[] }

export { nullifiersOf } from './core/nullifiers.ts';

const names = (x: unknown): x is string[] => Array.isArray(x) && x.every((n) => typeof n === 'string');
/** I527: a record whose coins can be compared. */
const sound = (e: any): e is InflightRecord => typeof e?.label === 'string' && typeof e.pid === 'number' && Number.isFinite(e.ttl) && names(e.zswap) && names(e.dust);
/** Its transaction can no longer land. (A number below 1e12 is no time in milliseconds: nobody knows what it says.) */
const over = (e: any, now: number): boolean => typeof e?.ttl === 'number' && e.ttl >= 1e12 && e.ttl <= now;

/**
 * I527: one list for each OS user, in a folder of their own in their home (as the system says it, not $HOME: every process of theirs finds the same one), where nobody else can write.
 * `file` or CALL_GUARD_INFLIGHT: that file, as it is given. Where the list cannot be looked at, claim() throws a NotSentError that says which file it is and what to do: never "no conflict".
 */
export class InflightRegistry {
  private given?: string;
  constructor(file = process.env.CALL_GUARD_INFLIGHT || undefined) { this.given = file; }
  private place(): string {
    if (this.given !== undefined) { if (!path.isAbsolute(this.given)) throw new Error('not a full path: another process could take it for another file'); return this.given; }
    const dir = path.join(userInfo().homedir, '.midnight-call-guard'); mkdirSync(dir, { recursive: true, mode: 0o700 });
    const s = statSync(dir), me = process.getuid?.();
    if (me !== undefined && (s.uid !== me || (s.mode & 0o022))) throw new Error(`the folder ${dir} belongs to another OS user, or others can write in it`);
    return path.join(dir, 'coins-in-use.json');
  }
  private where(): string { try { return this.given ?? path.join(userInfo().homedir, '.midnight-call-guard', 'coins-in-use.json'); } catch { return 'in the home folder of this OS user'; } }
  private file = '';
  private read(): unknown[] {
    const raw = readOrNull(this.file); if (raw === null) return []; // I334: a list that cannot be read now is not an empty one: thrown (it was then written over, with every other claim in it)
    let all: unknown; try { all = JSON.parse(raw); } catch { all = undefined; } if (!Array.isArray(all)) throw new Error('it holds no list'); return all;
  }
  /** I529: what is waited for is measured by the monotonic clock: the other one can be set while a lock is there. */
  private async locked<T>(fn: () => T): Promise<T> {
    this.file = this.place(); const lock = `${this.file}.lock`, t = performance.now(), token = () => JSON.stringify({ ...thisOwner(), at: Date.now(), n: globalThis.crypto.randomUUID() }), mine = token(), since = new Map<string, number>();
    const gone = (seen: string): boolean => {
      const first = since.get(seen) ?? performance.now(); since.set(seen, first); if (performance.now() - first > STALE_MS) return true;
      try { const o = JSON.parse(seen), is = ownerState(o); return is === 'gone' || (is === 'unknown' && Date.now() - o.at > STALE_MS); }
      catch { try { return Date.now() - statSync(lock).mtimeMs > STALE_MS; } catch { return true; } }
    };
    for (; !linkNew(lock, mine, false);) {
      const seen = readOrNull(lock);
      if (seen !== null && gone(seen) && changeLock(lock, seen, gone, token)) continue; // (I220: only one takes it away)
      if (performance.now() - t > 2 * STALE_MS + 5_000) throw new Error('its lock is not free');
      await new Promise((r) => setTimeout(r, 20));
    }
    try { return fn(); } finally { try { if (readOrNull(lock) === mine) rmSync(lock, { force: true }); } catch { /* it is old in a moment (STALE_MS); what was asked is done, and that is the answer */ } }
  }
  /** (Beside it, then renamed: whoever reads finds the old list or the new one, also after a kill or a power cut: what is in it can still land then.) */
  private write(all: unknown[]) {
    let is: Stats | undefined; try { is = statSync(this.file); } catch { /* not there yet: this user's alone */ }
    const tmp = beside(this.file, JSON.stringify(all), true, 0o600);
    // I561: a file that was given to several OS users stays theirs: chmod, and not the mode of open(), which the umask cuts (not asked where it is right already: a disk without modes has no chmod)
    try { if (is) { try { chownSync(tmp, -1, is.gid); } catch { /* not a member of its group */ } if ((statSync(tmp).mode ^ is.mode) & 0o777) chmodSync(tmp, is.mode & 0o777); } renameSync(tmp, this.file); } catch (err) { rmSync(tmp, { force: true }); throw err; }
  }
  /**
   * Check against other in-flight txs and, if clear, register this one. Atomic across processes. I528: one that has its label is the same call, asked about once more (it came back paid,
   * or goes again): no conflict, and never away in between; what it held it still holds, until the later of the two times, also when the answer is a conflict: its first transaction may be on its way.
   */
  async claim(rec: InflightRecord): Promise<Conflict[]> {
    try {
      return await this.locked(() => {
        const all = this.read().filter((e) => !over(e, rec.at)), mine = all.filter(sound).find((e) => e.label === rec.label), others = all.filter((e) => e !== mine), known = others.filter(sound);
        const conflicts = known
          .map((o) => ({ other: o, zswap: rec.zswap.filter((n) => o.zswap.includes(n)), dust: rec.dust.filter((n) => o.dust.includes(n)) }))
          .filter((c) => c.zswap.length || c.dust.length);
        const clear = !conflicts.length && known.length === others.length;
        if (clear || mine) this.write([...others, mine ? { ...rec, ttl: Math.max(rec.ttl, mine.ttl), zswap: [...new Set([...mine.zswap, ...rec.zswap])], dust: [...new Set([...mine.dust, ...rec.dust])] } : rec]);
        if (!clear && !conflicts.length) throw new Error('a record in it is not one this version can read');
        return conflicts;
      });
    } catch (err) {
      throw new NotSentError(`call-guard: coinCheck could not look at its list of coins in use, ${this.where()} (${String((err as Error)?.message ?? err).slice(0, 200)}); not submitted. If no call of this OS user is on its way, delete that file; or set CALL_GUARD_INFLIGHT to the full path of a file that every process of this wallet can write, or leave coinCheck out (docs/REFERENCE.md)`, { cause: err });
    }
  }
  /** (Only this one goes, whatever the clock says: what has ended goes at the next claim.) */
  async release(label: string) {
    await this.locked(() => { const all = this.read(), left = all.filter((e: any) => e?.label !== label); if (left.length < all.length) this.write(left); });
  }
}
