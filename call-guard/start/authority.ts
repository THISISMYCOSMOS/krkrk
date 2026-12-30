// call-guard/start: the maintenance signing key of a contract replaced by a new one, and that cut off (INVARIANTS I100-I103).
// midnight-js 6.0.0 (submitReplaceAuthorityTx) stores the new key only after it has SEEN the replacement on chain: a tab closed
// in between leaves a contract whose key nobody has ("TODO: What if machine crashes right before the following set executes?").
//
// This needs no journal and no guard. The chain says which key counts (the contract's maintenanceAuthority), and it takes a
// replacement only for the counter it was signed for, so pressing twice cannot do it twice. What can be lost is a key, so:
//   I100  the new key is stored before the transaction is handed over, as a private state of that contract under an id of its own
//         (NEXT_KEY): so it is encrypted, has its durable copy (I80), and is in every backup and in the reminder of one (I51, I90);
//   I101  it takes the place of the old key only when the chain shows it, and until then the old one stays as it is;
//   I102  it is removed only when its place is taken, or when its transaction can never land: the counter went on (I531). Its TTL and the
//         margin over by the chain's clock, and nothing on chain: that is told once, and the key stays and is looked for;
//   I103  nothing is sent with a key the chain does not take, and nothing says "replaced" but the chain;
//   I201  what became of a replacement is taken out of the store only after it was said: a page that dies in between, or a store that
//         takes no writes just then, says it again when it is opened, and never goes silent;
//   I202  before the hand-over a press ends by itself, or says that it still waits and can be stopped (as I54 for the guarded requests);
//   I330  a network that was made anew while it was made ends it, as the guarded requests;
//   I521  a contract that is not maintained by exactly one key, with one signature, is refused before anything is made of it;
//   I522  it goes only when midnight-js signed it for the count that was looked at: the record says when its key may be dropped by that count, and
//         whoever maintains the contract can not be another one at the same count;
//   I523  a record is cleared away only as it was seen: the same key may be on its way again since;
//   I524  a key that is written over is kept beside (I204): an indexer that is behind may have said which one counts;
//   I530  a key given to join() takes the place of another one only when the chain shows that the contract takes it;
//   I532  a key whose end was told holds nothing up: no row, no look by the clock, and a press is let through or stopped as without it;
//   I525  whoever pays may give it more time: it goes only while its key is kept as long.
import { elsewhereError } from './othertab.ts';
import type { Waits } from './waits.ts';
import type { JournalEntry } from '../src/core/types.ts';
import type { ChainIdentity } from '../src/chain/indexer.ts';
import type { Press, ToldLog } from '../src/told.ts';
import { NotSentError, TooLateError, type ScopeWhen, type ChainReader, type Outcome, type Sdk } from '../src/browser.ts';
import { NetworkChangedError, stillThere } from '../src/chain/still.ts';
import { badProviders, ofContract, type ContractProviders } from '../src/providers.ts';
import { overlay } from '../src/core/overlay.ts';
import { H, type LockManagerLike, type Vault } from '../vault/index.ts';
import { AccountChangedError, WalletSilentError } from './account.ts';
import { adviceForError, adviceForStall, BackupFirstError, codeOfCause, SAY, statusOf, whose, authorityAdvice, type Advice, type AdviceCode, type AdviceContext, type CallStatus } from './advice.ts';
import type { Recovery } from './index.ts';
import { TurnCancelledError, walletSaid } from './wallet.ts';
import { answered } from './soon.ts';

export const NEXT_KEY = '(next signing key) ';

export interface AuthoritySpec {
  contractAddress: string; compiledContract: unknown;
  /** The new maintenance signing key. Left out: a new one is drawn. */
  signingKey?: unknown;
  /** As in join() (I233). */
  providers?: ContractProviders;
}
/** ok: the chain shows the new key, and this device holds it. ok: false: `advice` is what to show. No key is ever in it. */
export type AuthorityOutcome =
  | { ok: true; contractAddress: string; advice: Advice }
  | { ok: false; contractAddress: string; status: CallStatus; sendAgain: boolean; advice: Advice; error: unknown; /** As in CallOutcome (I161). */ setUp?: () => void; /** As in CallOutcome (I244): "OK" beside the sentence, where there is one. */ acknowledge?: () => Promise<void> };

/** What the chain says of a contract's maintenance: the keys it takes (as names, see nameOf), how many of them have to sign, and how many updates there were. */
export interface AuthorityNow { keys: string[]; threshold: number; counter: bigint }
/** What is taken from midnight-js and the ledger (replaced in tests). */
export interface AuthorityTools {
  now(address: string): Promise<AuthorityNow>;
  /** The public name of a signing key, as in AuthorityNow.keys. */
  nameOf(key: unknown): Promise<string>;
  draw(): Promise<unknown>;
  /** submitReplaceAuthorityTx(providers, compiledContract, address)(newKey). read (I522): is given what midnight-js itself read of the contract, before it signs for that count; it may throw. */
  replace(providers: any, compiledContract: unknown, address: string, newKey: unknown, read: (its: AuthorityNow) => void): Promise<unknown>;
}
export function authorityTools(publicData: () => any): AuthorityTools {
  const ledger = () => import('@midnightntwrk/ledger-v9') as Promise<any>;
  const name = (k: any) => `${k.tag} ${String(k.value).toLowerCase()}`;
  const nowOf = async (x: any): Promise<AuthorityNow> => { const a = x.contractState.deserialize({ v9: (await ledger()).ContractState }).maintenanceAuthority; return { keys: a.committee.map(name), threshold: Number(a.threshold), counter: BigInt(a.counter) }; };
  return {
    async now(address) {
      const x = await publicData().queryContractState(address); if (!x) throw Object.assign(new Error('call-guard/start: no contract is deployed at contractAddress on this network'), { name: 'ContractNotFoundError' });
      return nowOf(x);
    },
    nameOf: async (key) => name((await ledger()).signatureVerifyingKey(key)),
    draw: async () => (await ledger()).sampleSigningKey('schnorr'),
    replace: async (p, compiled, address, key, read) => {
      const publicDataProvider = overlay(p.publicDataProvider, { queryContractState: async (at: string, ...more: unknown[]) => { const x = await p.publicDataProvider.queryContractState(at, ...more); if (x && at.toLowerCase() === address.toLowerCase()) read(await nowOf(x)); return x; } });
      return (await import('@midnightntwrk/midnight-js-contracts') as any).submitReplaceAuthorityTx({ ...p, publicDataProvider }, compiled, address)(key);
    },
  };
}

/** I521: not one key with one signature. midnight-js signs with one key, and makes the new one the only one: with several it fails for ever, or throws the others out. */
class SharedError extends NotSentError { constructor(n: AuthorityNow) { super(`call-guard/start: this contract is maintained by ${n.keys.length} keys, ${n.threshold} of which have to sign; replaceAuthority() is for exactly one; not sent`); this.name = 'SharedError'; } }
const alone = (n: AuthorityNow): AuthorityNow => { if (n.keys.length !== 1 || n.threshold !== 1) throw new SharedError(n); return n; };
/** I480: join({ signingKey }) stores it as midnight-js findDeployedContract does, so it is in the backup too. Not over a key the contract takes while it does not take the given one: an app that gives the
 *  first key at every join would write over the one that replaced it. What it takes the place of is kept (I204), and that is one key: so only one that the chain shows takes the place of
 *  another (I530). tools: null: nobody to ask. */
export async function keepGiven(vault: Vault, tools: Pick<AuthorityTools, 'now' | 'nameOf'> | null, address: string, given: unknown): Promise<void> {
  const its = await tools?.nameOf(given), had = await vault.getSigningKey(address as any) as unknown; // (what is no signing key throws here, and is not stored)
  if (had !== null && had !== undefined) {
    if (H(had) === H(given)) return;
    const keys = tools ? (await tools.now(address)).keys : [], ours = tools && keys.includes(await tools.nameOf(had)); if (!keys.includes(its!)) { if (!ours) sayNotStored(address, given); return; }
  }
  await putKey(vault, address, given);
}
const unstored = new Set<string>();
/** I530: for the developer, once for each key: there is no other sign that the key given is not the one here. */
function sayNotStored(address: string, given: unknown, id = `${address} ${H(given)}`): void {
  if (unstored.has(id)) return; unstored.add(id);
  const text = `call-guard/start: join({ signingKey }): another signing key is stored for ${address}, and the chain does not show that the contract takes the one given; the stored one stays and the given one is not stored`, emit = (globalThis as any).process?.emitWarning;
  if (typeof emit === 'function') emit.call((globalThis as any).process, text, { code: 'CALL_GUARD_KEY_NOT_STORED' }); else console.warn(text);
}
/** I524: over the key that is here, which is kept beside. (A view of its own: the app itself has read nothing by this.) null: removed. */
export async function putKey(of: Vault, address: string, key: unknown): Promise<void> { const v = of.forApp(); await v.getSigningKey(address as any); await (key === null ? v.removeSigningKey(address as any) : v.setSigningKey(address as any, key as any)); }

/** A key on its way: counter is what the contract had when its transaction was made; ttl (ms) the last time any of them can land. */
/** since (I250, I751): the height of the chain before the first of txIds was made; where the chain did not say one, when that was (ISO, the clock of this device). */
interface Next { v: 1; signingKey: unknown; counter: string; ttl: number; txIds: string[]; since: number | string }
const isNext = (x: any): x is Next => x?.v === 1 && x.signingKey !== undefined && typeof x.counter === 'string' && Number.isFinite(x.ttl) && Array.isArray(x.txIds);

export interface AuthorityDeps {
  vault: Vault; locks: LockManagerLike; name: string; ctx: AdviceContext; providers: any; chain: ChainReader; tools: AuthorityTools;
  sdk: () => Promise<Sdk>;
  /** I199: which account the wallet has now (start/account.ts). */
  account: (when: ScopeWhen) => Promise<string>;
  /** StartOptions.releaseUnsent (I120). */
  releaseUnsent?: (tx: unknown) => unknown;
  /** I460: GuardOptions.onlyBalances. */
  onlyBalances?: boolean;
  /** I162: the next key is in the backup before it goes; throws when it could not be written there. */
  hold?: (address: string, press: string) => Promise<void>;
  /** I691: this press was stopped: it waits for no backup file any more. */
  letGo?: (press: string) => void;
  /** I197: throws, before anything is made, what hold() would stop for certain. */
  sure?: (address: string) => Promise<void>;
  /** The wallet in this site's line (inLine, start/wallet.ts), for one press. */
  wallet: () => { wallet: any; said: () => unknown; stop: () => void };
  timing: { waitMs?: number; pollMs?: number; ttlMarginMs?: number; watchMinMs?: number; stallMs?: number; chainMs?: number };
  during: <T>(fn: () => Promise<T>) => Promise<T>;
  /** I322: what was told on this device, and when. */
  told: ToldLog;
  /** Rows for onChange: how a replacement that was cut off, or whose press stopped waiting, ended. */
  onRows: (rows: Recovery[]) => void;
  /** I202: a row that stands until the function it gives back is called: nothing was handed over yet, and cancel() stops it. */
  waits: (row: Recovery, /** I690: it waits for its backup, not for a proof. */ held?: boolean) => () => void;
}
/** How the keys on their way for one contract stand. none: there is nothing on its way. over: the records that are done with once this was said (I201). */
type Stand = ({ is: 'none' | 'open' | 'offline' | 'gone' | 'elsewhere' } | { is: 'replaced'; hash: string }) & { over?: Seen[]; outdated?: boolean; /** I532: every key on its way was told of already. */ quiet?: boolean };
/** I523: a record as it was when it was judged. stays (I531): it is only said to be over. */
interface Seen { id: string; next: Next; stays?: boolean }
/** What may be said after the hand-over: their sentences do not say that nothing was sent. */
const AFTER = new Set<AdviceCode>(['storage-full', 'store-other-network', 'device-secret-changed']);

export function createAuthority(d: AuthorityDeps) {
  const { vault, ctx } = d, pollMs = d.timing.pollMs ?? 1_000, waitMs = d.timing.waitMs ?? 120_000, margin = d.timing.ttlMarginMs ?? 120_000;
  const lockOf = (address: string) => `call-guard-start:${d.name}:authority:${vault.scope}:${address}`;
  const say = (code: AdviceCode) => authorityAdvice(code, ctx);
  let stopped = false, timer: ReturnType<typeof setTimeout> | undefined, wait = 0;
  /** By contract: the new key this page has already said is in place, and what that is called where the told ones are noted (I322). */
  const heard = new Map<string, JournalEntry>(), knows = (address: string, hash: string, pressed?: Press) => { const e = heard.get(address); return e?.nextHash === hash && (!pressed || d.told.knew(e.id, pressed)); };
  /** I322: a replacement that is done, as what was told is noted. nextHash: which key it was. */
  const REPLACED = 'replaceAuthority', done = (address: string, hash: string) => ({ key: `authority:${address}`, id: globalThis.crypto.randomUUID(), contractAddress: address, privateStateId: '', circuitId: REPLACED, phase: 'submitted', nextHash: hash, ...(vault.scope === undefined ? {} : { scope: vault.scope }), createdAt: new Date().toISOString() }) as JournalEntry;
  /** (the ledger's own arithmetic, loaded when it is first asked for: I343) */ const nameOf = (k: unknown) => answered(Promise.resolve(d.tools.nameOf(k)), 'the ledger', d.timing.chainMs);
  const now_ = (address: string) => answered(d.tools.now(address), 'what the contract is now', d.timing.chainMs);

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
  /** The key here that the contract takes, or null. One the app put another one over is kept (I204), and takes its place again. */
  const taken = async (address: string, now: AuthorityNow): Promise<unknown | null> => {
    const takes = async (k: unknown) => k !== null && now.keys.includes(await nameOf(k)), key = await stored(address); if (await takes(key)) return key;
    const kept = await vault.keptSigningKey(address); if (!await takes(kept).catch(() => false)) return null;
    await putKey(vault, address, kept); return kept;
  };

  /** I523: `to` in the place of a record that still is as it was seen. */
  const OTHER = {}, swap = async (address: string, { id, next }: Seen, to: unknown) => { await vault.update(address, id, (w) => { if (w === null || H(w) !== H(next)) throw OTHER; return to as any; }).catch((e) => { if (e !== OTHER) throw e; }); };
  /** I531: the records whose end was told, by the hash they had then: one that goes again is another. On this device only, so no backup is behind for it, and no two devices part over it. */
  const TOLD = 'keys-told', at = (address: string, id: string) => `${address.toLowerCase()} ${id}`, marks = async () => (await vault.record<Record<string, string>>(TOLD)) ?? {};
  const drop = async (address: string, seen: Seen[] = []) => {
    for (const x of seen) if (!x.stays) await swap(address, x, null);
    const old = await marks(), stay = seen.filter((x) => x.stays), over = seen.filter((x) => !x.stays && at(address, x.id) in old); if (stay.length || over.length) await vault.record<Record<string, string>>(TOLD, (m) => { const now = { ...m }; for (const x of over) delete now[at(address, x.id)]; for (const x of stay) now[at(address, x.id)] = H(x.next); return now; });
  };
  /** The keys on their way for a contract whose end was not told yet. */
  const waiting = async (address: string) => { const l = await nexts(address), old = l.length ? await marks() : {}; return l.filter((x) => old[at(x.address, x.id)] !== H(x.next)); };
  /** I201: once what was said is out. It stays when the store takes no writes now, and is said again when the page is opened next. */
  const leave = (address: string, s: Stand) => {
    if (s.is === 'replaced' && !knows(address, s.hash)) { const e = done(address, s.hash); heard.set(address, e); d.told.told(e.id); }
    const e = s.is === 'replaced' ? heard.get(address) : undefined; if (!s.over?.length) return;
    setTimeout(() => { void d.locks.request(lockOf(address), { mode: 'exclusive' }, async () => { if (e) await d.told.keep(e); /* (I322: a press that began before that moment hears the same, so it is written down before the record goes) */ await drop(address, s.over); }).catch(() => {}); }, 0);
  };
  /** I322: what to do about a row once it is with the app, and not before: until then nobody knows. */
  const gives = new WeakMap<Recovery, () => void>(), said = (rows: readonly Recovery[]) => { for (const r of rows) { const f = gives.get(r); gives.delete(r); f?.(); } };
  /** Under the contract's lock. Writes a key only when the chain shows it, and names the ones that cannot come any more. by (I441): when the wait of its press is over: a read that has not answered then is no answer (offline); only the reads end there, never a write. */
  async function settle(address: string, by = Infinity): Promise<Stand> {
    const mine = await nexts(address); if (!mine.length) return { is: 'none' }; const old = await marks(), fresh = mine.filter((x) => old[at(address, x.id)] !== H(x.next)), quiet = !fresh.length;
    // the clock first, the contract after it: what the contract does not show then, it never will (I102)
    const seen = new Map<Next, Awaited<ReturnType<ChainReader['observe']>>>(); let now: AuthorityNow; await vault.checkNetwork(); // (read from this device: when that throws, it is not the network: I327)
    // (I553: one end for all of them, and they are asked together: a second for each made 132 s of 120)
    const end = Math.max(by, performance.now() + 1_000), read = <T>(p: Promise<T>): Promise<T> => (by === Infinity ? p : answered(p, 'the chain', Math.max(0, end - performance.now())));
    try { await Promise.all(fresh.map(async ({ next: x }) => { seen.set(x, await read(d.chain.observe(x.txIds, { until: x.ttl + margin, since: x.since }))); })); now = await read(now_(address)); } catch (error) { return { is: 'offline', quiet, ...(codeOfCause(error) === 'app-outdated' ? { outdated: true } : {}) }; }
    for (const x of mine) {
      if (!now.keys.includes(await nameOf(x.next.signingKey))) continue;
      const hash = H(x.next.signingKey), had = await stored(address);
      if (had === null || H(had) !== hash) await putKey(vault, address, x.next.signingKey);
      return { is: 'replaced', hash, over: mine.filter((y) => y === x || BigInt(y.next.counter) < now.counter) };
    }
    const never = (x: Next) => { const a = seen.get(x)!; return a.time.getTime() > x.ttl + margin && a.found?.status !== 'SucceedEntirely'; };
    // I531: only the count says for certain that its key is of no use: whoever pays may have given it more time and never said so, and "never" goes by the clock of this device
    const passed = (x: Seen) => now.counter > BigInt(x.next.counter), done = fresh.filter((x) => passed(x) || never(x.next));
    const over: Seen[] = [...mine.filter(passed), ...done.filter((x) => !passed(x)).map((x) => ({ ...x, stays: true }))]; if (quiet) return { is: 'none', over }; if (done.length < fresh.length) return { is: 'open', over };
    return { is: await taken(address, now) !== null ? 'gone' : 'elsewhere', over };
  }

  const CODE = { replaced: 'authority-replaced', gone: 'authority-not-replaced', elsewhere: 'authority-elsewhere', open: 'authority-checking', offline: 'authority-checking' } as const;
  const OUTCOME: Record<keyof typeof CODE, Outcome> = { replaced: 'stored', gone: 'dropped', elsewhere: 'conflict', open: 'pending', offline: 'offline' };
  const row = (address: string, is: keyof typeof CODE, outdated = false): Recovery => ({ key: `authority:${address}`, outcome: OUTCOME[is], detail: `maintenance signing key of ${address}: ${is}`, sendAgain: is === 'gone', advice: outdated ? unread() : say(CODE[is]), authority: { contractAddress: address } });
  /** I241: the chain, or what reads it, is another version now: waiting does not end that. */
  const unread = (): Advice => ({ ...say('app-outdated'), text: SAY.outdatedOpen[ctx.lang] });

  /** Every contract with a key on its way: [] when there is none. A contract being replaced right now, in any tab, is left to that press. */
  /** One at a time: recover() while the watch is looking waits for it and looks itself, or it would pass over that contract and answer too early. */
  let looking: Promise<unknown> = Promise.resolve();
  const settleAll = (): Promise<Recovery[]> => { const mine = looking.then(settleEach); looking = mine.catch(() => {}); return mine; };
  async function settleEach(): Promise<Recovery[]> {
    const rows: Recovery[] = [];
    for (const address of new Set((await nexts()).map((x) => x.address))) {
      const s = await d.locks.request(lockOf(address), { mode: 'exclusive', ifAvailable: true }, async (lock) => (lock ? settle(address).catch((): Stand => ({ is: 'offline' })) : null));
      if (!s || (s.is === 'offline' && s.quiet)) continue; if (s.is === 'none') { leave(address, s); continue; }
      if (s.is === 'replaced' && knows(address, s.hash)) { leave(address, s); continue; }
      const r = row(address, s.is, s.outdated); rows.push(r); if (s.is === 'open' || s.is === 'offline') leave(address, s); else gives.set(r, () => leave(address, s));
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

  async function replace(spec: AuthoritySpec, pressed: Press = d.told.press(), w?: Waits): Promise<AuthorityOutcome> {
    if (!spec || typeof spec.contractAddress !== 'string' || !spec.contractAddress || !spec.compiledContract) throw new Error('call-guard/start: replaceAuthority({ contractAddress, compiledContract })');
    const bad = badProviders(spec.providers); if (bad) throw new Error(`call-guard/start: replaceAuthority: ${bad}`);
    const address = spec.contractAddress.toLowerCase();
    const no = (code: AdviceCode, sendAgain: boolean, error: unknown, status: CallStatus = statusOf(code)): AuthorityOutcome => ({ ok: false, contractAddress: address, status, sendAgain, advice: say(code), error });
    /** Nothing of it was handed over: the words of any other press (I240). */
    const notSent = (error: unknown): AuthorityOutcome => ({ ok: false, contractAddress: address, ...adviceForError(error instanceof NotSentError ? error : new NotSentError(String((error as Error)?.message ?? error), { cause: error }), ctx), error });
    const yes = (): AuthorityOutcome => ({ ok: true, contractAddress: address, advice: say('authority-replaced') });
    const why = (m: string) => new Error(`call-guard/start: ${m}`), /** What this press is for is done, with the key of an earlier one. */ other = () => no('authority-replaced', false, why('an earlier replacement landed first; the key given now was not used'));
    let out = () => {}; const tells = (s: Stand) => { out = () => leave(address, s); }; // (with the answer, once the locks are free)
    let given = false, held: unknown, over = false, stop = () => {}; const stopped = new Promise<void>((r) => { stop = () => { over = true; r(); }; });
    // I202: until the wallet is asked (it has rows of its own, start/wallet.ts): the chain, the proof server
    let end = () => {}, slow: ReturnType<typeof setTimeout> | undefined; const quiet = () => { clearTimeout(slow); end(); end = () => {}; };
    const waits = (): Recovery => ({ key: `authority:${address}`, outcome: 'busy', detail: 'nothing handed over yet', sendAgain: false, advice: adviceForStall('proving', ctx), authority: { contractAddress: address }, cancel: async () => {
      if (!given) stop(); else d.onRows([{ key: `authority:${address}`, outcome: 'busy', detail: 'handed over already', sendAgain: false, advice: say('cancel-too-late'), authority: { contractAddress: address } }]);
    } });
    // I330: the chain it is made on, asked beside the first look at the contract
    const waited = w?.take() ?? 0; /** I343: what is not ours, before midnight-js is asked: cancel() ends it as well. */ const or = <T>(p: T | Promise<T>): Promise<T> => Promise.race([Promise.resolve(p), stopped.then((): never => { throw moved ?? new TurnCancelledError(); })]);
    let there: ReturnType<typeof stillThere> | undefined, moved: NetworkChangedError | undefined, through = false, height: number | undefined; const began = performance.now(), ident = async () => (typeof d.chain.identity === 'function' ? d.chain.identity() : { network: await d.chain.genesis() });
    void ident().then((x: ChainIdentity) => { if (Number.isSafeInteger(x.height)) height = x.height; if (!through) there = stillThere(ident, x, (e) => { if (!given) { moved = e; stop(); } }, undefined, began); }).catch(() => {});
    const press = globalThis.crypto.randomUUID(), rowIn = (ms: number, atHold = false) => { quiet(); slow = setTimeout(() => { if (!given && !over) end = d.waits(waits(), atHold); }, ms); (slow as any)?.unref?.(); }; rowIn(Math.max(0, (d.timing.stallMs ?? 60_000) - waited));
    try {
      return await d.during(() => d.locks.request(`${lockOf(address)}:press`, { mode: 'exclusive', ifAvailable: true }, async (free) => !free ? ({ ...no('authority-checking', false, elsewhereError('the key of this contract is being replaced in another tab')), advice: { ...say('authority-checking'), text: SAY.authorityRunning[ctx.lang] } } as AuthorityOutcome) : d.locks.request(lockOf(address), { mode: 'exclusive' }, async (): Promise<AuthorityOutcome> => {
        // (settleAll() holds this one for a moment: waited for, and not taken for another press)
        const before = await settle(address);
        if (before.is === 'offline') return before.outdated ? { ...no('app-outdated', false, why('the chain cannot be read by this version'), 'needs-person'), advice: unread() } as AuthorityOutcome : no('network-down', true, why('the chain cannot be read, so nothing was sent'), 'not-sent');
        // an earlier press did it and nobody had heard: that was what this one is for, also when the app draws another key at every press (then the answer says that this one was not used)
        const its = (...hashes: unknown[]) => (spec.signingKey === undefined || hashes.includes(H(spec.signingKey)) ? yes() : other());
        if (before.is === 'replaced' && !knows(address, before.hash, pressed)) { tells(before); return its(before.hash); }
        // I322: it was told while this press was on its way
        const since = await d.told.since(pressed, (e) => e.circuitId === REPLACED && e.contractAddress === address && e.scope === vault.scope); if (since.length) return its(...since.map((e) => e.nextHash));
        await drop(address, before.over); // what is left of it would be taken for this one
        const now = await or(now_(address)); try { alone(now); } catch (error) { return no('authority-shared', false, error); } // I521
        const key = await taken(address, now);
        // I347: nothing of this contract was ever kept here: nothing says that another device replaced the key
        if (key === null && await vault.signingKeyMeta(address) === null && !(await vault.list()).entries.some((e) => e.contractAddress.toLowerCase() === address)) return { ...no('authority-elsewhere', false, why('nothing of this contract is on this device: join() it, or restore the backup of the device that has it, first'), 'needs-person'), advice: { ...say('authority-elsewhere'), text: SAY.keyNotOpened[ctx.lang] } } as AuthorityOutcome;
        if (key === null) return no('authority-elsewhere', false, why('the contract does not take the signing key stored here')); // I103
        // pressed again while one is open: the same new key, so whichever transaction lands, it is that one
        const open = (await nexts(address)).filter((x) => x.next.counter === String(now.counter));
        const fresh = spec.signingKey ?? open[0]?.next.signingKey ?? await or(d.tools.draw()), hash = H(fresh), id = `${NEXT_KEY}${hash.slice(0, 16)}`;
        if (hash === H(key)) return yes();
        const { inspect } = await or(d.sdk());
        let handOver = () => {}; const handed = new Promise<void>((r) => { handOver = r; });
        const midnightProvider = overlay(d.providers.midnightProvider);
        /** I522: the count that midnight-js signed it for. */
        let count: bigint | undefined, raced = false; const read = (its: AuthorityNow) => { if (given) return; try { if (alone(its).counter !== now.counter) { raced = true; throw why('the contract was changed while this was made, or an indexer is behind; not sent'); } count = its.counter; } catch (error) { held ??= error; throw error; } };
        /** What this press has written, and until when its key is kept. */
        let mine: Next | undefined;
        /** Everything before the hand-over: the new key is stored with the ids of its transaction. */
        const goes = async (tx: unknown) => {
          let was: { state: unknown } | undefined; const told = (await marks())[at(address, id)];
          try {
            const info = inspect(tx); if (!info.txIds.length || info.ttl === undefined) throw why('this transaction names no id or no TTL; not submitted'); if (count !== now.counter) throw why('nobody knows for which count of the contract this was signed; not submitted');
            mine = await vault.update<Next>(address, id, (is) => { was = { state: is ?? null }; const had = isNext(is) ? is : undefined, w = had && H(had) !== told ? had : undefined; /* (what was told is not looked for again: I531) */ return { v: 1, signingKey: fresh, counter: had && BigInt(had.counter) > now.counter ? had.counter : String(now.counter), ttl: Math.max(info.ttl!, w?.ttl ?? 0), txIds: [...new Set([...(w?.txIds ?? []), ...info.txIds])], since: w ? w.since : height ?? new Date().toISOString() }; }); // I100
            await there?.still(); rowIn(d.timing.stallMs ?? 60_000, true); /* I690: the wallet's row is over, and a file that a person saves can take minutes */ await d.hold?.(address, press); await there?.still(); await d.account('hand-over'); cancelled();
          } catch (error) {
            held = error; // (midnight-js wraps it)
            if (was && mine) await swap(address, { id, next: mine }, was.state).catch(() => { /* never sent: settle() drops it once its TTL is over */ });
            if (d.onlyBalances) await Promise.resolve().then(() => d.releaseUnsent?.(tx)).catch(() => {}); throw error; // I120: never handed over (I460: else nobody has paid for it yet)
          }
          given = true; quiet(); handOver();
        };
        midnightProvider.submitTx = async (tx: unknown) => {
          if (!given) await goes(tx);
          else { // I460: it came back paid (its old ids are in it still). I525
            const info = inspect(tx), told = (await marks())[at(address, id)], gone = why('nobody keeps the key of this transaction any more, or it was said to be over; not submitted'), more = (info.ttl ?? 0) > (mine?.ttl ?? 0);
            await vault.update<Next>(address, id, (w) => { if (!isNext(w) || H(w) === told) throw gone; return { ...w, ttl: Math.max(info.ttl ?? 0, w.ttl), txIds: [...new Set([...w.txIds, ...info.txIds])] }; }).catch((e) => { if (e === gone || more) throw e; });
          }
          return d.providers.midnightProvider.submitTx(tx);
        };
        // midnight-js would store the new key by itself, over the old one: only settle() does that
        const asked = d.wallet(), cancelled = () => { if (over) throw new TurnCancelledError(); }; void stopped.then(asked.stop);
        const walletProvider = new Proxy(asked.wallet, { get: (w, k) => (k === 'balanceTx' ? async (...a: unknown[]) => { cancelled(); quiet(); if (!d.onlyBalances) await goes(a[0]); /* I460: it may send it */ return w.balanceTx(...a); } : typeof w[k] === 'function' ? w[k].bind(w) : w[k]) });
        const privateStateProvider = new Proxy(vault as any, { get: (v, k) => (k === 'setSigningKey' ? async () => {} : typeof v[k] === 'function' ? v[k].bind(v) : v[k]) });
        let ended = false, failed: unknown, /** Why it failed before anybody stopped it. */ first: unknown;
        const sent = (async () => { await d.sure?.(address); await d.tools.replace({ ...ofContract(d.providers, spec.providers), walletProvider, midnightProvider, privateStateProvider }, spec.compiledContract, address, fresh, read); })().then(() => { ended = true; }, async (error) => { if (!over) first = asked.said() ?? error; if (!given && walletSaid(asked.said()) !== 'no') await there?.still(true).catch(() => {}); /* (then `moved` is why it failed) */ ended = true; failed = asked.said() ?? error ?? why('midnight-js gave no reason'); });
        await Promise.race([sent, handed, stopped]); quiet(); if (over && !given) failed = moved ?? first ?? new TurnCancelledError();
        const why_ = [moved, held, failed].find((e) => e instanceof BackupFirstError || e instanceof TooLateError || e instanceof AccountChangedError || e instanceof WalletSilentError || e instanceof NetworkChangedError); // (I161, I192, I199, I330)
        if (!given && held instanceof SharedError) return no('authority-shared', false, held);
        if (!given && raced && !over) { const s = await settle(address, performance.now() + waitMs); if (s.is === 'replaced') { tells(s); return its(s.hash); } } // I522: what came between may be the replacement of an earlier press
        if (!given && why_) return { ok: false, contractAddress: address, ...adviceForError(why_, ctx), error: why_ };
        if (!given) return notSent(failed); // (I172)
        const until = performance.now() + waitMs; let last: Stand = { is: 'open' };
        for (;;) {
          const back = ended; last = await settle(address, until); if (last.is !== 'open' && last.is !== 'offline') tells(last);
          if (last.is === 'replaced') return last.hash === hash ? yes() : other();
          if (last.is === 'gone') return no('authority-not-replaced', true, failed ?? why('the replacement did not get onto the chain'));
          if (last.is === 'elsewhere') return no('authority-elsewhere', false, failed ?? why('the key was replaced elsewhere'));
          if (back && failed !== undefined && last.is === 'open') { look(); return { ...no('authority-refused', true, failed), ...whose(failed, ctx) }; } // (I285)
          if (performance.now() > until) { look(); const r = no('authority-checking', false, failed ?? why('not on chain yet')); return last.outdated ? { ...r, status: 'needs-person', advice: unread() } as AuthorityOutcome : r; }
          await Promise.race([new Promise((r) => setTimeout(r, pollMs)), ...(ended ? [] : [sent])]);
        }
      })));
    } catch (error) { look(); if (!given) return notSent(error); const code = codeOfCause(error); return no(code !== undefined && AFTER.has(code) ? code : 'authority-checking', false, error); } finally { through = true; there?.end(); quiet(); if (over) d.letGo?.(press); /* I691 (after the answer: it says 'cancelled', not that no file was saved) */ out(); }
  }

  /** I352: as in start/deploy.ts. */
  const elsewhere = (given: string) => { const address = given.toLowerCase(); return {
    first: () => d.locks.request(`${lockOf(address)}:press`, { mode: 'shared' }, () => {}), open: async () => (await waiting(address)).map((x) => ({ id: x.id })),
    same: (e: JournalEntry) => e.circuitId === REPLACED && e.contractAddress === address && e.scope === vault.scope, row: (is: 'replaced') => row(address, is),
  }; };
  return { replace, settleAll, said, elsewhere, /** A new key of this contract is on its way (I532: none whose end was told). */ begun: async (address: string) => (await waiting(address.toLowerCase())).length > 0, stop: () => { stopped = true; clearTimeout(timer); } };
}
