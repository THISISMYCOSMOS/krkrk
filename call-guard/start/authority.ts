// call-guard/start: the maintenance signing key of a contract replaced by a new one, and that cut off (INVARIANTS I100-I103).
// midnight-js 6.0.0 (submitReplaceAuthorityTx) stores the new key only after it has SEEN the replacement on chain: a tab closed
// in between leaves a contract whose key nobody has ("TODO: What if machine crashes right before the following set executes?").
//
// This needs no journal and no guard. The chain says which key counts (the contract's maintenanceAuthority), and it takes a
// replacement only for the counter it was signed for, so pressing twice cannot do it twice. What can be lost is a key, so:
//   I100  the new key is stored before the transaction is handed over, as a private state of that contract under an id of its own
//         (NEXT_KEY): so it is encrypted, has its durable copy (I80), and is in every backup and in the reminder of one (I51, I90);
//   I101  it takes the place of the old key only when the chain shows it, and until then the old one stays as it is;
//   I102  it is removed only when its place is taken, or when its transaction can never land: the counter went on, or its TTL and
//         the margin are over by the chain's clock and the contract, read after that, still has the old counter;
//   I103  nothing is sent with a key the chain does not take, and nothing says "replaced" but the chain.
import { TooLateError, type ScopeWhen, type ChainReader, type Outcome, type Sdk } from '../src/browser.ts';
import { H, type LockManagerLike, type Vault } from '../vault/index.ts';
import { AccountChangedError, WalletSilentError } from './account.ts';
import { adviceForError, adviceForWallet, BackupFirstError, codeOfCause, statusOf, authorityAdvice, type Advice, type AdviceCode, type AdviceContext, type CallStatus } from './advice.ts';
import type { Recovery } from './index.ts';

export const NEXT_KEY = '(next signing key) ';

export interface AuthoritySpec {
  contractAddress: string; compiledContract: unknown;
  /** The new maintenance signing key. Left out: a new one is drawn. */
  signingKey?: unknown;
}
/** ok: the chain shows the new key, and this device holds it. ok: false: `advice` is what to show. No key is ever in it. */
export type AuthorityOutcome =
  | { ok: true; contractAddress: string; advice: Advice }
  | { ok: false; contractAddress: string; status: CallStatus; sendAgain: boolean; advice: Advice; error: unknown; /** As in CallOutcome (I161). */ setUp?: () => void };

/** What the chain says of a contract's maintenance: the keys it takes (as names, see nameOf) and how many updates there were. */
export interface AuthorityNow { keys: string[]; counter: bigint }
/** What is taken from midnight-js and the ledger (replaced in tests). */
export interface AuthorityTools {
  now(address: string): Promise<AuthorityNow>;
  /** The public name of a signing key, as in AuthorityNow.keys. */
  nameOf(key: unknown): Promise<string>;
  draw(): Promise<unknown>;
  /** submitReplaceAuthorityTx(providers, compiledContract, address)(newKey) */
  replace(providers: any, compiledContract: unknown, address: string, newKey: unknown): Promise<unknown>;
}
export function authorityTools(publicData: () => any): AuthorityTools {
  const ledger = () => import('@midnightntwrk/ledger-v9') as Promise<any>;
  const name = (k: any) => `${k.tag} ${String(k.value).toLowerCase()}`;
  return {
    async now(address) {
      const x = await publicData().queryContractState(address); if (!x) throw Object.assign(new Error('call-guard/start: no contract is deployed at contractAddress on this network'), { name: 'ContractNotFoundError' });
      const a = x.contractState.deserialize({ v9: (await ledger()).ContractState }).maintenanceAuthority;
      return { keys: a.committee.map(name), counter: BigInt(a.counter) };
    },
    nameOf: async (key) => name((await ledger()).signatureVerifyingKey(key)),
    draw: async () => (await ledger()).sampleSigningKey('schnorr'),
    replace: async (p, compiled, address, key) => (await import('@midnightntwrk/midnight-js-contracts') as any).submitReplaceAuthorityTx(p, compiled, address)(key),
  };
}

/** A key on its way: counter is what the contract had when its transaction was made; ttl (ms) the last time any of them can land. */
interface Next { v: 1; signingKey: unknown; counter: string; ttl: number; txIds: string[] }
const isNext = (x: any): x is Next => x?.v === 1 && x.signingKey !== undefined && typeof x.counter === 'string' && Number.isFinite(x.ttl) && Array.isArray(x.txIds);

export interface AuthorityDeps {
  vault: Vault; locks: LockManagerLike; name: string; ctx: AdviceContext; providers: any; chain: ChainReader; tools: AuthorityTools;
  sdk: () => Promise<Sdk>;
  /** I199: which account the wallet has now (start/account.ts). */
  account: (when: ScopeWhen) => Promise<string>;
  /** StartOptions.releaseUnsent (I120). */
  releaseUnsent?: (tx: unknown) => unknown;
  /** I162: the next key is in the backup before it goes; throws when it could not be written there. */
  hold?: (address: string) => Promise<void>;
  timing: { waitMs?: number; pollMs?: number; ttlMarginMs?: number; watchMinMs?: number };
  during: <T>(fn: () => Promise<T>) => Promise<T>;
  /** Rows for onChange: how a replacement that was cut off, or whose press stopped waiting, ended. */
  onRows: (rows: Recovery[]) => void;
}
/** How the keys on their way for one contract stand. none: there is nothing on its way. */
type Stand = { is: 'none' | 'open' | 'offline' | 'gone' | 'elsewhere' } | { is: 'replaced'; hash: string };

export function createAuthority(d: AuthorityDeps) {
  const { vault, ctx } = d, pollMs = d.timing.pollMs ?? 1_000, waitMs = d.timing.waitMs ?? 120_000, margin = d.timing.ttlMarginMs ?? 120_000;
  const lockOf = (address: string) => `call-guard-start:${d.name}:authority:${vault.scope}:${address}`;
  const say = (code: AdviceCode) => authorityAdvice(code, ctx);
  let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, wait = 0;

  async function nexts(address?: string): Promise<{ address: string; id: string; next: Next }[]> {
    const out = [];
    for (const e of (await vault.list()).entries) {
      if (!e.privateStateId.startsWith(NEXT_KEY) || (address !== undefined && e.contractAddress.toLowerCase() !== address)) continue;
      const next = await vault.forContract(e.contractAddress).get(e.privateStateId);
      if (isNext(next)) out.push({ address: e.contractAddress, id: e.privateStateId, next });
    }
    return out;
  }
  const stored = async (address: string) => { const k = await vault.getSigningKey(address as any) as unknown; return k ?? null; };

  /** Under the contract's lock. Writes a key only when the chain shows it, and drops one only when it cannot come any more. */
  async function settle(address: string): Promise<Stand> {
    const mine = await nexts(address); if (!mine.length) return { is: 'none' };
    // the clock first, the contract after it: what the contract does not show then, it never will (I102)
    let seen: Awaited<ReturnType<ChainReader['observe']>>, now: AuthorityNow;
    try { await vault.checkNetwork(); seen = await d.chain.observe(mine.flatMap((x) => x.next.txIds)); now = await d.tools.now(address); } catch (error) { if ((error as Error)?.name === 'VaultNetworkError') throw error; return { is: 'offline' }; }
    for (const x of mine) {
      if (!now.keys.includes(await d.tools.nameOf(x.next.signingKey))) continue;
      const hash = H(x.next.signingKey), had = await stored(address);
      if (had === null || H(had) !== hash) await vault.setSigningKey(address as any, x.next.signingKey as any);
      for (const y of mine) if (y === x || BigInt(y.next.counter) < now.counter) await vault.forContract(address).remove(y.id);
      return { is: 'replaced', hash };
    }
    const late = seen.time.getTime();
    const done = mine.filter((x) => now.counter > BigInt(x.next.counter) || (late > x.next.ttl + margin && seen.found?.status !== 'SucceedEntirely'));
    for (const x of done) await vault.forContract(address).remove(x.id);
    if (done.length < mine.length) return { is: 'open' };
    const key = await stored(address);
    return { is: key !== null && now.keys.includes(await d.tools.nameOf(key)) ? 'gone' : 'elsewhere' };
  }

  const CODE = { replaced: 'authority-replaced', gone: 'authority-not-replaced', elsewhere: 'authority-elsewhere', open: 'authority-checking', offline: 'authority-checking' } as const;
  const OUTCOME: Record<keyof typeof CODE, Outcome> = { replaced: 'stored', gone: 'dropped', elsewhere: 'conflict', open: 'pending', offline: 'offline' };
  const row = (address: string, is: keyof typeof CODE): Recovery => ({ key: `authority:${address}`, outcome: OUTCOME[is], detail: `maintenance signing key of ${address}: ${is}`, sendAgain: is === 'gone', advice: say(CODE[is]), authority: { contractAddress: address } });

  /** Every contract with a key on its way: [] when there is none. A contract being replaced right now, in any tab, is left to that press. */
  /** One at a time: recover() while the watch is looking waits for it and looks itself, or it would pass over that contract and answer too early. */
  let looking: Promise<unknown> = Promise.resolve();
  const settleAll = (): Promise<Recovery[]> => { const mine = looking.then(settleEach); looking = mine.catch(() => {}); return mine; };
  async function settleEach(): Promise<Recovery[]> {
    const rows: Recovery[] = [];
    for (const address of new Set((await nexts()).map((x) => x.address))) {
      const s = await d.locks.request(lockOf(address), { mode: 'exclusive', ifAvailable: true }, async (lock) => (lock ? settle(address).catch((): Stand => ({ is: 'offline' })) : null));
      if (s && s.is !== 'none') rows.push(row(address, s.is));
    }
    if (rows.some((r) => r.outcome === 'pending' || r.outcome === 'offline')) look();
    return rows;
  }
  function look(): void {
    if (stopped || timer) return;
    wait = Math.min(Math.max(wait * 1.5, d.timing.watchMinMs ?? 5_000), 60_000);
    timer = setTimeout(() => {
      timer = undefined;
      void settleAll().then((rows) => { const over = rows.filter((r) => r.outcome !== 'pending' && r.outcome !== 'offline'); if (over.length) wait = 0; if (over.length && !stopped) d.onRows(over); }, () => look());
    }, wait);
    (timer as any).unref?.();
  }

  async function replace(spec: AuthoritySpec): Promise<AuthorityOutcome> {
    if (!spec || typeof spec.contractAddress !== 'string' || !spec.contractAddress || !spec.compiledContract) throw new Error('call-guard/start: replaceAuthority({ contractAddress, compiledContract })');
    const address = spec.contractAddress.toLowerCase();
    const no = (code: AdviceCode, sendAgain: boolean, error: unknown, status: CallStatus = statusOf(code)): AuthorityOutcome => ({ ok: false, contractAddress: address, status, sendAgain, advice: say(code), error });
    const yes = (): AuthorityOutcome => ({ ok: true, contractAddress: address, advice: say('authority-replaced') });
    const why = (m: string) => new Error(`call-guard/start: ${m}`);
    let given = false, held: unknown;
    try {
      return await d.during(() => d.locks.request(`${lockOf(address)}:press`, { mode: 'exclusive', ifAvailable: true }, async (free) => !free ? no('authority-checking', false, why('the key of this contract is being replaced in another tab')) : d.locks.request(lockOf(address), { mode: 'exclusive' }, async (): Promise<AuthorityOutcome> => {
        // (settleAll() holds this one for a moment: waited for, and not taken for another press)
        const before = await settle(address);
        if (before.is === 'offline') return no('network-down', true, why('the chain cannot be read, so nothing was sent'), 'not-sent');
        // an earlier press did it and nobody had heard: that was what this one is for
        if (before.is === 'replaced' && (spec.signingKey === undefined || H(spec.signingKey) === before.hash)) return yes();
        const now = await d.tools.now(address), key = await stored(address);
        if (key === null || !now.keys.includes(await d.tools.nameOf(key))) return no('authority-elsewhere', false, why('the contract does not take the signing key stored here')); // I103
        // pressed again while one is open: the same new key, so whichever transaction lands, it is that one
        const open = (await nexts(address)).filter((x) => x.next.counter === String(now.counter));
        const fresh = spec.signingKey ?? open[0]?.next.signingKey ?? await d.tools.draw(), hash = H(fresh), id = `${NEXT_KEY}${hash.slice(0, 16)}`;
        if (hash === H(key)) return yes();
        const { inspect } = await d.sdk();
        let handOver = () => {}; const handed = new Promise<void>((r) => { handOver = r; });
        const midnightProvider = Object.create(d.providers.midnightProvider);
        midnightProvider.submitTx = async (tx: unknown) => {
          let was: { state: unknown } | undefined;
          try {
            const info = inspect(tx); if (!info.txIds.length || info.ttl === undefined) throw why('this transaction names no id or no TTL; not submitted');
            was = { state: await vault.forContract(address).get(id) ?? null };
            await vault.update<Next>(address, id, (was) => { const w = isNext(was) ? was : undefined; return { v: 1, signingKey: fresh, counter: String(now.counter), ttl: Math.max(info.ttl!, w?.ttl ?? 0), txIds: [...new Set([...(w?.txIds ?? []), ...info.txIds])] }; }); // I100
            await d.hold?.(address); await d.account('hand-over');
          } catch (error) {
            held = error; // (midnight-js wraps it)
            if (was) await (was.state === null ? vault.forContract(address).remove(id) : vault.update(address, id, () => was!.state)).catch(() => { /* never sent: settle() drops it once its TTL is over */ });
            await Promise.resolve().then(() => d.releaseUnsent?.(tx)).catch(() => {}); throw error; // I120: never handed over
          }
          given = true; handOver();
          return d.providers.midnightProvider.submitTx(tx);
        };
        // midnight-js would store the new key by itself, over the old one: only settle() does that
        const privateStateProvider = new Proxy(vault as any, { get: (v, k) => (k === 'setSigningKey' ? async () => {} : typeof v[k] === 'function' ? v[k].bind(v) : v[k]) });
        let ended = false, failed: unknown;
        const sent = d.tools.replace({ ...d.providers, midnightProvider, privateStateProvider }, spec.compiledContract, address, fresh).then(() => { ended = true; }, (error) => { ended = true; failed = error ?? why('midnight-js gave no reason'); });
        await Promise.race([sent, handed]);
        const stop = [held, failed].find((e) => e instanceof BackupFirstError || e instanceof TooLateError || e instanceof AccountChangedError || e instanceof WalletSilentError); // (I161, I192, I199)
        if (!given && stop) return { ok: false, contractAddress: address, ...adviceForError(stop, ctx), error: stop };
        if (!given) { const said = adviceForWallet(failed, ctx); if (said) return { ok: false, contractAddress: address, ...said, error: failed }; const code = codeOfCause(failed); return no(code ?? 'not-sent', true, failed, 'not-sent'); } // (I172)
        const until = performance.now() + waitMs; let last: Stand = { is: 'open' };
        for (;;) {
          const over = ended; last = await settle(address);
          if (last.is === 'replaced') return last.hash === hash ? yes() : no('authority-replaced', false, why('an earlier replacement landed first; the key given now was not used'));
          if (last.is === 'gone') return no('authority-not-replaced', true, failed ?? why('the replacement did not get onto the chain'));
          if (last.is === 'elsewhere') return no('authority-elsewhere', false, failed ?? why('the key was replaced elsewhere'));
          if (over && failed !== undefined && last.is === 'open') { look(); return no('authority-refused', true, failed); }
          if (performance.now() > until) { look(); return no('authority-checking', false, failed ?? why('not on chain yet')); }
          await Promise.race([new Promise((r) => setTimeout(r, pollMs)), ...(ended ? [] : [sent])]);
        }
      })));
    } catch (error) { look(); return no(codeOfCause(error) ?? (given ? 'authority-checking' : 'not-sent'), !given, error, given ? undefined : 'not-sent'); }
  }

  return { replace, settleAll, /** A new key of this contract is on its way. */ begun: async (address: string) => (await nexts(address.toLowerCase())).length > 0, stop: () => { stopped = true; clearTimeout(timer); } };
}
