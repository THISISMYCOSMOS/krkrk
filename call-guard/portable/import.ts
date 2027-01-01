// inspectBackup / importBackup (CONTRACTS 3): verdicts first, writes only through vault.importRecord (compare, then
// write, V-I10) and, for a carried call, the public guard.open() first and one guard.reconcile() at the end (3.7).
//   order per key: 1 unreadable, 2 foreign (whole file) -> 3 busy -> relation R (3.5) -> 10 carried if R is same /
//   fresh / newer and an entry is carried, else R itself. A carried entry on R = same whose point is behind the
//   device's lineage / generation (position() = older: the state came back, A -> B -> A) is 7 older, not 10; one beside
//   it (position() = diverged / unknown: a device with a history of its own, REPORT 2026-12-22 §2 라) is 8 / 9, not 10.
//   I64: a deployment of ./start travels as its journal entry (BackupPayload.deployments) into ctx.deploys: an open one before any
//   other write, the mark of one that landed after all of them; its row's key is `deployment:<address>`.
//   I200: a call without private state travels as its journal entry too (BackupPayload.requests) and is journaled with the carried calls;
//   its row's key is `request:<entry id>`.
//   A put-back tombstone (`undone`, §2 사) is no record: the next import of the same backup is 5 fresh and finishes.
// N3 (FINDINGS H8): a row is foreign for its key when its contract is not one the app imports into (ctx.contracts) or
// when the vault answers for another slot than the backup's contract and id. importBackup is all or nothing over the
// keys it decides to write: every device value is read again before the first write, keys the device holds are written
// before fresh keys and carried calls last, and the first failure stops the writes and puts back the keys written.
import { again, listAll } from '../src/core/again.ts';
import { isSince, wasTaken } from '../src/core/types.ts';
import { JournalUnreadableError, keyOf, eraOf, isSideKey, lockKeyOf, sideKey, LEDGER_ERA, type JournalEntry, type JournalStore } from '../src/browser.ts';
import { addressOf } from '../src/core/hash.ts';
import { H, ADDRESS, FINGERPRINT, endedHere, savedBy, stepHere, Unreadable, isDeploymentState, normGenesis, type Anchor, type BackupPayload, type Carried, type NetworkIdentity } from './format.ts';
import { openBox, respelled, verifyContents, type Contents } from './inner.ts';
import { sameScope } from '../src/core/account.ts';
import { keyring, type Keys } from './official.ts';
import { isDamaged } from '../src/core/errors.ts';
import { leadsTo, refusedOnly, requestKey } from './export.ts';
import { anchorOf, type AnchorRead, type AnchorReader } from './anchor.ts';
import { addsNothing, relation, oneStep, position, further, nothingSince, type Relation } from './relation.ts';
import { ImportOfflineError, StaleImportChoiceError, PortRaceError, PortableConfigError } from './errors.ts';
import { pointFields, type Expect, type PortMeta, type Slot, type VaultPort } from './vault-port.ts';

export type Verdict = 'unreadable' | 'foreign' | 'busy' | 'same' | 'fresh' | 'newer' | 'older' | 'diverged' | 'unknown' | 'carried';
/**
 * unreadable: 'file' (not a backup file, or its outer part is damaged), 'password' (the box did not open: another password, or
 * a damaged file; the two cannot be told apart), 'contents' (it opened, but what is inside breaks the format).
 * foreign: 'account'; 'network' (another networkId, or another genesis under another name); 'restarted' (the same networkId, but the
 * chain was started again since); 'contract' (N3).
 * busy: 'other-network' (this vault holds another network's states), 'entry-unreadable', 'tell-first' (I35), 'open-call', 'era', 'no-point', 'no-deploys' (I64: the file carries a deployment, and this
 * import was given no journal of deployments).
 */
export type ImportWhy = 'file' | 'password' | 'contents' | 'newer' | 'older' | 'account' | 'network' | 'restarted' | 'contract' | 'other-network' | 'entry-unreadable' | 'tell-first' | 'open-call' | 'era' | 'no-point' | 'no-deploys';
export interface PointView { lineage: string; generation: number; stateHash: string; /** I551: a request that landed left no private state. */ ended?: true }

/** What portable reads of a device's journal entry (the guard's EntryInfo). */
export interface DeviceEntry { key: string; id: string; contractAddress: string; privateStateId: string; scope?: string; phase?: string; txIds?: readonly string[]; ttl?: string; nextHash?: string; prevHash?: string; era?: string; slot?: string; refused?: string; landed?: string; carried?: true }
/** I50: a call nobody refused that landed and is saved, only not told yet: nothing open is left of it, so it holds up no import. */
const untold = (e: DeviceEntry) => e.landed !== undefined && !e.refused;
/** I35 S8 (FIX12): the slot keys that have a refused call moved aside (<slot>.r.<id>), readable or not. */
const asideOf = (list: { entries: ReadonlyArray<DeviceEntry>; unreadable: ReadonlyArray<{ key: string }> }) => new Set([
  ...list.entries.filter((e) => !untold(e) && (isSideKey(e.key) || (typeof e.slot === 'string' && e.slot !== ''))).map((e) => lockKeyOf(e.key)),
  ...list.unreadable.filter((u) => isSideKey(u.key)).map((u) => lockKeyOf(u.key)),
]);
/** I35 (ACCEPTANCE-RC3 #1): slots whose moved-aside refused call landed and is saved; only its user was not told yet. */
const toldAsideOf = (entries: ReadonlyArray<DeviceEntry>) => new Set(entries.filter((e) => isSideKey(e.key) && e.landed !== undefined && !untold(e)).map((e) => lockKeyOf(e.key)));
/** I151: a device's calls beside one slot, still open: null when one of them cannot be read. */
const besideOn = (list: { entries: ReadonlyArray<DeviceEntry>; unreadable: ReadonlyArray<{ key: string }> }, key: string): DeviceEntry[] | null =>
  list.unreadable.some((u) => isSideKey(u.key) && lockKeyOf(u.key) === key) ? null : list.entries.filter((e) => !untold(e) && isSideKey(e.key) && lockKeyOf(e.key) === key);
/** I151: every one of them is a call the backup carries too (an import of this file that was cut off left them, or it is the same device). */
const allCarried = (dev: DeviceEntry[] | null, asides: readonly JournalEntry[]) => !!dev && dev.every((e) => { const x = asides.find((a) => a.id === e.id); return !!x && sameCall(e, x); });
const HEX_BYTES = /^(?:[0-9a-f]{2})+$/;
/** I424: a deployment as it is journaled here: its bytes go from here only when its person presses it here (what a refused one had is read, and never sent: start/again.ts). */
const asCarried = (e: JournalEntry): JournalEntry => { const { tx, carriedTx, txTtl, ...x } = e, bytes = tx || carriedTx; return e.refused || e.landed !== undefined || !bytes ? e : { ...x, ...(txTtl ? {} : { carriedTx: bytes }) } as JournalEntry; };
/** How the guard gets a carried entry (guard.open()): what an entry with and one without private state have in common. */
const specOf = (e: JournalEntry) => ({ contractAddress: e.contractAddress.toLowerCase(), circuitId: e.circuitId, txIds: e.txIds!, ttl: e.ttl!, id: e.id, phase: 'submitted' as const, era: eraOf(e), ...(e.result !== undefined ? { result: e.result } : {}),
  ...(e.fallibleIn?.length ? { fallibleIn: e.fallibleIn } : {}), ...(e.refused ? { refused: e.refused, ...(wasTaken(e) ? { taken: true as const } : e.refusedBy ? { refusedBy: e.refusedBy } : {}) } : {}), ...(e.slot !== undefined ? { aside: { ...(e.passedBy ? { passedBy: e.passedBy } : {}) } } : {}), ...(e.passedRefused?.length ? { passedRefused: e.passedRefused } : {}),
  ...(!e.refused && e.refusedBy === undefined && !e.txTtl /* (I510: with less time than the request: only the device that has them sends them) */ && HEX_BYTES.test(e.tx || e.carriedTx || '') ? { tx: e.tx || e.carriedTx } : {}), // I152: sent from here only on a press of that request
  ...(FINGERPRINT.test(e.req ?? '') ? { req: e.req } : {}), ...(Number.isFinite(Date.parse(e.createdAt)) ? { createdAt: e.createdAt } : {}), ...(isSince(e.since) ? { since: e.since } : {}) /* I751: not by the clock of the other device */, ...(Number.isFinite(Date.parse(e.pressedAt ?? '')) ? { pressedAt: e.pressedAt } : {}) }); // I144, I372
const TELL_FIRST = 'on this device a call the wallet said it refused landed after all and the person has not been told yet (I35): tell them and guard.acknowledge() it, or call once more, then import';
/** The guard surface portable uses: all public (0.1, src/ unchanged). */
export interface GuardLike {
  pending(): Promise<{ entries: ReadonlyArray<DeviceEntry>; unreadable: ReadonlyArray<{ key: string; retry?: true }> }>;
  open(spec: { contractAddress: string; /** Left out, with a `slot`: a call without private state (I200). */ privateStateId?: string; slot?: string; circuitId: string; txIds: readonly string[]; ttl: string; nextPrivateState?: unknown; prevHash?: string; id: string; phase: 'submitted'; era: string; result?: JournalEntry['result']; req?: string; createdAt?: string; since?: number | string; pressedAt?: string; fallibleIn?: readonly number[]; refused?: string; refusedBy?: 'node'; taken?: true; aside?: { passedBy?: string }; passedRefused?: readonly string[]; tx?: string }): Promise<{ key: string; opened: boolean }>;
  reconcile(): Promise<ReadonlyArray<{ key: string; outcome: string; journal?: string; entry?: { id: string } }>>;
  /** I243: takes back this device's mark that a call is done, when the state it left is not here any more. */
  acknowledge?(key: string, seen: { id: string }): Promise<unknown>;
}
export interface ImportContext {
  password: string;
  /** keyring(): the keys derived so far, for a caller that reads one file twice, or has its key. Default: a new one per call. */
  keys?: Keys;
  vault: VaultPort;
  guard: GuardLike;
  /**
   * I64: where a deployment that was under way travels to: the journal of deployments (null: there is none), and the look at the
   * chain after it was written there. Asked for only when the file carries one. ./start gives it.
   */
  deploys?: {
    journal(): JournalStore | null; reconcile(): Promise<ReadonlyArray<{ entry?: { id: string }; outcome: string }>>;
    /** A restore that was cut off had this row still to write: what it left is no sign that the device settled the deployment. */
    unfinished?(rowKey: string): boolean;
  };
  /** I200: this device had this request (the key of its row) from a backup before, and knows what became of it. ./start gives it. */
  knows?(rowKey: string): boolean;
  /** I271: this device made the request with this entry id and stopped it before anything was handed over (its file may hold it all the same): nothing of it is brought here. ./start gives it. */
  stopped?(entryId: string): boolean;
  /** The network the app runs on: a file of another networkId is foreign. */
  networkId: string;
  /**
   * N3: the contract addresses this import may write (the app's target slots). A backup row of any other contract is
   * foreign for that key and nothing is written there. Absent: every row goes to its own contract's slot.
   */
  contracts?: readonly string[];
  indexerUri?: string;
  anchor?: AnchorReader;
  /** The ledger era the guard's SDK reads (Sdk.era; default LEDGER_ERA). A carried call of another era is busy (I37). */
  era?: string;
  /** The app's check of a state against the public ledger, shown for diverged / unknown (3.3 rows 8-9). */
  verify?: (state: unknown, about: { contractAddress: string; privateStateId?: string; side: 'device' | 'backup' }) => unknown;
  /**
   * importBackup: awaited once the file has opened and every key is judged, before the first write, and only when something will be
   * written: the keys. For a mark that tells a cut-off import apart later. If it throws, nothing was written.
   */
  beforeWrite?: (keys: string[]) => Promise<void>;
  /** One event per row of importBackup: no plaintext, no hashes (3.3.4). */
  onImport?: (e: ImportEvent) => void;
}
export interface ImportEvent { backupId?: string; key?: string; verdict: Verdict; changed: boolean; detail: string }
/** A person's decision for one key (operator panel, two-step), with the device value shown when deciding (0.10). take: where the two parted, or the backup is an earlier point that carries calls (they may have landed). */
export type ImportChoice =
  | { allowRollback: true; reason: string; seen: Expect }
  | { take: 'device' | 'backup'; seen: Expect }
  | { allowDelete: true; seen: Expect };
export interface ImportRow {
  /** Journal key keyOf(address, id, scope), or `signing-key:<address>`. Absent on a whole-file row. */
  key?: string;
  target?: { contractAddress: string; privateStateId?: string; signingKey?: true; deployment?: true; request?: true };
  /** I64, a deployment: what this device holds once it has landed (keys and state hashes, as ExportResult.held). I200, a request without private state: the key of its row. I321: what was refused, by its transactions. */
  leadsTo?: Array<{ key: string; hashes: string[] }>;
  verdict: Verdict;
  /** carried: the relation underneath (same / fresh / newer). */
  base?: 'same' | 'fresh' | 'newer';
  device?: PointView | null;
  backup?: PointView;
  /** The device value to hand back in a choice for this key. */
  seen?: Expect | null;
  /** True only when exactly this key changed (state + meta, or its journal entry), else nothing changed (3.3.4). */
  changed: boolean;
  /**
   * importBackup: 'written' | 'refused' | 'kept-device' | 'race' | 'error', or the guard outcome of a carried call; N3
   * (all or nothing): 'not-written' (another key failed first), 'undone' (written, then put back because another key
   * failed), 'undo-failed' (written and could not be put back).
   */
  outcome?: string;
  needs?: 'allowDelete' | 'allowRollback' | 'take';
  carriedEntry?: 'written' | 'resumed' | 'not-written';
  /** The state hash a carried call leads to (its entry's nextHash). */
  carriedHash?: string;
  /** I151: the same of the refused calls the backup carries beside the slot. */
  asideHashes?: readonly string[];
  /** I384: this device and the source device each went on from one point by a request of its own, and both came to the same value: verdict 'same'. */
  sideBySide?: true;
  /** I384: the backup is the earlier point, and of the calls it carries these lead to the very value this device has by a request of its own: the next-state hashes. */
  alikeHashes?: readonly string[];
  /** I401: the backup is the earlier point, and this device went on from there by these calls that it carries, and further since: the next-state hashes. */
  passedHashes?: readonly string[];
  /** The state holds a call that landed and nobody had been told of when the file was made (BackupPayload.untold). */
  untold?: true;
  /** I151: all that is carried on this key are calls the wallet (or the node) refused: nothing waits for them, they are watched. */
  refusedOnly?: true;
  /** I318: 'tell-first' for a request without private state: the key of the call of this device that is to be told (its row has another name). */
  here?: string;
  /** Why the verdict is unreadable, foreign or busy, for code that tells a person what to do (`detail` is for a log). */
  why?: ImportWhy;
  sourceMayContinue?: true;
  verify?: { device?: unknown; backup?: unknown };
  detail: string;
}
export interface ImportReport {
  backupId?: string; kind?: 'backup' | 'archive'; createdAt?: string; anchor?: Anchor; network?: NetworkIdentity; rows: ImportRow[];
  /** This very vault made the file: a call the file carries was in this device's own journal. */
  ownFile?: true;
  /**
   * importBackup only (N3): 'all' = every key the import decided to write was written (none to write counts);
   * 'none' = nothing of the backup stayed (a whole-file verdict, or a failure and every written key put back);
   * 'partial' = a failure left keys written (an undo failed, or a carried call was journaled before the failure).
   */
  applied?: 'all' | 'none' | 'partial';
  /** I144: how many values of the device that made the file it does not hold (exportBackup({ partial: true })). Absent: none. */
  missing?: number;
}

interface Asked { row: ImportRow; entry: JournalEntry }
interface Deployed { row: ImportRow; entry: JournalEntry; journal: JournalStore; /** I380: this device's record of the same deployment, which `entry` takes the place of. */ was?: JournalEntry }
/** I751: since when either of the two can be on chain: the earlier one. A height and a time cannot be compared: then the earlier of all the times there are, which the walk begins 30 minutes before (I250). */
export function sinceOf(a: JournalEntry, b: JournalEntry): number | string {
  const x = a.since ?? a.createdAt, y = b.since ?? b.createdAt; if (typeof x === 'number' && typeof y === 'number') return Math.min(x, y);
  return [x, y, a.createdAt, b.createdAt].filter((t): t is string => typeof t === 'string' && Number.isFinite(Date.parse(t))).reduce((m, t) => (Date.parse(t) < Date.parse(m) ? t : m));
}
/**
 * I380: one refused deployment keeps its record when it is made once more (./start, I73), so the two devices can each have it with transactions the other one knows nothing of. One record with all of
 * them, on every device: it landed when any of them did, and it is over only when none of them can land any more. null: this device's has them all, or it saw the deployment land.
 */
export function bothOf(dev: JournalEntry, e: JournalEntry): JournalEntry | null {
  const bare = (x: string) => x.toLowerCase().replace(/^0x/, ''), has = new Set((dev.txIds ?? []).map(bare)), ends = (x: JournalEntry) => Date.parse(x.ttl ?? '') || 0;
  // (I900: or it has the same ones until later: whoever paid moved their time after this device had taken the record over)
  if (dev.landed !== undefined || (!(e.txIds ?? []).some((x) => !has.has(bare(x))) && (e.landed !== undefined || ends(e) <= ends(dev)))) return null;
  const since = sinceOf(dev, e);
  // (the one that nobody refused holds the next press up: I63; one that landed has no state in it any more)
  const [on, other] = e.landed === undefined && (!dev.refused === !e.refused ? ends(e) > ends(dev) : !e.refused) ? [e, dev] : [dev, e], ids = new Set((on.txIds ?? []).map(bare));
  const its = on === e ? asCarried(e) : on, later = ends(other) > ends(on); // I790: the bytes of `on` keep the time they were made with (I510), or a press of it would find them to be another transaction (I47)
  return { ...its, txIds: [...on.txIds ?? [], ...(other.txIds ?? []).filter((x) => !ids.has(bare(x)))], ...(later ? { ttl: other.ttl, ...(!its.refused && (its.tx || its.carriedTx) && !its.txTtl ? { txTtl: on.ttl } : {}) } : {}), since };
}
interface Plan { row: ImportRow; slot: Slot; b: PortMeta; d: (PortMeta & { key?: string }) | null; state: unknown; entry?: JournalEntry; asides: JournalEntry[]; /** I242: what this device has cannot be opened. */ damaged?: true }
const view = (m: PortMeta): PointView => ({ lineage: m.lineage, generation: m.generation, stateHash: m.stateHash, ...(endedHere(m) ? { ended: true as const } : {}) });
const expectOf = (d: PortMeta | null): Expect | null => (d ? { generation: d.generation, stateHash: d.stateHash } : null);
const nameOf = (err: unknown) => String((err as Error)?.name ?? 'error').slice(0, 40);
const ACCEPTED = new Set<Relation>(['same', 'fresh', 'newer']);
/**
 * 3.3 row 3 exception (3.7), as guard.open() tells it (I42 ①): the device's entry is the carried call itself only if it
 * was sent and has the tx ids (I900: the one all of the other's), the next-state hash, the start-state hash and the era. The same id
 * with anything else is another call: busy, not resumed.
 */
const idsOf = (x: { txIds?: readonly string[] }) => (x.txIds ?? []).map((t) => t.toLowerCase().replace(/^0x/, '')), within = (a: string[], b: string[]) => a.every((t) => b.includes(t));
/** I900: whoever pays can move the time of a transaction, and give it another name beside its own, after the record went to another device: the two records are of one call as long as one has all the names of the other. */
const laterOf = (dev: { txIds?: readonly string[]; ttl?: string }, e: JournalEntry) => Date.parse(e.ttl!) > Date.parse(dev.ttl ?? '') || !within(idsOf(e), idsOf(dev));
const sameCall = (dev: DeviceEntry, e: JournalEntry) => (dev.phase === 'submitting' || dev.phase === 'submitted')
  && idsOf(dev).length > 0 && (within(idsOf(e), idsOf(dev)) || within(idsOf(dev), idsOf(e)))
  && typeof dev.ttl === 'string' && Number.isFinite(Date.parse(dev.ttl)) && dev.nextHash === e.nextHash && dev.prevHash === e.prevHash
  && eraOf(dev as JournalEntry) === eraOf(e);
/** R for a carried entry on equal hashes: same only on the very point (whichever of the two devices wrote it down) or a later one (3.3 row 10, REPORT §2 라). */
const carriedOnSame = (d: PortMeta, b: PortMeta): Relation => {
  if ((d.lineage === b.lineage && d.generation === b.generation && d.root === b.root) || oneStep(d, b)) return 'same';
  const at = position(d, b);
  return at === 'newer' ? 'same' : at;
};
/** What an entry leads to, as a point says it (I472: a request can remove the state, and 'absent' is no hash of a value). */
const leads = (e: Led): string | undefined => (e.nextPrivateState === null || e.nextPrivateState === undefined ? 'absent' : e.nextHash);
type Led = Pick<JournalEntry, 'id' | 'nextHash' | 'nextPrivateState'>;
/** R with the requests that come with b (entry, and the refused ones beside it). data: a private state of the app, no signing key and no record of the start path (that says itself which of the two has all: start/backup.ts). here: this device has an entry there. Pure: test/relation.model.ts holds it against the truth. */
export function judged(d: PortMeta | null, b: PortMeta, data: boolean, entry: Led | undefined, asides: Led[] = [], here = false): Relation {
  const r0 = relation(d, b); if (d === null) return r0;
  const ahead = data && r0 === 'diverged' ? further(d, b) : null; // I411
  const on = (entry || asides.length) && r0 === 'same' ? carriedOnSame(d, b) : null, r1 = on === 'diverged' && data && addsNothing(d, b) ? 'same' /* I445, I427: the points have other numbers, and this device has nothing else */ : on ?? ahead ?? r0;
  // I412, I418 (not where one of those requests, or one that came to the same value, was a step of this device)
  return data && !ahead && entry && !here && r1 === 'older' && nothingSince(d, b) && ![entry, ...asides].some((e) => d.past?.some((x) => x.endsWith(` ${e.id}`) || x.split(' ')[1] === leads(e)?.slice(0, 22))) ? 'newer' : r1;
}
/** I384: equal values of two requests: neither side is the other one's past. */
export const twoOfOne = (d: PortMeta, b: PortMeta): boolean => d.root === b.root && stepHere(d) !== undefined && stepHere(b) !== undefined && !oneStep(d, b) && position(d, b) === 'diverged' && !addsNothing(d, b) && !addsNothing(b, d);
const SAY: Record<Relation, string> = {
  same: 'the device already holds this state: nothing to write',
  fresh: 'the device holds nothing for this key: the backup is copied (the source device may go on writing: then the two part)',
  newer: 'the backup is a later point of the device\'s history: it is copied',
  older: 'the backup is an earlier point of the device\'s history: refused (allowRollback to go back; the chain may be ahead)',
  diverged: 'the device and the backup went separate ways: refused (a person takes one side)',
  unknown: 'no relation can be told (a cloned vault, or more than 16 forks): not judged, a person takes one side',
};

/** deployed: the deployments to write into the journal of deployments. */
interface Judged { report: ImportReport; plans: Plan[]; deployed: Deployed[]; /** I200: the calls without private state to journal. */ asked: Asked[] }
function wholeFile(verdict: 'unreadable' | 'foreign', detail: string, why: ImportWhy, head: Omit<ImportReport, 'rows'> = {}): Judged {
  return { report: { ...head, rows: [{ verdict, changed: false, detail, why }] }, plans: [], deployed: [], asked: [] };
}

async function judge(text: unknown, ctx: ImportContext): Promise<Judged> {
  if (!ctx || typeof ctx.password !== 'string' || !ctx.vault || !ctx.guard || typeof ctx.networkId !== 'string') throw new PortableConfigError('import needs { password, vault, guard, networkId, indexerUri | anchor }');
  // N3 (가): the target contracts, as contract addresses (lower case, no 0x); anything else is the app's mistake
  let allowed: Set<string> | null = null;
  if (ctx.contracts !== undefined) {
    const list = Array.isArray(ctx.contracts) ? ctx.contracts.map((a) => typeof a === 'string' ? addressOf(a).toLowerCase().replace(/^0x/, '') : '') : null;
    if (!list || list.some((a) => !ADDRESS.test(a))) throw new PortableConfigError('ctx.contracts must be a list of contract addresses (64 hex digits); nothing was judged');
    allowed = new Set(list);
  }
  const keys = ctx.keys ?? keyring(); let p: BackupPayload, c: Contents, password: string;
  try { const o = await openBox(text, ctx.password, keys); p = o.payload; c = await verifyContents(p, password = o.password, keys); }
  catch (err) { if (err instanceof Unreadable) return wholeFile('unreadable', err.message, err.why); throw err; }
  const went = <E extends { id: string }>(l: E[]) => l.filter((e) => !ctx.stopped?.(e.id));
  if ([...p.journal, ...p.deployments ?? [], ...p.requests ?? []].some((e) => ctx.stopped?.(e.id))) { p = { ...p, journal: went(p.journal), ...(p.deployments ? { deployments: went(p.deployments) } : {}), ...(p.requests ? { requests: went(p.requests) } : {}) }; c = await verifyContents(p, password, keys); }
  const head: Omit<ImportReport, 'rows'> = { backupId: p.backupId, kind: p.kind, createdAt: p.createdAt, anchor: p.anchor, network: p.network, ...(typeof p.missing === 'number' && p.missing > 0 ? { missing: p.missing } : {}), ...(p.source.vaultId === ctx.vault.vaultId ? { ownFile: true as const } : {}) };
  // 3.2.1: the network now, read fresh; unread -> nothing judged, nothing changed
  let genesis: string, origin: AnchorRead['origin'];
  try { const a = await anchorOf(ctx).read(); genesis = normGenesis(a.genesis); origin = a.origin; } catch (err) { throw new ImportOfflineError(String((err as Error)?.message ?? err), err); }
  if (!genesis) throw new ImportOfflineError('no genesis hash');
  if (genesis !== p.network.genesis) return wholeFile('foreign', 'a backup of another (pre-restart) network: its genesis hash differs from this network\'s', p.network.networkId === ctx.networkId ? 'restarted' : 'network', head);
  if (p.network.networkId !== ctx.networkId) return wholeFile('foreign', `a backup of another network (${p.network.networkId.slice(0, 24)})`, 'network', head);
  // ACCEPTANCE-RC3 #9: a re-created devnet keeps its networkId and its genesis; block 1 tells the two apart. A file without
  // it (the reader gave none) was read at anchor.chainTime (a block >= 1 of its chain): before this chain's block 1 = another chain
  if (origin && (p.network.origin ? p.network.origin !== origin.hash : p.kind === 'backup' && p.anchor.height >= 1 && Date.parse(p.anchor.chainTime) < Date.parse(origin.time))) {
    return wholeFile('foreign', 'a backup from before this network was re-created: the same genesis, another block 1', 'restarted', head);
  }
  const vault = ctx.vault, scope = vault.scope;
  if (!sameScope(p.source.scope, scope)) return wholeFile('foreign', 'a backup of another account', 'account', head);
  if (p.source.scope !== scope) { p = respelled(p, scope); c = await verifyContents(p, password, keys); } // I232: checked as it was made, and once more under the names it has here

  // device facts for verdict 3
  const pend = await listAll({ list: () => ctx.guard.pending() }); // I334: thrown: nothing is judged from what could not be read
  const open = new Map<string, DeviceEntry | null>();
  for (const e of pend.entries) open.set(e.key, e);
  for (const u of pend.unreadable) open.set(u.key, null);
  // I35 S8 (FIX12): a refused call moved aside on a slot (<slot>.r.<id>) is an open call on it too, and the backup knows nothing of
  // it unless it carries that very call (I151): the key is busy until it settled, or a double landing could be hidden
  const aside = asideOf(pend), toldAside = toldAsideOf(pend.entries);
  const unscoped = new Set(pend.entries.filter((e) => e.scope === undefined).map((e) => `${e.contractAddress.toLowerCase()}\u0000${e.privateStateId}`));
  const vnet = await vault.network();
  const away = vnet.state === 'foreign-network' || (vnet.recorded !== undefined && (normGenesis(vnet.recorded.genesis) !== genesis || vnet.recorded.networkId !== ctx.networkId || (!!vnet.recorded.origin && !!origin && vnet.recorded.origin !== origin.hash)));
  const era = typeof ctx.era === 'string' && ctx.era ? ctx.era : LEDGER_ERA;
  const busyWhy = (key: string, pair: string | null, entry: JournalEntry | undefined, asides: JournalEntry[]): [ImportWhy, string] | null => {
    if (away) return ['other-network', 'this vault holds another network\'s states (foreign-network): archive() first'];
    if (open.has(key)) {
      const dev = open.get(key)!;
      if (dev === null) return ['entry-unreadable', 'this device has an unreadable journal entry on this key: fix or discard it first'];
      if (dev.landed !== undefined && !untold(dev)) return ['tell-first', TELL_FIRST];
      if (untold(dev)) { /* settled here; a carried call goes past it (guard.open()) */ }
      else if (!entry || dev.id !== entry.id) return ['open-call', 'this device has an unsettled call on this key: reconcile() first'];
      else if (!sameCall(dev, entry)) return ['open-call', 'this device holds another call under the carried call\'s id (other tx ids, TTL, next state, start state or era): reconcile() first'];
    }
    if (toldAside.has(key)) return ['tell-first', TELL_FIRST]; // reconcile() alone never clears a marker
    if (aside.has(key) && !allCarried(besideOn(pend, key), asides)) return ['open-call', 'this device has a refused call moved aside on this key, still unsettled (I35 S8): reconcile() it first'];
    if (pair !== null && unscoped.has(pair)) return ['open-call', 'this device has an unsettled call journaled without a scope on this pair: reconcile() it first'];
    const alien = [...(entry ? [entry] : []), ...asides].find((e) => eraOf(e) !== era);
    if (alien) return ['era', `the carried call was built for ledger era ${eraOf(alien)}, this guard reads ${era} (I37)`];
    return null;
  };

  const plans: Plan[] = [];
  const shown = async (st: unknown, about: { contractAddress: string; privateStateId?: string; side: 'device' | 'backup' }) => {
    try { return await ctx.verify!(st, about); } catch (err) { return { error: nameOf(err) }; }
  };
  const judgeOne = async (slot: Slot, b: PortMeta, state: unknown, entry: JournalEntry | undefined, pair: string | null, target: ImportRow['target'], asides: JournalEntry[] = []) => {
    /** I367: a call that is open here, and that the backup knows too or that never went from here, while the backup is of this very point and brings no call that is not here: nothing is written, and the call goes on from here. */
    const goesOn = (r: Relation) => r === 'same' && !toldAside.has(slot.key) && !!open.get(slot.key) && open.get(slot.key)!.landed === undefined && !entry && (open.get(slot.key)!.carried || asides.some((e) => e.id === open.get(slot.key)!.id)) && asides.every((e) => besideOn(pend, slot.key)?.some((x) => x.id === e.id));
    let calls = !!entry || asides.length > 0;
    // I242: what is damaged here cannot be compared with anything, and nobody can read it any more: a value the backup has comes in as on a device without one
    let damaged = false; const d = await vault.meta(slot).catch((err) => { if (!isDamaged(err) || !vault.dropDamaged || state === null || state === undefined) throw err; damaged = true; return null; }); // 1.2.2 + 1.2.5 under the key lock first (3.2.2, V-I11)
    // N3 (가), 3.3 row 2 per key: the slot is the backup's own contract slot, and one the app imports into
    const other = allowed && !allowed.has(slot.contractAddress) ? 'a backup of another contract than the ones this app imports into (ctx.contracts): not imported'
      : slot.kind === 'state' && d && typeof d.key === 'string' && d.key !== slot.key ? 'the vault answered for another slot than the backup\'s contract and id (a port bound to one contract?): not imported'
      : null;
    if (other) { plans.push({ row: { key: slot.key, target, verdict: 'foreign', device: null, backup: view(b), seen: null, changed: false, detail: other, why: 'contract' }, slot, b, d: null, state, asides: [] }); return; }
    const r0 = relation(d, b);
    // 3.3 row 10 needs the backup's point not behind the device: equal hashes after A -> B -> A would replay a settled
    // call and roll the device back without allowRollback (E2E f1). Such a carried point is older (row 7).
    // REPORT 2026-12-22 §2 라: nor beside it. A device with a history of its own (store wiped and the default state made
    // again, or two devices parted from one backup) can hold the same hash on another branch: position() is diverged or
    // unknown there, and the carried call would move this device's own history. Same hash + carried entry is carried
    // only when the backup's point IS the device's point or a later one (newer); else R is that position (rows 7-9).
    const data = slot.kind === 'state' && !slot.privateStateId.startsWith('(');
    const r: Relation = judged(d, b, data, entry, asides, open.has(slot.key));
    // I886: what this device has was saved by that very request, and it has no entry of it any more, or only the mark that it landed: it is over here, and nothing of it comes in
    if (d && r === 'same' && (!open.has(slot.key) || open.get(slot.key)?.landed !== undefined)) { if (entry && savedBy(d, entry.id)) entry = undefined; asides = asides.filter((e) => !savedBy(d, e.id)); calls = !!entry || asides.length > 0; }
    const still = goesOn(r0), busy = still && !away ? null : busyWhy(slot.key, pair, entry, asides); if (still) { calls = false; asides = []; }
    const verdict: Verdict = busy ? 'busy' : calls && ACCEPTED.has(r) ? 'carried' : r;
    const row: ImportRow = { key: slot.key, target, verdict, device: d ? view(d) : null, backup: view(b), seen: expectOf(d), changed: false, detail: busy?.[1] ?? SAY[r], ...(busy ? { why: busy[0] } : {}), ...(entry ? { carriedHash: entry.nextHash! } : {}), ...(asides.length ? { asideHashes: asides.map((e) => e.nextHash!) } : {}), ...(calls && (!entry || entry.refused) ? { refusedOnly: true as const } : {}), ...((no) => (no.length ? { leadsTo: no.map(refusedOnly) } : {}))([...asides, ...(entry ? [entry] : [])].filter((e) => e.refused)) };
    // I384: an equal value is no word that it was the same request (I167): the id of the call says that. (Of more than 16 steps nobody here knows the first ones: nothing is said)
    if (d && slot.kind === 'state') {
      const steps = [d.by, ...(d.past ?? [])], beside = (d.past?.length ?? 0) < 16 ? [...asides, ...(entry ? [entry] : [])].filter((e) => leads(e) === d.stateHash && !steps.some((x) => x?.endsWith(` ${e.id}`))) : [];
      if (verdict === 'same' && twoOfOne(d, b)) row.sideBySide = true;
      const passed = [...asides, ...(entry ? [entry] : [])].filter((e) => steps.some((x) => x?.endsWith(` ${e.id}`)) || besideOn(pend, slot.key)?.some((x) => x.id === e.id)) /* (I419: or it is beside the slot here as well, and what becomes of it is told here) */; if (verdict === 'older' && passed.length) row.passedHashes = passed.map((e) => e.nextHash!);
      if (verdict === 'older' && beside.length) row.alikeHashes = beside.map((e) => e.nextHash!);
    }
    if (verdict === 'carried') { row.base = r as 'same' | 'fresh' | 'newer'; row.detail = `a call pending on the source device is carried (${r}); it is journaled here first and settled from the chain`; }
    if (calls && verdict !== 'carried' && verdict !== 'busy') { row.carriedEntry = 'not-written'; row.detail += '; the carried call is not journaled unless the backup side is taken'; }
    if (verdict === 'older') row.needs = 'allowRollback';
    if (verdict === 'diverged' || verdict === 'unknown') row.needs = 'take';
    if ((verdict === 'newer' || (verdict === 'carried' && r === 'newer')) && b.tombstone && d && d.stateHash !== 'absent') { row.needs = 'allowDelete'; row.detail += '; the backup deletes a state this device holds: only with allowDelete'; }
    if (verdict === 'fresh' || verdict === 'newer' || verdict === 'same' || verdict === 'carried') row.sourceMayContinue = true;
    if ((verdict === 'diverged' || verdict === 'unknown') && ctx.verify) {
      const dev = d && !d.tombstone && d.stateHash !== 'absent' ? await vault.read(slot) : null;
      row.verify = { device: await shown(dev, { ...target!, side: 'device' }), backup: await shown(state, { ...target!, side: 'backup' }) };
    }
    plans.push({ row, slot, b, d, state, asides, ...(entry ? { entry } : {}), ...(damaged ? { damaged: true as const } : {}) });
  };
  const inPoints = new Set<string>(), untoldKeys = new Set(p.untold ?? []);
  for (const k of p.contracts) {
    for (const pt of k.points) {
      const key = keyOf(k.contractAddress, pt.privateStateId, scope);
      inPoints.add(key);
      const b: PortMeta = pointFields(pt);
      await judgeOne({ kind: 'state', key, contractAddress: k.contractAddress, privateStateId: pt.privateStateId }, b, c.states.get(key) ?? null, c.carried.get(key), `${k.contractAddress}\u0000${pt.privateStateId}`, { contractAddress: k.contractAddress, privateStateId: pt.privateStateId }, c.asides.get(key));
    }
  }
  // 3.3.3: signing keys use the same table without the journal / era conditions and without 10
  for (const pt of p.signingKeys?.points ?? []) {
    const b: PortMeta = pointFields(pt);
    await judgeOne({ kind: 'signing', key: `signing-key:${pt.contractAddress}`, contractAddress: pt.contractAddress }, b, c.signing.get(pt.contractAddress) ?? null, undefined, null, { contractAddress: pt.contractAddress, signingKey: true });
  }
  const rows = plans.map((x) => x.row);
  for (const r of rows) if (untoldKeys.has(r.key!)) r.untold = true;
  // 2.2.2 / 3.3 row 3: a carried entry whose key has no point is busy (nothing to put under it)
  for (const [key, e] of [...c.carried, ...[...c.asides].filter(([k]) => !c.carried.has(k)).map(([k, l]) => [k, l[0]] as const)]) if (!inPoints.has(key)) rows.push({ key, target: { contractAddress: e.contractAddress.toLowerCase(), privateStateId: e.privateStateId }, verdict: 'busy', changed: false, detail: 'the backup carries a call for a key it holds no state for: not imported', why: 'no-point' });
  // I64: a deployment whose key this device does not hold is journaled here; the chain decides it as on the device that made it
  const deployed: Deployed[] = [];
  for (const { asked, ...x } of c.deployments as Carried[]) {
    const e: JournalEntry = FINGERPRINT.test(asked ?? '') ? { ...x, req: asked } : x; // I470
    const row: ImportRow = { key: `deployment:${e.contractAddress}`, target: { contractAddress: e.contractAddress, privateStateId: e.privateStateId, deployment: true }, verdict: 'carried', changed: false, detail: 'a contract deployment of the source device: it is journaled here and settled from the chain', leadsTo: leadsTo(e), sourceMayContinue: true };
    rows.push(row);
    const busy = (why: ImportWhy, detail: string) => { row.verdict = 'busy'; row.why = why; row.detail = detail; delete row.leadsTo; };
    if (allowed && !allowed.has(e.contractAddress)) { row.verdict = 'foreign'; row.why = 'contract'; row.detail = 'a deployment of another contract than the ones this app imports into (ctx.contracts): not imported'; delete row.leadsTo; continue; }
    if (away) { busy('other-network', 'this vault holds another network\'s states (foreign-network): archive() first'); continue; }
    if (eraOf(e) !== era) { busy('era', `the deployment was built for ledger era ${eraOf(e)}, this guard reads ${era} (I37)`); continue; }
    const journal = ctx.deploys?.journal() ?? null;
    if (!journal) { busy('no-deploys', 'the backup carries a contract deployment and this import has no journal of deployments (./start has one): not imported'); continue; }
    let dev: JournalEntry | null;
    try { dev = await again(() => journal.get(e.key), (x) => x instanceof JournalUnreadableError); } catch (x) { if (!(x instanceof JournalUnreadableError)) throw x; busy('entry-unreadable', 'this device has an unreadable record of this deployment: discard it first'); continue; }
    if (dev && dev.id !== e.id) { busy('open-call', 'this device holds another deployment at this address: reconcile() it first'); continue; }
    const key = await vault.meta({ kind: 'signing', key: `signing-key:${e.contractAddress}`, contractAddress: e.contractAddress });
    // the key goes last into the vault (I61): with it here, this device has settled the deployment, or imported its result
    const settled = !!key && key.stateHash !== 'absent' && (e.landed !== undefined ? !ctx.deploys?.unfinished?.(row.key!) : (isDeploymentState(e.nextPrivateState) && key.stateHash === H(e.nextPrivateState.signingKey)));
    const both = dev ? bothOf(dev, e) : null;
    if (both) { row.leadsTo = leadsTo(both); row.detail = 'this device has this deployment with other transactions than the source device: its record gets those as well'; deployed.push({ row, entry: both, journal, was: dev! }); continue; }
    if (dev || settled) { row.verdict = 'same'; row.detail = 'this device already has this deployment: nothing to write'; continue; }
    if (e.landed !== undefined && !c.signing.has(e.contractAddress)) { rows.pop(); continue; } // a marker whose key is not in the file: nothing to tell
    deployed.push({ row, entry: asCarried(e), journal });
  }
  // I200: a call without private state: journaled here unless this device has that very call, or had it before and knows how it ended
  const asked: Asked[] = [];
  for (const e of c.requests) {
    const row: ImportRow = { key: requestKey(e.id), target: { contractAddress: e.contractAddress, request: true }, verdict: 'carried', base: 'fresh', changed: false, detail: 'a call without private state of the source device: it is journaled here and settled from the chain', leadsTo: [e.refused ? refusedOnly(e) : { key: requestKey(e.id), hashes: [] }], sourceMayContinue: true, ...(e.refused ? { refusedOnly: true as const } : {}) };
    rows.push(row);
    const no = (verdict: Verdict, detail: string, why?: ImportWhy) => { row.verdict = verdict; row.detail = detail; delete row.base; if (why) { row.why = why; delete row.leadsTo; delete row.sourceMayContinue; } };
    const here = pend.entries.find((x) => x.id === e.id), slot = e.slot ?? e.key, there = open.get(slot);
    if (allowed && !allowed.has(e.contractAddress)) no('foreign', 'a request on another contract than the ones this app imports into (ctx.contracts): not imported', 'contract');
    else if (away) no('busy', 'this vault holds another network\'s states (foreign-network): archive() first', 'other-network');
    else if (eraOf(e) !== era) no('busy', `the request was built for ledger era ${eraOf(e)}, this guard reads ${era} (I37)`, 'era');
    else if (here && here.landed === undefined && sameCall(here, e) && laterOf(here, e)) { row.detail = 'this device already has this request, and the source device knows more of its transactions: its record gets that as well'; asked.push({ row, entry: e }); } // I900
    else if (here || head.ownFile || ctx.knows?.(row.key!)) no('same', here ? 'this device already has this request: nothing to write' : 'this device had this request before, and it is over: nothing to write');
    else if (open.has(sideKey(slot, e.id)) || there === null) no('busy', 'this device has an unreadable journal entry in the place of this request: fix or discard it first', 'entry-unreadable');
    else if (there && !untold(there) && there.landed !== undefined) { no('busy', TELL_FIRST, 'tell-first'); row.here = there.key; } // I318
    else if (there && !untold(there)) no('busy', 'this device has another call without private state in the place of this one: reconcile() first', 'open-call');
    else asked.push({ row, entry: e });
  }
  return { report: { ...head, rows }, plans, deployed, asked };
}

/** Verdicts only: nothing is written (the vault may settle an interrupted write of its own, 1.2.5). */
export async function inspectBackup(text: unknown, ctx: ImportContext): Promise<ImportReport> {
  return (await judge(text, ctx)).report;
}

/** What a choice decides on: the verdict it answers. */
const answers = (ch: ImportChoice, row: ImportRow) =>
  'allowRollback' in ch ? row.verdict === 'older'
  : 'take' in ch ? row.verdict === 'diverged' || row.verdict === 'unknown' || (row.verdict === 'older' && (row.carriedHash !== undefined || row.asideHashes !== undefined))
  : row.needs === 'allowDelete';

export async function importBackup(text: unknown, ctx: ImportContext, choices: Record<string, ImportChoice> = {}): Promise<ImportReport> {
  const { report, plans, deployed, asked } = await judge(text, ctx);
  const emit = (r: ImportRow) => { try { ctx.onImport?.({ backupId: report.backupId, key: r.key, verdict: r.verdict, changed: r.changed, detail: r.detail }); } catch { /* the app's handler */ } };
  if (!plans.length && !deployed.length && !asked.length && report.rows.length && report.rows[0].key === undefined) { report.applied = 'none'; report.rows.forEach(emit); return report; }

  // 0.10: every choice is checked against the device value and verdict judged just now, before anything is written
  const byKey = new Map(plans.map((x) => [x.row.key!, x]));
  for (const [key, ch] of Object.entries(choices ?? {})) {
    const x = byKey.get(key);
    if (!x) throw new StaleImportChoiceError(key, 'the backup holds no such key');
    const okShape = ch && typeof ch === 'object' && ch.seen && typeof ch.seen === 'object' && Number.isSafeInteger(ch.seen.generation) && typeof ch.seen.stateHash === 'string'
      && ('allowRollback' in ch ? ch.allowRollback === true && typeof ch.reason === 'string' && ch.reason.length > 0 : 'take' in ch ? ch.take === 'device' || ch.take === 'backup' : 'allowDelete' in ch && ch.allowDelete === true);
    if (!okShape) throw new PortableConfigError(`the choice for ${key.slice(0, 12)}… is not { allowRollback: true, reason, seen } | { take, seen } | { allowDelete: true, seen }; nothing was changed`);
    if (!answers(ch, x.row)) throw new StaleImportChoiceError(key, `the verdict is ${x.row.verdict} now`);
    if (!x.d || x.d.generation !== ch.seen.generation || x.d.stateHash !== ch.seen.stateHash) throw new StaleImportChoiceError(key, 'the device value changed');
  }

  // What each row does, decided before anything is written (refusals take their outcome here).
  type Todo = { x: Plan; act: 'copy' | 'rollback' | 'carry'; expect: Expect | null; writeState: boolean };
  const todo: Todo[] = [];
  for (const x of plans) {
    const ch = choices?.[x.row.key!];
    switch (x.row.verdict) {
      // a put-back tombstone (undone, REPORT §2 사) is the device value the copy is conditional on; none -> null
      case 'fresh': todo.push({ x, act: 'copy', expect: expectOf(x.d), writeState: true }); break;
      case 'newer':
        if (x.row.needs === 'allowDelete' && !ch) { x.row.outcome = 'refused'; break; }
        todo.push({ x, act: 'copy', expect: expectOf(x.d), writeState: true }); break;
      case 'carried':
        if (x.row.needs === 'allowDelete' && !ch) { x.row.outcome = 'refused'; x.row.carriedEntry = 'not-written'; break; }
        todo.push({ x, act: 'carry', expect: expectOf(x.d), writeState: x.row.base !== 'same' }); break;
      case 'older':
        if (!ch) { x.row.outcome = 'refused'; break; }
        if ('take' in ch) { // I271: with the calls it carries the backup's side is no earlier point any more: they are journaled here, and the chain leads on from it
          if (ch.take === 'device') x.row.outcome = 'kept-device'; else todo.push({ x, act: 'carry', expect: ch.seen, writeState: true });
          break;
        }
        todo.push({ x, act: 'rollback', expect: ch.seen, writeState: true }); break;
      case 'diverged': case 'unknown':
        if (!ch) { x.row.outcome = 'refused'; break; }
        if ('take' in ch && ch.take === 'device') { x.row.outcome = 'kept-device'; break; }
        todo.push({ x, act: x.entry || x.asides.length ? 'carry' : 'copy', expect: ch.seen, writeState: true }); break;
      default: break; // foreign, busy, same: nothing
    }
  }
  const NOT_WRITTEN = '; not written: another key of this import could not be written (all or nothing)';
  const skip = (t: Todo) => { t.x.row.outcome = 'not-written'; t.x.row.detail += NOT_WRITTEN; if (t.act === 'carry') t.x.row.carriedEntry = 'not-written'; };

  if (todo.length || deployed.length || asked.length) await ctx.beforeWrite?.([...todo.map((t) => t.x.row.key!), ...[...deployed, ...asked].map((x) => x.row.key!)]);
  // N3 (나) before the first write: every device value read again (meta, and the state itself for the put-back)
  const prev = new Map<Plan, unknown>();
  let failed: Plan | null = null;
  for (const t of todo) {
    const x = t.x;
    try {
      const m = await ctx.vault.meta(x.slot).catch((err) => { if (x.damaged && isDamaged(err)) return null; throw err; });
      let same = m === null ? x.d === null : x.d !== null && m.generation === x.d.generation && m.lineage === x.d.lineage && m.stateHash === x.d.stateHash;
      if (same && x.d && !x.d.tombstone && x.d.stateHash !== 'absent') {
        const st = await ctx.vault.read(x.slot);
        same = H(st) === x.d.stateHash;
        prev.set(x, st);
      } else prev.set(x, null);
      if (!same) { x.row.outcome = 'race'; x.row.detail += '; the device changed after the verdict: nothing written, inspect again'; failed = x; break; }
    } catch (err) { x.row.outcome = 'error'; x.row.detail += `; the device value could not be read again (${nameOf(err)}): nothing written`; failed = x; break; }
  }
  if (failed) {
    for (const t of todo) if (t.x !== failed) skip(t);
    for (const x of [...deployed, ...asked]) { x.row.outcome = 'not-written'; x.row.carriedEntry = 'not-written'; x.row.detail += NOT_WRITTEN; }
    report.applied = 'none';
    report.rows.forEach(emit);
    return report;
  }

  const carried: Plan[] = [];
  const done: Plan[] = [];
  let stays = false;
  const write = async (x: Plan, expect: Expect | null, mode: 'copy' | 'rollback') => {
    let dropped = false;
    try {
      if (x.damaged) { stays = true; dropped = await ctx.vault.dropDamaged!(x.slot); } // (I318: not before all else is known to be as it was, and from here on nobody can say that nothing was written)
      await ctx.vault.importRecord(x.slot, x.state, x.b, expect, mode); x.row.changed = true; x.row.outcome ??= 'written'; return true;
    } catch (err) {
      x.row.outcome = nameOf(err) === 'PortRaceError' ? 'race' : 'error';
      // I506: the calls it carries are journaled first, and a value that could not be opened goes first: then it is not so that nothing was done
      const but = [x.row.carriedEntry === 'written' ? 'the calls it carries are journaled here' : '', dropped ? 'the damaged value that was here was removed' : ''].filter(Boolean).join(' and '), none = but ? `the private state was not written, but ${but}` : 'nothing written';
      x.row.detail += x.row.outcome === 'race' ? `; the device changed meanwhile: ${none}, inspect again` : `; the write failed (${nameOf(err)}): ${none}${but ? '' : ' for this key'}`; if (dropped) x.row.changed = true;
      failed ??= x;
      return false;
    }
  };
  // 3.7: journal first (V-I13), then the state, outside any vault lock; reconcile() once at the end. open() gets the
  // carried prevHash (I42 ③: a 'submitted' entry states the state it was built on) and the carried era, which row 3
  // already found equal to this guard's (I37); with the same id and the same call it writes nothing (I42 ①).
  const carry = async (x: Plan, expect: Expect | null, writeState: boolean) => {
    // I35 S8 (FIX12): asked again right before open(): a wallet refusal on this device since the inspection moved a call
    // aside on this key (narrows the window; guard.open() itself does not look aside for 'submitted')
    let clear = false;
    try { clear = allCarried(besideOn(await ctx.guard.pending(), x.slot.key), x.asides); } catch { /* not known */ }
    // I243: this device has written down that this very call landed and is saved, and its store is at the point before it (damaged, or gone back): the mark would end the
    // carried call at once, and its state would never come. The chain is asked again instead
    try { for (const m of (await ctx.guard.pending()).entries) if (untold(m) && lockKeyOf(m.key) === x.slot.key && [...x.asides, ...(x.entry ? [x.entry] : [])].some((e) => e.id === m.id)) await ctx.guard.acknowledge?.(m.key, { id: m.id }); } catch { clear = false; }
    if (!clear) { x.row.outcome = 'race'; x.row.carriedEntry = 'not-written'; x.row.detail += '; a refused call was moved aside on this key meanwhile (I35 S8): nothing written, inspect again'; failed ??= x; return; }
    // I151: the refused calls beside the slot first: a carried call that went past them is never here without them
    let wrote = false;
    for (const e of [...x.asides, ...(x.entry ? [x.entry] : [])]) {
      try {
        const rec = await ctx.guard.open({ ...specOf(e), privateStateId: e.privateStateId, nextPrivateState: e.nextPrivateState, prevHash: e.prevHash! });
        wrote ||= rec.opened;
      } catch (err) {
        x.row.outcome = 'error'; x.row.carriedEntry = wrote ? 'written' : 'not-written'; x.row.detail += `; the carried call could not be journaled here (${nameOf(err)}): ${wrote ? 'only the refused calls before it were' : 'nothing written'}`; failed ??= x;
        if (wrote) { x.row.changed = true; carried.push(x); }
        return;
      }
    }
    x.row.carriedEntry = wrote ? 'written' : 'resumed';
    if (wrote) x.row.changed = true;
    carried.push(x);
    if (writeState) await write(x, expect, 'copy');
  };
  // I64: a deployment that is open goes first: it goes back exactly (its entry is removed) while nothing has settled it, and it
  // needs nothing else of the file. The mark of one that landed goes last: it says that key and state are stored here
  const written: Deployed[] = []; let lost = false;
  const place = async (list: Deployed[]) => {
    for (const x of list) {
      if (failed || lost) { x.row.outcome = 'not-written'; x.row.carriedEntry = 'not-written'; x.row.detail += NOT_WRITTEN; continue; }
      try {
        if (x.was) { const now = await x.journal.get(x.was.key); if (now?.id !== x.was.id || now.landed !== undefined || now.updatedAt !== x.was.updatedAt) throw new PortRaceError('the record of this deployment changed'); await x.journal.put(x.entry); }
        else if (!await x.journal.create(x.entry)) throw new PortRaceError('another entry is there now');
        x.row.changed = true; x.row.carriedEntry = 'written'; written.push(x);
      } catch (err) { lost = true; x.row.outcome = nameOf(err) === 'PortRaceError' ? 'race' : 'error'; x.row.carriedEntry = 'not-written'; x.row.detail += `; it could not be journaled here (${nameOf(err)}): nothing written`; }
    }
  };
  await place(deployed.filter((x) => x.entry.landed === undefined));
  // N3 (나): keys the device holds first (they go back exactly), fresh keys next, carried calls last (a journaled call
  // cannot be taken back through the guard's public surface); the first failure stops the rest
  const neverHeld = (x: Plan) => x.d === null || (x.d.tombstone === true && x.d.undone === true);
  const rank = (t: Todo) => t.act === 'carry' ? 2 : neverHeld(t.x) ? 1 : 0;
  for (const t of [...todo].sort((p, q) => rank(p) - rank(q))) {
    if (failed || lost) { skip(t); continue; }
    const x = t.x;
    if (t.act === 'carry') { await carry(x, t.expect, t.writeState); continue; }
    if (await write(x, t.expect, t.act)) {
      done.push(x);
      if (t.act === 'rollback') x.row.detail += '; rolled back on an operator\'s choice: the chain may be ahead of this state';
    }
  }
  // I200: beside every private state, so only the guard has something to say about them: journaled like a carried call, and last as those are
  const requests: Asked[] = [];
  for (const x of asked) {
    if (failed || lost) { x.row.outcome = 'not-written'; x.row.carriedEntry = 'not-written'; x.row.detail += NOT_WRITTEN; continue; }
    try { const rec = await ctx.guard.open({ ...specOf(x.entry), slot: x.entry.slot ?? x.entry.key }); x.row.carriedEntry = rec.opened ? 'written' : 'resumed'; x.row.changed = rec.opened; requests.push(x); }
    catch (err) { lost = true; x.row.outcome = 'error'; x.row.carriedEntry = 'not-written'; x.row.detail += `; the request could not be journaled here (${nameOf(err)}): nothing written`; }
  }
  await place(deployed.filter((x) => x.entry.landed !== undefined));
  // N3 (나): put back what this import wrote, newest first, each only while it still holds the backup's value
  if (failed || lost) for (const x of written) {
    try { if (x.was) await x.journal.put(x.was); else await x.journal.remove(x.entry.key, x.entry.id); x.row.outcome = 'undone'; x.row.changed = false; x.row.carriedEntry = 'not-written'; x.row.detail += '; taken back (all or nothing: another key failed)'; }
    catch (err) { x.row.outcome = 'undo-failed'; x.row.detail += `; could not be taken back (${nameOf(err)}): it stays journaled here`; stays = true; }
  }
  if (failed || lost) {
    for (const x of done.reverse()) {
      try {
        const now = await ctx.vault.meta(x.slot);
        if (!now || now.stateHash !== x.b.stateHash) throw new PortRaceError('the key changed after this import wrote it');
        // a fresh key goes back to no state: a tombstone point on a lineage of this vault, after the backup's point,
        // marked undone (REPORT §2 사): R reads it as no record, so this backup (or any other) is fresh there next time
        const back: PortMeta = x.d ? { ...pointFields(x.d), ...(x.d.tombstone && x.d.undone ? { undone: true as const } : {}) }
          : { root: x.b.root, lineage: `${ctx.vault.vaultId}.${globalThis.crypto.randomUUID()}`, generation: x.b.generation + 1, ancestry: [{ lineage: x.b.lineage, generation: x.b.generation }, ...x.b.ancestry].slice(0, 16), stateHash: 'absent', tombstone: true, undone: true };
        await ctx.vault.importRecord(x.slot, x.d ? prev.get(x) ?? null : null, back, { generation: now.generation, stateHash: now.stateHash }, 'copy');
        x.row.outcome = 'undone';
        x.row.changed = !x.d;
        x.row.detail += x.d ? '; put back to the device value (all or nothing: another key failed)' : '; put back to no state (all or nothing: another key failed): an undone tombstone stays, so this key is fresh again next time';
      } catch (err) { x.row.outcome = 'undo-failed'; x.row.detail += `; could not be put back (${nameOf(err)}): the backup value stays for this key`; stays = true; }
    }
  }
  if ((carried.length || requests.length) && (failed || lost)) stays = true; // a journaled call stays and is settled from the chain (3.7)
  // I507: what was written is written, whether or not it can be settled now: the report says so, and the next reconcile() settles it
  const settled = async <T>(g: { reconcile(): Promise<readonly T[]> }, rows: readonly { row: ImportRow }[]): Promise<readonly T[]> => {
    try { return await g.reconcile(); }
    catch (err) { for (const x of rows) x.row.detail += `; how its calls stand could not be asked now (${nameOf(err)}): they stay journaled here, and the next reconcile() settles them`; return (err as { results?: T[] } | null)?.results ?? []; }
  };
  if (carried.length || requests.length) {
    const rs = await settled(ctx.guard, [...requests, ...carried]);
    for (const x of requests) x.row.outcome = rs.find((y) => y.entry?.id === x.entry.id)?.outcome ?? 'not-settled';
    for (const x of carried) {
      const r = rs.find((y) => y.key === x.row.key) ?? rs.find((y) => lockKeyOf(y.key) === x.row.key);
      if (r) x.row.outcome = r.outcome; else x.row.outcome ??= 'not-settled';
    }
  }
  if (written.length && !failed && !lost) {
    const rs = await settled(ctx.deploys!, written);
    for (const x of written) x.row.outcome = rs.find((y) => y.entry?.id === x.entry.id)?.outcome ?? 'not-settled';
  }
  report.applied = !report.rows.length ? 'none' /* an empty file: nothing came back */ : !failed && !lost ? 'all' : stays ? 'partial' : 'none';
  report.rows.forEach(emit);
  return report;
}

