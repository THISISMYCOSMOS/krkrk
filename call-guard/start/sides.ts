// call-guard/start: this device and a backup of the same person, and which of the two goes on (INVARIANTS I271, I272; the table of every state the
// two can be in, and what each button does there, is in docs/fixes/w-shell.md; test/sides.unit.ts goes through it). portable says how the points of the two lie to each
// other; what is left to say here is one thing: the backup can hold a request that was under way when it was made. Until the chain says what became of it nobody
// knows which side is newer (waits); once it landed, the backup has something this device lacks, and the two are apart although portable calls the backup's point older.
//   same, comes (the backup is newer, or there is nothing here), ahead (this device is newer)   one press, nothing to decide
//   waits                                                                                      nothing changes; the same press again once it is decided
//   apart                                                                                      a person chooses: 'here' or 'backup'. Neither side is thrown away
import type { ImportChoice, ImportReport, ImportRow } from '../portable/index.ts';
import type { ChainReader, JournalEntry } from '../src/browser.ts';
import { decide } from '../src/core/decide.ts';
import { STEPS } from './steps.ts';
import { PAYMENT } from './transfer.ts';

/** here: this device's data goes on, and the backup's is put aside. backup: the other way round. */
export type Side = 'here' | 'backup';
/** What became of a request that was under way when the backup was made. */
export type Fate = 'landed' | 'gone' | 'open';
/**
 * Asked of the chain as the call guard asks for its own requests (the same proof, the same time limits). What never gets a plain answer (an entry without its ids, in part on
 * chain, of another era) counts as landed: then a person chooses, and nobody waits for nothing. Throws when the chain cannot be read now.
 */
export async function fateOf(chain: ChainReader, e: JournalEntry, o: { marginMs: number; era?: string }): Promise<Fate> {
  if (!e.txIds?.length || !Number.isFinite(Date.parse(e.ttl ?? '')) || (e.phase !== 'submitting' && e.phase !== 'submitted')) return 'landed';
  const answer = await chain.observe(e.txIds, { until: Date.parse(e.ttl!) + o.marginMs, since: e.since ?? e.createdAt });
  const { outcome, detail } = decide({ ...e, scope: undefined }, { pre: false, chain: { ok: true, answer, network: answer.network }, storedHash: e.prevHash, ...(o.era ? { era: o.era } : {}) }, o.marginMs);
  if (outcome === 'offline') throw new Error(`call-guard/start: ${detail}`, { cause: new TypeError('fetch failed') });
  return outcome === 'dropped' ? 'gone' : outcome === 'pending' ? 'open' : 'landed';
}

/**
 * I462: in how many minutes the last of these requests is over at the latest: what their own transactions say (another device, another setting, a clock that was wrong, the wallet's own hour), by the
 * chain's clock. usual: what the app's setting gives, for one that has no transaction yet. The chain does not say what time it is: by this device's clock, and never less than usual.
 */
export async function minutesLeft(chain: ChainReader, es: readonly { readonly txIds?: readonly string[]; readonly ttl?: string }[], o: { marginMs: number; usual: number }): Promise<number> {
  const sent = es.filter((e) => e.txIds?.length && Number.isFinite(Date.parse(e.ttl ?? ''))); if (!sent.length) return o.usual;
  const now = await inTime(chain.observe([...sent[0].txIds!]).then((a) => a.time.getTime()).catch(() => NaN)), last = Math.max(...sent.map((e) => Date.parse(e.ttl!))) + o.marginMs;
  const left = Math.max(1, Math.ceil((last - (Number.isFinite(now) ? now : Date.now())) / 60_000)); return Number.isFinite(now) && sent.length === es.length ? left : Math.max(o.usual, left);
}
/** A sentence waits this long for the chain's clock, no longer. */
const inTime = (p: Promise<number>): Promise<number> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<number>((r) => { t = setTimeout(() => r(NaN), 3_000); })]).finally(() => clearTimeout(t)); };

export const isKey = (r: ImportRow) => r.target?.signingKey === true;
/** The next-state hash of every request the backup carries on this key, in the slot and beside it. */
export const hashesOf = (r: ImportRow) => [...(r.carriedHash ? [r.carriedHash] : []), ...(r.asideHashes ?? [])];
/**
 * The requests of the backup whose result this device may lack although its data is newer than the backup's. Not: the file is this device's own, it holds just that
 * result, or went on from it (I401), or it settled the request itself after an earlier restore (took).
 */
export const lacks = (report: Pick<ImportReport, 'ownFile'>, r: ImportRow, took: (hash: string) => boolean) => (report.ownFile || r.verdict !== 'older' ? [] : hashesOf(r).filter((h) => h !== r.device?.stateHash && !r.passedHashes?.includes(h) && !took(h)));
/** I384: the requests of the backup that lead to the very data this device has, which got there by one of its own: the two would be the same request, made on both devices. Nothing is missing here, and it counts twice. */
export const alike = (report: Pick<ImportReport, 'ownFile'>, r: ImportRow, took: (hash: string) => boolean) => (report.ownFile ? [] : (r.alikeHashes ?? []).filter((h) => !took(h)));
/** How one key of the two stands: 'apart', 'waits', or as portable says. fate: of the hashes lacks() gives. */
export function standOf(report: Pick<ImportReport, 'ownFile'>, r: ImportRow, took: (hash: string) => boolean, fate: (hash: string) => Fate): 'apart' | 'waits' | 'settled' {
  if (r.verdict === 'diverged' || r.verdict === 'unknown' || r.verdict === 'foreign' || r.needs === 'allowDelete') return 'apart';
  const of = lacks(report, r, took).map(fate); if (alike(report, r, took).map(fate).includes('open')) return 'waits'; return of.includes('landed') ? 'apart' : of.includes('open') ? 'waits' : 'settled';
}

/** The two values of one key while a restore looks at them (nothing of them stays in a report). */
export type Values = Partial<Record<'device' | 'backup', unknown>>;
export interface SidesDeps {
  /** The contract takes the signing key this device has for it; undefined: it could not be asked. */
  counts: (address: string) => Promise<boolean | undefined>;
  /** What this device has now. */
  read: (address: string, id: string) => Promise<unknown>;
  /** I244: puts a private state aside before the other one goes on (start/closing.ts). shape: the app's number of it (I234), absent: as the stored one. */
  aside: (address: string, id: string, value: unknown, shape?: number) => Promise<unknown>;
}
/**
 * I244, I271: the person was told that the two are apart, and chose. Not everything is a side: a payment that was made stays made and a step that is done stays done, whichever
 * of the two knows of it, and a signing key the contract takes stays. carried: the requests in the backup that can be on chain, with the number of the values they lead to.
 */
export async function choicesFor(side: Side, rows: ImportRow[], values: (address: string, id: string) => Values & { shape?: number } | undefined, carried: { address: string; id: string; value: unknown }[], d: SidesDeps): Promise<Record<string, ImportChoice>> {
  const out: Record<string, ImportChoice> = {};
  for (const r of rows) if (r.key && r.seen) {
    const at = r.target!.contractAddress, id = r.target!.privateStateId!, v = id === undefined ? undefined : values(at, id) as { device?: any; backup?: any; shape?: number } | undefined; let take: 'device' | 'backup' = side === 'here' ? 'device' : 'backup';
    if (isKey(r)) { const ours = await d.counts(at); if (ours !== undefined) take = ours ? 'device' : 'backup'; }
    else if (id === PAYMENT) take = v?.device?.done === undefined && v?.backup?.done !== undefined ? 'backup' : 'device';
    else if (id === STEPS) take = (v?.backup?.done?.length ?? 0) > (v?.device?.done?.length ?? 0) ? 'backup' : 'device';
    else if (take === 'backup') { const was = await d.read(at, id); if (was !== null) await d.aside(at, id, was); }
    else for (const x of [v?.backup, ...carried.filter((e) => e.address.toLowerCase() === at.toLowerCase() && e.id === id).map((e) => e.value)]) if (x !== undefined && x !== null) await d.aside(at, id, x, v?.shape ?? 0); // (the last one put aside is offered first: what its request led to)
    if (r.needs === 'allowDelete') { if (take === 'backup') out[r.key] = { allowDelete: true, seen: r.seen }; }
    else if (take === 'backup' || r.verdict !== 'older') out[r.key] = { take, seen: r.seen };
  }
  return out;
}
