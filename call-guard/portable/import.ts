// inspectBackup / importBackup (CONTRACTS 3): verdicts first, writes only through vault.importRecord (compare, then
// write, V-I10) and, for a carried call, the public guard.open() first and one guard.reconcile() at the end (3.7).
//   order per key: 1 unreadable, 2 foreign (whole file) -> 3 busy -> relation R (3.5) -> 10 carried if R is same /
//   fresh / newer and an entry is carried, else R itself. A carried entry on R = same whose point is behind the
//   device's lineage / generation (position() = older: the state came back, A -> B -> A) is 7 older, not 10.
import { keyOf, eraOf, LEDGER_ERA, type JournalEntry } from '../src/browser.ts';
import { H, Unreadable, normGenesis, type Anchor, type BackupPayload, type NetworkIdentity } from './format.ts';
import { openFile, verifyContents, type Contents } from './inner.ts';
import { anchorOf, type AnchorReader } from './anchor.ts';
import { relation, position, type Relation } from './relation.ts';
import { ImportOfflineError, StaleImportChoiceError } from './errors.ts';
import type { Expect, PortMeta, Slot, VaultPort } from './vault-port.ts';

export type Verdict = 'unreadable' | 'foreign' | 'busy' | 'same' | 'fresh' | 'newer' | 'older' | 'diverged' | 'unknown' | 'carried';
export interface PointView { lineage: string; generation: number; stateHash: string }

/** What portable reads of a device's journal entry (the guard's EntryInfo). */
export interface DeviceEntry { key: string; id: string; contractAddress: string; privateStateId: string; scope?: string; phase?: string; txIds?: readonly string[]; ttl?: string; nextHash?: string; prevHash?: string; era?: string }
/** The guard surface portable uses: all public (0.1, src/ unchanged). */
export interface GuardLike {
  pending(): Promise<{ entries: ReadonlyArray<DeviceEntry>; unreadable: ReadonlyArray<{ key: string }> }>;
  open(spec: { contractAddress: string; privateStateId: string; circuitId: string; txIds: readonly string[]; ttl: string; nextPrivateState: unknown; prevHash: string; id: string; phase: 'submitted'; era: string }): Promise<{ key: string; opened: boolean }>;
  reconcile(): Promise<ReadonlyArray<{ key: string; outcome: string; journal?: string }>>;
}
export interface ImportContext {
  password: string;
  vault: VaultPort;
  guard: GuardLike;
  /** The network the app runs on: a file of another networkId is foreign. */
  networkId: string;
  indexerUri?: string;
  anchor?: AnchorReader;
  /** The ledger era the guard's SDK reads (Sdk.era; default LEDGER_ERA). A carried call of another era is busy (I37). */
  era?: string;
  /** The app's check of a state against the public ledger, shown for diverged / unknown (3.3 rows 8-9). */
  verify?: (state: unknown, about: { contractAddress: string; privateStateId?: string; side: 'device' | 'backup' }) => unknown;
  /** One event per row of importBackup: no plaintext, no hashes (3.3.4). */
  onImport?: (e: ImportEvent) => void;
}
export interface ImportEvent { backupId?: string; key?: string; verdict: Verdict; changed: boolean; detail: string }
/** A person's decision for one key (operator panel, two-step), with the device value shown when deciding (0.10). */
export type ImportChoice =
  | { allowRollback: true; reason: string; seen: Expect }
  | { take: 'device' | 'backup'; seen: Expect }
  | { allowDelete: true; seen: Expect };
export interface ImportRow {
  /** Journal key keyOf(address, id, scope), or `signing-key:<address>`. Absent on a whole-file row. */
  key?: string;
  target?: { contractAddress: string; privateStateId?: string; signingKey?: true };
  verdict: Verdict;
  /** carried: the relation underneath (same / fresh / newer). */
  base?: 'same' | 'fresh' | 'newer';
  device?: PointView | null;
  backup?: PointView;
  /** The device value to hand back in a choice for this key. */
  seen?: Expect | null;
  /** True only when exactly this key changed (state + meta, or its journal entry), else nothing changed (3.3.4). */
  changed: boolean;
  /** importBackup: 'written' | 'refused' | 'kept-device' | 'race' | 'error', or the guard outcome of a carried call. */
  outcome?: string;
  needs?: 'allowDelete' | 'allowRollback' | 'take';
  carriedEntry?: 'written' | 'resumed' | 'not-written';
  sourceMayContinue?: true;
  verify?: { device?: unknown; backup?: unknown };
  detail: string;
}
export interface ImportReport { backupId?: string; kind?: 'backup' | 'archive'; createdAt?: string; anchor?: Anchor; network?: NetworkIdentity; rows: ImportRow[] }

interface Plan { row: ImportRow; slot: Slot; b: PortMeta; d: PortMeta | null; state: unknown; entry?: JournalEntry }
const view = (m: PortMeta): PointView => ({ lineage: m.lineage, generation: m.generation, stateHash: m.stateHash });
const expectOf = (d: PortMeta | null): Expect | null => (d ? { generation: d.generation, stateHash: d.stateHash } : null);
const nameOf = (err: unknown) => String((err as Error)?.name ?? 'error').slice(0, 40);
const ACCEPTED = new Set<Relation>(['same', 'fresh', 'newer']);
/**
 * 3.3 row 3 exception (3.7), as guard.open() tells it (I42 ①): the device's entry is the carried call itself only if it
 * was sent and has every carried tx id, the TTL, the next-state hash, the start-state hash and the era. The same id
 * with anything else is another call: busy, not resumed.
 */
const sameCall = (dev: DeviceEntry, e: JournalEntry) => (dev.phase === 'submitting' || dev.phase === 'submitted')
  && (e.txIds ?? []).every((t) => dev.txIds?.some((d) => d.toLowerCase().replace(/^0x/, '') === t.toLowerCase().replace(/^0x/, '')))
  && typeof dev.ttl === 'string' && Date.parse(dev.ttl) === Date.parse(e.ttl!) && dev.nextHash === e.nextHash && dev.prevHash === e.prevHash
  && eraOf(dev as JournalEntry) === eraOf(e);
const SAY: Record<Relation, string> = {
  same: 'the device already holds this state: nothing to write',
  fresh: 'the device holds nothing for this key: the backup is copied (the source device may go on writing: then the two part)',
  newer: 'the backup is a later point of the device\'s history: it is copied',
  older: 'the backup is an earlier point of the device\'s history: refused (allowRollback to go back; the chain may be ahead)',
  diverged: 'the device and the backup went separate ways: refused (a person takes one side)',
  unknown: 'no relation can be told (a cloned vault, or more than 16 forks): not judged, a person takes one side',
};

function wholeFile(verdict: 'unreadable' | 'foreign', detail: string, head: Omit<ImportReport, 'rows'> = {}): { report: ImportReport; plans: Plan[] } {
  return { report: { ...head, rows: [{ verdict, changed: false, detail }] }, plans: [] };
}

async function judge(text: unknown, ctx: ImportContext): Promise<{ report: ImportReport; plans: Plan[] }> {
  if (!ctx || typeof ctx.password !== 'string' || !ctx.vault || !ctx.guard || typeof ctx.networkId !== 'string') throw new Error('call-guard portable: import needs { password, vault, guard, networkId, indexerUri | anchor }');
  let p: BackupPayload, c: Contents;
  try { p = await openFile(text, ctx.password); c = await verifyContents(p, ctx.password); }
  catch (err) { if (err instanceof Unreadable) return wholeFile('unreadable', err.message); throw err; }
  const head: Omit<ImportReport, 'rows'> = { backupId: p.backupId, kind: p.kind, createdAt: p.createdAt, anchor: p.anchor, network: p.network };
  // 3.2.1: the network now, read fresh; unread -> nothing judged, nothing changed
  let genesis: string;
  try { genesis = normGenesis((await anchorOf(ctx).read()).genesis); } catch (err) { throw new ImportOfflineError(String((err as Error)?.message ?? err)); }
  if (!genesis) throw new ImportOfflineError('no genesis hash');
  if (genesis !== p.network.genesis) return wholeFile('foreign', 'a backup of another (pre-restart) network: its genesis hash differs from this network\'s', head);
  if (p.network.networkId !== ctx.networkId) return wholeFile('foreign', `a backup of another network (${p.network.networkId.slice(0, 24)})`, head);
  const vault = ctx.vault, scope = vault.scope;
  if (p.source.scope !== scope) return wholeFile('foreign', 'a backup of another account', head);

  // device facts for verdict 3
  const pend = await ctx.guard.pending();
  const open = new Map<string, DeviceEntry | null>();
  for (const e of pend.entries) open.set(e.key, e);
  for (const u of pend.unreadable) open.set(u.key, null);
  const unscoped = new Set(pend.entries.filter((e) => e.scope === undefined).map((e) => `${e.contractAddress.toLowerCase()}\u0000${e.privateStateId}`));
  const vnet = await vault.network();
  const away = vnet.state === 'foreign-network' || (vnet.recorded !== undefined && (normGenesis(vnet.recorded.genesis) !== genesis || vnet.recorded.networkId !== ctx.networkId));
  const era = typeof ctx.era === 'string' && ctx.era ? ctx.era : LEDGER_ERA;
  const busyWhy = (key: string, pair: string | null, entry?: JournalEntry): string | null => {
    if (away) return 'this vault holds another network\'s states (foreign-network): archive() first';
    if (open.has(key)) {
      const dev = open.get(key)!;
      if (dev === null) return 'this device has an unreadable journal entry on this key: fix or discard it first';
      if (!entry || dev.id !== entry.id) return 'this device has an unsettled call on this key: reconcile() first';
      if (!sameCall(dev, entry)) return 'this device holds another call under the carried call\'s id (other tx ids, TTL, next state, start state or era): reconcile() first';
    }
    if (pair !== null && unscoped.has(pair)) return 'this device has an unsettled call journaled without a scope on this pair: reconcile() it first';
    if (entry && eraOf(entry) !== era) return `the carried call was built for ledger era ${eraOf(entry)}, this guard reads ${era} (I37)`;
    return null;
  };

  const plans: Plan[] = [];
  const shown = async (st: unknown, about: { contractAddress: string; privateStateId?: string; side: 'device' | 'backup' }) => {
    try { return await ctx.verify!(st, about); } catch (err) { return { error: nameOf(err) }; }
  };
  const judgeOne = async (slot: Slot, b: PortMeta, state: unknown, entry: JournalEntry | undefined, pair: string | null, target: ImportRow['target']) => {
    const d = await vault.meta(slot); // 1.2.2 + 1.2.5 under the key lock first (3.2.2, V-I11)
    const r0 = relation(d, b);
    // 3.3 row 10 needs the backup's point not behind the device: equal hashes after A -> B -> A would replay a settled
    // call and roll the device back without allowRollback (E2E f1). Such a carried point is older (row 7).
    const r: Relation = entry && r0 === 'same' && d && position(d, b) === 'older' ? 'older' : r0;
    const busy = busyWhy(slot.key, pair, entry);
    const verdict: Verdict = busy ? 'busy' : entry && ACCEPTED.has(r) ? 'carried' : r;
    const row: ImportRow = { key: slot.key, target, verdict, device: d ? view(d) : null, backup: view(b), seen: expectOf(d), changed: false, detail: busy ?? SAY[r] };
    if (verdict === 'carried') { row.base = r as 'same' | 'fresh' | 'newer'; row.detail = `a call pending on the source device is carried (${r}); it is journaled here first and settled from the chain`; }
    if (entry && verdict !== 'carried' && verdict !== 'busy') { row.carriedEntry = 'not-written'; row.detail += '; the carried call is not journaled unless the backup side is taken'; }
    if (verdict === 'older') row.needs = 'allowRollback';
    if (verdict === 'diverged' || verdict === 'unknown') row.needs = 'take';
    if ((verdict === 'newer' || (verdict === 'carried' && r === 'newer')) && b.tombstone && d && d.stateHash !== 'absent') { row.needs = 'allowDelete'; row.detail += '; the backup deletes a state this device holds: only with allowDelete'; }
    if (verdict === 'fresh' || verdict === 'newer' || verdict === 'same' || verdict === 'carried') row.sourceMayContinue = true;
    if ((verdict === 'diverged' || verdict === 'unknown') && ctx.verify) {
      const dev = d && !d.tombstone && d.stateHash !== 'absent' ? await vault.read(slot) : null;
      row.verify = { device: await shown(dev, { ...target!, side: 'device' }), backup: await shown(state, { ...target!, side: 'backup' }) };
    }
    plans.push({ row, slot, b, d, state, ...(entry ? { entry } : {}) });
  };
  const inPoints = new Set<string>();
  for (const k of p.contracts) {
    for (const pt of k.points) {
      const key = keyOf(k.contractAddress, pt.privateStateId, scope);
      inPoints.add(key);
      const b: PortMeta = { root: pt.root, lineage: pt.lineage, generation: pt.generation, ancestry: pt.ancestry, stateHash: pt.stateHash, ...(pt.tombstone ? { tombstone: true as const } : {}) };
      await judgeOne({ kind: 'state', key, contractAddress: k.contractAddress, privateStateId: pt.privateStateId }, b, c.states.get(key) ?? null, c.carried.get(key), `${k.contractAddress}\u0000${pt.privateStateId}`, { contractAddress: k.contractAddress, privateStateId: pt.privateStateId });
    }
  }
  // 3.3.3: signing keys use the same table without the journal / era conditions and without 10
  for (const pt of p.signingKeys?.points ?? []) {
    const b: PortMeta = { root: pt.root, lineage: pt.lineage, generation: pt.generation, ancestry: pt.ancestry, stateHash: pt.stateHash, ...(pt.tombstone ? { tombstone: true as const } : {}) };
    await judgeOne({ kind: 'signing', key: `signing-key:${pt.contractAddress}`, contractAddress: pt.contractAddress }, b, c.signing.get(pt.contractAddress) ?? null, undefined, null, { contractAddress: pt.contractAddress, signingKey: true });
  }
  const rows = plans.map((x) => x.row);
  // 2.2.2 / 3.3 row 3: a carried entry whose key has no point is busy (nothing to put under it)
  for (const [key, e] of c.carried) if (!inPoints.has(key)) rows.push({ key, target: { contractAddress: e.contractAddress.toLowerCase(), privateStateId: e.privateStateId }, verdict: 'busy', changed: false, detail: 'the backup carries a call for a key it holds no state for: not imported' });
  return { report: { ...head, rows }, plans };
}

/** Verdicts only: nothing is written (the vault may settle an interrupted write of its own, 1.2.5). */
export async function inspectBackup(text: unknown, ctx: ImportContext): Promise<ImportReport> {
  return (await judge(text, ctx)).report;
}

/** What a choice decides on: the verdict it answers. */
const answers = (ch: ImportChoice, row: ImportRow) =>
  'allowRollback' in ch ? row.verdict === 'older'
  : 'take' in ch ? row.verdict === 'diverged' || row.verdict === 'unknown'
  : row.needs === 'allowDelete';

export async function importBackup(text: unknown, ctx: ImportContext, choices: Record<string, ImportChoice> = {}): Promise<ImportReport> {
  const { report, plans } = await judge(text, ctx);
  const emit = (r: ImportRow) => { try { ctx.onImport?.({ backupId: report.backupId, key: r.key, verdict: r.verdict, changed: r.changed, detail: r.detail }); } catch { /* the app's handler */ } };
  if (!plans.length && report.rows.length && report.rows[0].key === undefined) { report.rows.forEach(emit); return report; }

  // 0.10: every choice is checked against the device value and verdict judged just now, before anything is written
  const byKey = new Map(plans.map((x) => [x.row.key!, x]));
  for (const [key, ch] of Object.entries(choices ?? {})) {
    const x = byKey.get(key);
    if (!x) throw new StaleImportChoiceError(key, 'the backup holds no such key');
    const okShape = ch && typeof ch === 'object' && ch.seen && typeof ch.seen === 'object' && Number.isSafeInteger(ch.seen.generation) && typeof ch.seen.stateHash === 'string'
      && ('allowRollback' in ch ? ch.allowRollback === true && typeof ch.reason === 'string' && ch.reason.length > 0 : 'take' in ch ? ch.take === 'device' || ch.take === 'backup' : 'allowDelete' in ch && ch.allowDelete === true);
    if (!okShape) throw new Error(`call-guard portable: the choice for ${key.slice(0, 12)}… is not { allowRollback: true, reason, seen } | { take, seen } | { allowDelete: true, seen }; nothing was changed`);
    if (!answers(ch, x.row)) throw new StaleImportChoiceError(key, `the verdict is ${x.row.verdict} now`);
    if (!x.d || x.d.generation !== ch.seen.generation || x.d.stateHash !== ch.seen.stateHash) throw new StaleImportChoiceError(key, 'the device value changed');
  }

  const carried: Plan[] = [];
  const write = async (x: Plan, expect: Expect | null, mode: 'copy' | 'rollback') => {
    try { await ctx.vault.importRecord(x.slot, x.state, x.b, expect, mode); x.row.changed = true; x.row.outcome ??= 'written'; return true; }
    catch (err) {
      x.row.outcome = nameOf(err) === 'PortRaceError' ? 'race' : 'error';
      x.row.detail += x.row.outcome === 'race' ? '; the device changed meanwhile: nothing written, inspect again' : `; the write failed (${nameOf(err)}): nothing written for this key`;
      return false;
    }
  };
  // 3.7: journal first (V-I13), then the state, outside any vault lock; reconcile() once at the end. open() gets the
  // carried prevHash (I42 ③: a 'submitted' entry states the state it was built on) and the carried era, which row 3
  // already found equal to this guard's (I37); with the same id and the same call it writes nothing (I42 ①).
  const carry = async (x: Plan, expect: Expect | null, writeState: boolean) => {
    const e = x.entry!;
    let rec: { opened: boolean };
    try { rec = await ctx.guard.open({ contractAddress: e.contractAddress.toLowerCase(), privateStateId: e.privateStateId, circuitId: e.circuitId, txIds: e.txIds!, ttl: e.ttl!, nextPrivateState: e.nextPrivateState, prevHash: e.prevHash!, id: e.id, phase: 'submitted', era: eraOf(e) }); }
    catch (err) { x.row.outcome = 'error'; x.row.carriedEntry = 'not-written'; x.row.detail += `; the carried call could not be journaled here (${nameOf(err)}): nothing written`; return; }
    x.row.carriedEntry = rec.opened ? 'written' : 'resumed';
    if (rec.opened) x.row.changed = true;
    carried.push(x);
    if (writeState) await write(x, expect, 'copy');
  };
  for (const x of plans) {
    const ch = choices?.[x.row.key!];
    switch (x.row.verdict) {
      case 'fresh': await write(x, null, 'copy'); break;
      case 'newer':
        if (x.row.needs === 'allowDelete' && !ch) { x.row.outcome = 'refused'; break; }
        await write(x, expectOf(x.d), 'copy'); break;
      case 'carried':
        if (x.row.needs === 'allowDelete' && !ch) { x.row.outcome = 'refused'; x.row.carriedEntry = 'not-written'; break; }
        await carry(x, expectOf(x.d), x.row.base !== 'same'); break;
      case 'older':
        if (!ch) { x.row.outcome = 'refused'; break; }
        await write(x, ch.seen, 'rollback');
        if (x.row.changed) x.row.detail += '; rolled back on an operator\'s choice: the chain may be ahead of this state';
        break;
      case 'diverged': case 'unknown':
        if (!ch) { x.row.outcome = 'refused'; break; }
        if ('take' in ch && ch.take === 'device') { x.row.outcome = 'kept-device'; break; }
        if (x.entry) await carry(x, ch.seen, true); else await write(x, ch.seen, 'copy');
        break;
      default: break; // busy, same: nothing
    }
  }
  if (carried.length) {
    const rs = await ctx.guard.reconcile();
    for (const x of carried) {
      const r = rs.find((y) => y.key === x.row.key);
      if (r) x.row.outcome = r.outcome; else x.row.outcome ??= 'not-settled';
    }
  }
  report.rows.forEach(emit);
  return report;
}

