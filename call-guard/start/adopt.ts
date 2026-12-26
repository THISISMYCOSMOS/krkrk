// call-guard/start: a person's data in the store the app used before call-guard, moved into this one (INVARIANTS I180-I182).
//   const voting = await cg.join(spec, { adopt: async () => ({ state: await old.forContract(address).get('voter'), signingKey: await old.getSigningKey(address) }) });
// Not joinAsNew(spec, <the old value>): that marks a first state nobody has used, which a backup file may replace; it leaves the
// signing key behind (midnight-js then draws a random one), and brings back data the app has removed (test/adopt.probe.ts).
//   I180  asked only for a key this device has never held anything under, with no restore cut off; one tab at a time, never beside a
//         restore. What the app's function throws, or does not answer, is never "no data here": a person is not sent to "join as new";
//   I181  the signing key goes first, then the state: a tab closed in between asks again and ends the same. Nothing stored is replaced,
//         except a signing key the chain says is of no use for this contract, by one it says is;
//   I182  the point in history is made from the value: the same old value moved again (a store that was lost) is the past of the
//         backups made after the first move, and another value is a stranger to them.
//   I210  at a later join() the old store is looked at once more: the app may have gone back to its older version for a while, and what was done
//         there is only there. Changed since: nothing is mixed or replaced by itself, the person says which of the two goes on.
// The old store is not written to, and not removed: that is the app's to decide.
import { answered } from './soon.ts';
import { assertJournalable, keyOf } from '../src/browser.ts';
import { ABSENT, H, OPAQUE, oddHash } from '../vault/hash.ts';
import { type LockManagerLike, type Vault } from '../vault/index.ts';
import { adoptFailed, type Advice, type AdviceContext } from './advice.ts';
import type { AuthorityTools } from './authority.ts';

/** What the old store holds for this contract and private state id. Nothing there: null, or state: null. signingKey: null only when the old store has none.
 * raw: what the old store itself holds, for a `state` that is made from it (another shape in each version of the app): then this is what says whether the old store changed since (I210). Only a hash of it is kept.
 */
export interface OldData { state: unknown; signingKey: unknown; raw?: unknown }
/** accountId: the wallet account (coin public key) this session is for; an old value of another account is not this one's. Asked again with another
 * spelling of the same key (hex, bech32m) when it gives nothing (I232). */
export type Adopt = (at: { accountId: string }) => OldData | null | undefined | Promise<OldData | null | undefined>;

export interface AdoptDeps {
  name: string; vault: Vault; locks: LockManagerLike; ctx: AdviceContext; tools: AuthorityTools;
  /** Runs beside calls, never beside a restore (start/backup.ts). */
  during: <T>(fn: () => Promise<T>) => Promise<T>;
  /** I199: throws when the wallet is on another account now. */
  account: () => Promise<unknown>;
  /** A restore was cut off before its end. */
  cut: () => Promise<boolean>;
  /** This account in every way the old store may have it, this session's first. */
  accountIds: readonly string[];
  /** How long the app's function may take. */
  waitMs: number;
}
/** there: this device has the state now (moved here, or by another tab). none: the old store has none either. cut: a restore comes first. */
/** vault.record('adopted'), by key: hashes of what the old store held when it was last taken over, or left aside. */
interface Taken { v: 1; of: Record<string, { state: string; key: string }> }
const print = (x: unknown) => { const h = H(x); return h === OPAQUE ? oddHash(x) : h; };
const printOf = (o: OldData) => ({ state: 'raw' in o ? `raw ${print(o.raw)}` : print(o.state), key: o.signingKey === null || o.signingKey === undefined ? '' : print(o.signingKey) });
const isOld = (o: unknown): o is OldData => typeof o === 'object' && o !== null && 'state' in o && 'signingKey' in o && o.state !== null && o.state !== undefined;
export type Adoption = 'there' | 'none' | 'cut' | { advice: Advice; error: unknown };

const wrong = (message: string, cause?: unknown) => Object.assign(new Error(`call-guard/start: adopt: ${message}`, cause === undefined ? undefined : { cause }), { name: 'InvalidArgumentError' });

/** Throws what the vault or the chain throws (nothing, or only the signing key, is written then). */
export async function adoptInto(d: AdoptDeps, contractAddress: string, privateStateId: string, adopt: Adopt): Promise<Adoption> {
  const { vault } = d, address = contractAddress.toLowerCase();
  return d.locks.request(`call-guard-start:${d.name}:adopt:${keyOf(address, privateStateId, vault.scope)}`, { mode: 'exclusive' }, () => d.during(async (): Promise<Adoption> => {
    const m = await vault.meta(address, privateStateId); // another tab may have moved it while this one waited
    if (m) return m.stateHash === ABSENT ? 'none' : 'there';
    if (await d.cut()) return 'cut';
    let old: OldData | null | undefined;
    try { old = await given(d, adopt, d.waitMs); } catch (error) { return { advice: adoptFailed(d.ctx), error }; }
    await d.account(); // (an old store that follows the wallet gave the data of the account it has now)
    if (old === null || old === undefined) return 'none';
    // a signing key that was forgotten here is lost with the old store: null has to be said
    if (typeof old !== 'object' || !('state' in old) || !('signingKey' in old)) throw wrong('give { state, signingKey }, with null for what the old store does not have');
    const { state, signingKey } = old;
    if (state === null || state === undefined) return 'none';
    // refused now: moved as it is, no call could go with it, and the app could not give a better one any more
    try { assertJournalable(state, 'the old private state'); assertJournalable(signingKey ?? null, 'the old signing key'); } catch (error) { throw wrong('the old data holds a value that call-guard cannot keep exactly: give it as plain data', error); }

    const point = (h: string) => ({ v: 2 as const, root: `adopted.${address}.${h}`, lineage: `adopted.${address}.${h}`, generation: 1, ancestry: [], stateHash: h });
    if (signingKey !== null && signingKey !== undefined) {
      const had = await vault.signingKeyMeta(address), h = H(signingKey);
      if (!had) await vault.importSigningKeyRecord(address, signingKey, point(h), null, 'copy');
      else if (had.stateHash === ABSENT || (had.stateHash !== h && await better(d, address, signingKey))) await vault.setSigningKey(address as never, signingKey as never);
    }
    await noted(d, address, privateStateId, old); // first: a tab that dies in between moves the same once more
    await vault.importRecord({ contractAddress: address, privateStateId }, state, point(H(state)), null, 'copy'); // null: only where nothing ever was
    return 'there';
  }));
}
async function given(d: AdoptDeps, adopt: Adopt, ms: number): Promise<OldData | null | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // I232: the wallet may have written the same key in another way when the old store was made: nothing under this one, the app is asked for that one too
  const ask = async () => { let old: OldData | null | undefined; for (const accountId of d.accountIds) { old = await adopt({ accountId }); if (old !== null && old !== undefined && !(typeof old === 'object' && 'state' in old && (old.state ?? null) === null)) break; } return old; };
  try { return await Promise.race([ask(), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`call-guard/start: adopt gave no answer in ${ms} ms`)), ms); })]); }
  finally { clearTimeout(timer); }
}
const noted = (d: AdoptDeps, address: string, id: string, old: OldData) => d.vault.record<Taken>('adopted', (r) => ({ v: 1, of: { ...r?.of, [keyOf(address, id, d.vault.scope)]: printOf(old) } }));
/** Another key is stored for this contract (joining it with another private state id draws one): the chain says which one it takes. */
async function better(d: AdoptDeps, address: string, theirs: unknown): Promise<boolean> {
  const { keys } = await answered(d.tools.now(address), 'which key the contract takes', d.waitMs), ours = await d.vault.getSigningKey(address as never);
  return keys.includes(await d.tools.nameOf(theirs)) && !keys.includes(await d.tools.nameOf(ours));
}

/** The old store holds something else than what was moved: which goes on, this device's data ('here') or the old store's ('old'). true: it is done. */
export type Choose = (which: 'here' | 'old') => Promise<boolean>;
/**
 * I210: the old store, looked at once more at a later join(). null: as it was, or that cannot be told now (it does not answer, a request is open, another
 * account: asked again at the next join). The old store is only read. An app's function that gives another answer each time says nothing.
 * put: writes the state as a change of the app, so that undoChange() takes it back.
 */
export async function sinceAdopted(d: AdoptDeps & { open: () => Promise<boolean>; put: (state: unknown, was: string) => Promise<unknown> }, contractAddress: string, privateStateId: string, adopt: Adopt): Promise<Choose | null> {
  const { vault } = d, address = contractAddress.toLowerCase(), key = keyOf(address, privateStateId, vault.scope);
  const alone = <T>(fn: () => Promise<T>) => d.locks.request(`call-guard-start:${d.name}:adopt:${key}`, { mode: 'exclusive' }, () => d.during(fn));
  const look = async (deciding?: Error): Promise<OldData | null> => {
    const m = await vault.meta(address, privateStateId); if (!m || m.stateHash === ABSENT) return null;
    const begun = `adopted.${address}.`, taken = (await vault.record<Taken>('adopted'))?.of[key] ?? (m.root.startsWith(begun) ? { state: m.root.slice(begun.length), key: undefined } : undefined); // (a restored one has no note of its own)
    if (!taken) return null;
    const old = await given(d, adopt, Math.min(d.waitMs, 5_000)); if (!isOld(old)) return null;
    const is = printOf(old), same = is.state === taken.state || (taken.key === undefined && H(old.state) === taken.state), here = H(old.state) === m.stateHash;
    if (same && (taken.key === undefined || is.key === taken.key)) return null;
    assertJournalable(old.state, 'the old private state'); assertJournalable(old.signingKey ?? null, 'the old signing key');
    const twice = await given(d, adopt, Math.min(d.waitMs, 5_000)); if (!isOld(twice) || H(printOf(twice)) !== H(is)) return null;
    await d.account(); if (await d.cut()) return null;
    if (await d.open()) { if (deciding) throw deciding; return null; }
    if (!same && !here) return old;
    await takeKey(old); await noted(d, address, privateStateId, old); return null; // the same state: only the key can be another
  };
  const takeKey = async (old: OldData) => { if (old.signingKey !== null && old.signingKey !== undefined && H(old.signingKey) !== (await vault.signingKeyMeta(address))?.stateHash && await better(d, address, old.signingKey)) await vault.setSigningKey(address as never, old.signingKey as never); };
  if (!await alone(() => look()).catch(() => null)) return null;
  return (which) => alone(async () => {
    const old = await look(Object.assign(new Error('call-guard/start: a request on this data is open: choose once it is settled'), { name: 'PendingCallError' })); if (!old) return true; // (decided in another tab)
    if (which === 'old') { await takeKey(old); await d.put(old.state, (await vault.meta(address, privateStateId))!.stateHash); }
    await noted(d, address, privateStateId, old); return true;
  });
}
