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
// The old store is not written to, and not removed: that is the app's to decide.
import { answered } from './soon.ts';
import { assertJournalable, keyOf } from '../src/browser.ts';
import { ABSENT, H, type LockManagerLike, type Vault } from '../vault/index.ts';
import { adoptFailed, type Advice, type AdviceContext } from './advice.ts';
import type { AuthorityTools } from './authority.ts';

/** What the old store holds for this contract and private state id. Nothing there: null, or state: null. signingKey: null only when the old store has none. */
export interface OldData { state: unknown; signingKey: unknown }
/** accountId: the wallet account (coin public key) this session is for; an old value of another account is not this one's. */
export type Adopt = (at: { accountId: string }) => OldData | null | undefined | Promise<OldData | null | undefined>;

export interface AdoptDeps {
  name: string; vault: Vault; locks: LockManagerLike; ctx: AdviceContext; tools: AuthorityTools;
  /** Runs beside calls, never beside a restore (start/backup.ts). */
  during: <T>(fn: () => Promise<T>) => Promise<T>;
  /** I199: throws when the wallet is on another account now. */
  account: () => Promise<unknown>;
  /** A restore was cut off before its end. */
  cut: () => Promise<boolean>;
  /** How long the app's function may take. */
  waitMs: number;
}
/** there: this device has the state now (moved here, or by another tab). none: the old store has none either. cut: a restore comes first. */
export type Adoption = 'there' | 'none' | 'cut' | { advice: Advice; error: unknown };

const wrong = (message: string, cause?: unknown) => Object.assign(new Error(`call-guard/start: adopt: ${message}`, cause === undefined ? undefined : { cause }), { name: 'InvalidArgumentError' });

/** Throws what the vault or the chain throws (nothing, or only the signing key, is written then). */
export async function adoptInto(d: AdoptDeps, contractAddress: string, privateStateId: string, adopt: Adopt): Promise<Adoption> {
  const { vault } = d, address = contractAddress.toLowerCase();
  return d.locks.request(`call-guard-start:${d.name}:adopt:${keyOf(address, privateStateId, vault.scope)}`, { mode: 'exclusive' }, () => d.during(async (): Promise<Adoption> => {
    const m = await vault.meta(address, privateStateId); // another tab may have moved it while this one waited
    if (m) return m.stateHash === ABSENT ? 'none' : 'there';
    if (await d.cut()) return 'cut';
    let old: OldData | null | undefined, timer: ReturnType<typeof setTimeout> | undefined;
    try {
      old = await Promise.race([Promise.resolve({ accountId: vault.scope }).then(adopt), new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`call-guard/start: adopt gave no answer in ${d.waitMs} ms`)), d.waitMs); })]);
    } catch (error) { return { advice: adoptFailed(d.ctx), error }; } finally { clearTimeout(timer); }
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
      else if (had.stateHash === ABSENT || (had.stateHash !== h && await better(address, signingKey))) await vault.setSigningKey(address as never, signingKey as never);
    }
    await vault.importRecord({ contractAddress: address, privateStateId }, state, point(H(state)), null, 'copy'); // null: only where nothing ever was
    return 'there';
  }));
  /** Another key is stored for this contract (joining it with another private state id draws one): the chain says which one it takes. */
  async function better(address: string, theirs: unknown): Promise<boolean> {
    const { keys } = await answered(d.tools.now(address), 'which key the contract takes', d.waitMs), ours = await vault.getSigningKey(address as never);
    return keys.includes(await d.tools.nameOf(theirs)) && !keys.includes(await d.tools.nameOf(ours));
  }
}
