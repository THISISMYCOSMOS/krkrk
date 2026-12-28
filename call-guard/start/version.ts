// call-guard/start: the shape of the private data, and the versions of an app (INVARIANTS I234).
//
// An app that changes the shape of its private state meets three of its versions at once: the data of a device that was not here for a while, a tab that
// is still open with the old code, and a backup made by either. Each value carries the number of the shape it has (KeyMeta.shape; it travels with the
// value, in copies and in backups), and the app says with which it works: join(spec, { version, migrate }).
//   - A lower number: migrate() makes the new one, under the lock of that private state, and only while no request of it is open: one that lands later was
//     made from the old value, and what it leaves would be stored over the new. Asked at join() and at every press, since a restore can bring an old one.
//   - A higher number: this page is the old one. It writes nothing and sends nothing there, and says to load the page again. That is what stops an old tab.
//   - No number (an app that never gave one): 0. A page that gives none works with 0, so it is the old one as soon as a later version was here.
import { NotSentError } from '../src/browser.ts';
import type { StateLock } from '../src/guard.ts';
import { oddHash } from '../vault/hash.ts';
import { ABSENT, H, OPAQUE, VaultOutdatedError, type Vault } from '../vault/index.ts';
import { stepOf } from '../portable/format.ts';
import { asPressed } from '../src/core/request.ts';
import { answered } from './soon.ts';

/** (state, from) => the state in this version's shape. from: the version it was stored by, 0 when that gave none. Without calls of the contract or writes of this state. */
export type Migrate = (state: any, from: number) => unknown;
export interface VersionOptions {
  /** The number of the shape of your private state: a whole number from 1 on, one higher at every change of the shape. */
  version: number;
  migrate: Migrate;
}
/** migrate() cannot be used, or is missing: for the developer. Nothing was stored. What it threw is `cause`. */
export class MigrateError extends NotSentError {
  constructor(why: string, options?: { cause?: unknown }) { super(`call-guard/start: migrate ${why}; the stored state is as it was`, options); this.name = 'MigrateError'; }
}
/** The page works with an older version than the one that wrote the stored state. */
const outdated = (has: number, mine: number) => new NotSentError('call-guard/start: not sent', { cause: new VaultOutdatedError(`a newer version of the app has changed what is stored here (version ${has}, this page works with ${mine})`) });

/** What is wrong with the options (for the developer): thrown before anything runs. */
export function checkVersion(o: { version?: unknown; migrate?: unknown } | undefined, where: string, hasState: boolean, needs = true): void {
  if (o?.version === undefined && o?.migrate === undefined) return;
  const no = (why: string): never => { throw new Error(`call-guard/start: ${where}: ${why}`); };
  if (!hasState) no('version is the number of the shape of a private state, and this contract has none');
  if (!Number.isSafeInteger(o.version) || (o.version as number) < 1) no('version must be a whole number from 1 on');
  if (needs ? typeof o.migrate !== 'function' : o.migrate !== undefined && typeof o.migrate !== 'function') no('migrate must be a function: (state, from) => the state in the shape of this version');
}

/** Where only what a page may do is looked at (a later version is here), and nothing is changed. */
export const NO_LOCK: StateLock = { alone: async () => { throw new Error('call-guard/start: not under the lock of this private state'); }, still: () => {} };

export function createVersions(d: { vault: Vault }) {
  const { vault } = d, mine = new Map<string, { version: number; migrate?: Migrate }>(), name = (address: string, id: string) => `${address.toLowerCase()} ${id}`;
  const of = (address: string, id: string) => mine.get(name(address, id))?.version ?? 0;
  return {
    of,
    /** What this page works with from now on. A second join() without a number leaves it. */
    say(address: string, id: string, o: { version?: number; migrate?: Migrate } | undefined): void {
      if (o?.version === undefined) return;
      const was = mine.get(name(address, id)), migrate = o.migrate ?? was?.migrate; mine.set(name(address, id), { version: o.version, ...(migrate ? { migrate } : {}) });
    },
    /** Does the stored value have a later shape than this page knows? */
    async behind(address: string, id: string): Promise<boolean> { const m = await vault.meta(address, id); return !!m && m.stateHash !== ABSENT && (m.shape ?? 0) > of(address, id); },
    /** Before the stored value is read for anything, under the lock of this private state (lock). */
    async ready(address: string, id: string, lock: StateLock): Promise<void> {
      const to = of(address, id), migrate = mine.get(name(address, id))?.migrate;
      for (let again = 4; ; again--) {
        const m = await vault.meta(address, id); if (!m || m.stateHash === ABSENT) return;
        const from = m.shape ?? 0; if (from === to) return;
        if (from > to) throw outdated(from, to);
        if (!migrate) throw new MigrateError(`is needed: what is stored is of version ${from}, and this page works with version ${to}`);
        await lock.alone();
        const mark = (x: unknown) => { const h = H(x); return h === OPAQUE ? oddHash(x) : h; };
        const stored = await vault.forContract(address).get(id), was = mark(stored); let next: unknown;
        try { next = asPressed(await answered(Promise.resolve(migrate(stored, from)), 'migrate()', 30_000)); /* I342, I343 */ } // (what the store gives is a copy)
        catch (cause) { throw new MigrateError(`threw ${String((cause as Error | undefined)?.name ?? typeof cause).slice(0, 40)}`, { cause }); }
        if (next === null || next === undefined) throw new MigrateError('gave nothing back: return the whole private state');
        const hash = H(next); if (hash === OPAQUE) throw new MigrateError('gave a value that no journal and no backup can hold');
        let moved = false; // (not under the lock of the store: migrate() may look into it)
        // by: two devices that hold the same old state make the same new one of it, and are not taken for two histories (I167)
        try { await vault.update(address, id, (cur, now) => { lock.still(); if (mark(cur) !== was || now !== from) { moved = true; throw new Error('changed meanwhile'); } return next; }, { mustExist: true, keep: true, shape: to, by: stepOf(hash, `version ${from} ${to}`) }); }
        catch (error) { if (!moved || !again) throw error; }
      }
    },
  };
}
