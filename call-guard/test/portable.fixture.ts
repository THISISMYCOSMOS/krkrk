// Fixture for test/portable.*.ts (not a test itself): a FAKE vault with the CONTRACTS 1.3 surface over the REAL
// official Level store (levelPrivateStateProvider 6.0.0 on memory-level), a fake chain (guard ChainReader + portable
// AnchorReader), devices (vault + journal + real guard) that can be "restarted" over the same storage, and snapshots
// for "exactly this key changed / nothing changed" (V-I12).
//
// The fake keeps its meta in Level at the fixed address META (1.1.2) and follows 1.2.2-1.2.5 (adopt, next marker,
// settle, fork) and 1.3.2 (importRecord: compare, then the same write steps), so a crash at any vault step can be
// simulated: crash(step) throws at 'index' | 'next' | 'level' | 'commit' | 'done' and the test drops the instance.
// It serializes all its operations with one in-process lock (enough for one process; the real vault uses Web Locks).
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { createCallGuard, MemoryJournalStore, keyOf, stateHash, encode, type JournalEntry } from './portable.src.ts';
import { H, fromVault, type VaultPort, type AnchorReader, type PortMeta } from '../portable/index.ts';

export const META = '00'.repeat(32);
export const A1 = 'a1'.repeat(32), A2 = 'b2'.repeat(32);
export const PW = 'Vault-Pass-Word-7q!';          // vault storage password (Level policy)
export const BPW = 'Backup-Pass-Word-4z#';        // backup password (1.5.2)
export const NETWORK_ID = 'undeployed';
export class Crash extends Error { name = 'Crash'; step: string; constructor(step: string) { super(`crash at ${step}`); this.step = step; } }
export class VaultRaceError extends Error { name = 'VaultRaceError'; }
export class VaultForeignNetworkError extends Error { name = 'VaultForeignNetworkError'; }

// ---------------------------------------------------------------- chain
export class FakeNet implements AnchorReader {
  genesisHash = 'ab'.repeat(32);
  height = 100;
  time = Date.parse('2026-12-20T00:00:00.000Z');
  offline = false;
  landed = new Map<string, 'SucceedEntirely' | 'FailFallible' | 'FailEntirely'>();
  reads = 0;
  async read() {
    this.reads++;
    if (this.offline) throw new Error('fake indexer offline');
    return { genesis: this.genesisHash, height: this.height, blockHash: `h${this.height}`, chainTime: new Date(this.time).toISOString() };
  }
  // guard ChainReader
  async observe(txIds: string[]) {
    if (this.offline) throw new Error('fake indexer offline');
    const t = txIds.find((x) => this.landed.has(x));
    return { time: new Date(this.time), found: t ? { txId: t, status: this.landed.get(t)!, blockHeight: this.height } : null, network: this.genesisHash };
  }
  async genesis() { if (this.offline) throw new Error('fake indexer offline'); return this.genesisHash; }
}

// ---------------------------------------------------------------- fake vault (CONTRACTS 1.3 surface)
type Via = 'write' | 'remove' | 'copy' | 'rollback';
export interface KeyMeta extends PortMeta { v: 2; outsideWrites?: number; updatedAt: string; next?: { meta: KeyMeta; via: Via } }
interface Provisional { v: 2; provisional: true; next: { meta: KeyMeta; via: Via } }
type Row = KeyMeta | Provisional;
type S = { kind: 'state'; addr: string; id: string } | { kind: 'signing'; addr: string };
interface IndexRow { key: string; kind: 'state' | 'signing'; contractAddress: string; privateStateId?: string }

export interface FakeVaultOptions {
  db: MemoryLevel<string, string>; name: string; accountId: string; password?: string; net: FakeNet; networkId?: string;
  crash?: (step: string) => void;
}
export type FakeVault = Awaited<ReturnType<typeof createFakeVault>>;

export async function createFakeVault(o: FakeVaultOptions) {
  const lvl = levelPrivateStateProvider<string, unknown>({ levelFactory: () => o.db as never, midnightDbName: o.name, accountId: o.accountId, privateStoragePasswordProvider: () => o.password ?? PW });
  const metaView = lvl.forContract(META);
  const scope = o.accountId, networkId = o.networkId ?? NETWORK_ID;
  let chain = Promise.resolve();
  const lock = <T>(fn: () => Promise<T>): Promise<T> => { const run = chain.then(fn, fn); chain = run.then(() => {}, () => {}); return run; };
  const crash = (step: string) => o.crash?.(step);
  const iso = () => new Date().toISOString();
  const uuid = () => globalThis.crypto.randomUUID().slice(0, 8);

  let header = await metaView.get('cg~vault') as { v: 2; vaultId: string; scope: string; network?: { networkId: string; genesis: string } } | null;
  if (!header) {
    let network: { networkId: string; genesis: string } | undefined;
    try { network = { networkId, genesis: (await o.net.read()).genesis }; } catch { /* unchecked */ }
    await metaView.set('cg~canary', 'x');
    header = { v: 2, vaultId: `v${uuid()}`, scope, ...(network ? { network } : {}) };
    await metaView.set('cg~vault', header);
  }
  const vaultId = header.vaultId;
  const newLineage = () => `${vaultId}.${uuid()}`;
  const keyOfS = (s: S) => (s.kind === 'state' ? keyOf(s.addr, s.id, scope) : `signing-key:${s.addr}`);
  const metaKey = (s: S) => (s.kind === 'state' ? `cg~m~${keyOfS(s)}` : `cg~s~${s.addr}`);
  const readS = (s: S) => (s.kind === 'state' ? lvl.forContract(s.addr).get(s.id) : lvl.getSigningKey(s.addr));
  const writeS = async (s: S, v: unknown) => {
    if (v === null || v === undefined) return s.kind === 'state' ? lvl.forContract(s.addr).remove(s.id) : lvl.removeSigningKey(s.addr);
    return s.kind === 'state' ? lvl.forContract(s.addr).set(s.id, v) : lvl.setSigningKey(s.addr, v as never);
  };
  const getRow = async (s: S) => (await metaView.get(metaKey(s))) as Row | null;
  const putRow = (s: S, r: Row) => metaView.set(metaKey(s), r);
  const index = async () => ((await metaView.get('cg~index')) as IndexRow[] | null) ?? [];
  const indexAdd = async (s: S) => {
    const l = await index(); const key = keyOfS(s);
    if (l.some((r) => r.key === key)) return;
    l.push({ key, kind: s.kind, contractAddress: s.addr, ...(s.kind === 'state' ? { privateStateId: s.id } : {}) });
    await metaView.set('cg~index', l);
  };
  const clean = (m: KeyMeta): KeyMeta => { const { next: _n, ...rest } = m; return rest as KeyMeta; };
  const fresh = (h: string): KeyMeta => { const l = newLineage(); return { v: 2, root: l, lineage: l, generation: 1, ancestry: [], stateHash: h, ...(h === 'absent' ? { tombstone: true as const } : {}), updatedAt: iso() }; };
  const withHash = (m: KeyMeta, h: string): KeyMeta => { const x: KeyMeta = { ...clean(m), stateHash: h, updatedAt: iso() }; if (h === 'absent') x.tombstone = true; else delete x.tombstone; delete (x as { undone?: true }).undone; return x; };
  const foreign = async () => {
    const r = await net();
    return r.state === 'foreign-network';
  };

  /** 1.2.2 + 1.2.5: settle the key (adopt, finish or drop an interrupted write, outside writes). */
  async function settle(s: S): Promise<KeyMeta | null> {
    let row = await getRow(s);
    const h = H(await readS(s));
    if (row && row.next) {
      const prov = 'provisional' in row;
      if (h === row.next.meta.stateHash) { const m = row.next.meta; await putRow(s, m); return m; }
      if (h === (prov ? 'absent' : (row as KeyMeta).stateHash)) {
        if (prov) { await metaView.remove(metaKey(s)); return null; }
        const m = clean(row as KeyMeta); await putRow(s, m); return m;
      }
      if (prov) { const m = fresh(h); await indexAdd(s); await putRow(s, m); return m; }
      row = clean(row as KeyMeta);
      const m = { ...withHash(row, h), generation: row.generation + 1, outsideWrites: (row.outsideWrites ?? 0) + 1 };
      await putRow(s, m); return m;
    }
    if (row) {
      const m = row as KeyMeta;
      if (h !== m.stateHash) { const x = { ...withHash(m, h), generation: m.generation + 1, outsideWrites: (m.outsideWrites ?? 0) + 1 }; await putRow(s, x); return x; }
      return m;
    }
    if (h !== 'absent') { const m = fresh(h); await indexAdd(s); await putRow(s, m); return m; } // adopt (1.2.2)
    return null;
  }
  /** 1.2.4 steps 2-5 for a complete next meta. */
  async function steps(s: S, cur: KeyMeta | null, next: KeyMeta, via: Via, value: unknown) {
    crash('index'); await indexAdd(s);
    crash('next'); await putRow(s, cur ? { ...cur, next: { meta: next, via } } : { v: 2, provisional: true, next: { meta: next, via } });
    crash('level'); await writeS(s, value);
    crash('commit'); await putRow(s, next);
    crash('done');
  }
  async function write(s: S, value: unknown, via: Via) {
    return lock(async () => {
      if (await foreign()) throw new VaultForeignNetworkError('vault: foreign-network, writes refused');
      const cur = await settle(s);
      const h = H(value);
      let next: KeyMeta;
      if (!cur) next = fresh(h);
      else if (!cur.lineage.startsWith(`${vaultId}.`)) next = { ...withHash(cur, h), lineage: newLineage(), generation: cur.generation + 1, ancestry: [{ lineage: cur.lineage, generation: cur.generation }, ...cur.ancestry].slice(0, 16) }; // 1.2.3
      else next = { ...withHash(cur, h), generation: cur.generation + 1 };
      await steps(s, cur, next, via, value);
    });
  }
  async function importRec(s: S, state: unknown, point: Record<string, any>, expect: { generation: number; stateHash: string } | null, mode: 'copy' | 'rollback') {
    return lock(async () => {
      if (await foreign()) throw new VaultForeignNetworkError('vault: foreign-network, writes refused');
      const cur = await settle(s);
      const same = cur === null ? expect === null : expect !== null && cur.generation === expect.generation && cur.stateHash === expect.stateHash;
      if (!same) throw new VaultRaceError('vault: the key changed since the verdict; nothing written');
      if (H(state) !== point.stateHash) throw new Error('vault: importRecord state does not match its point');
      let next: KeyMeta;
      // undone (REPORT §2 사): the put-back tombstone mark, as vault/vault.ts importInto keeps it (copy of a tombstone only)
      if (mode === 'copy') next = { v: 2, root: point.root, lineage: point.lineage, generation: point.generation, ancestry: point.ancestry.map((a: any) => ({ ...a })), stateHash: point.stateHash, ...(point.tombstone ? { tombstone: true as const } : {}), ...(point.tombstone && point.undone ? { undone: true as const } : {}), updatedAt: iso() };
      else {
        assert.ok(cur, 'rollback needs a device meta');
        next = { v: 2, root: cur.root, lineage: newLineage(), generation: cur.generation + 1, ancestry: [{ lineage: cur.lineage, generation: cur.generation }, { lineage: point.lineage, generation: point.generation }, ...point.ancestry].slice(0, 16), stateHash: point.stateHash, ...(point.tombstone ? { tombstone: true as const } : {}), updatedAt: iso() };
      }
      await steps(s, cur, next, mode, state);
    });
  }
  async function net() {
    let current: { networkId: string; genesis: string } | undefined;
    try { current = { networkId, genesis: (await o.net.read()).genesis }; } catch { /* unchecked */ }
    const recorded = header!.network;
    const state = !current ? 'unchecked' as const : recorded && (recorded.genesis !== current.genesis || recorded.networkId !== current.networkId) ? 'foreign-network' as const : 'same' as const;
    return { ...(recorded ? { recorded } : {}), ...(current ? { current } : {}), state };
  }
  const st = (addr: string, id: string): S => ({ kind: 'state', addr: addr.toLowerCase(), id });
  const meta = async (s: S) => { const m = await lock(() => settle(s)); return m ? { ...m, key: keyOfS(s) } : null; };

  return {
    vaultId, scope, level: lvl, db: o.db,
    forContract(addr: string) {
      const a = addr.toLowerCase();
      if (a === META) throw new Error('InvalidArgumentError: META');
      return {
        contractAddress: a,
        get: (id: string) => lock(async () => { const m = await settle(st(a, id)); return m && !m.tombstone ? readS(st(a, id)) : null; }),
        set: (id: string, v: unknown) => write(st(a, id), v, v === null || v === undefined ? 'remove' : 'write'),
        remove: (id: string) => write(st(a, id), null, 'remove'),
      };
    },
    meta: (addr: string, id: string) => meta(st(addr, id)),
    async list() {
      const l = await index(); const entries = [];
      for (const r of l) if (r.kind === 'state' && (await metaView.get(`cg~m~${r.key}`)) !== null) entries.push({ key: r.key, contractAddress: r.contractAddress, privateStateId: r.privateStateId! });
      return { entries, unreadable: [] as string[] };
    },
    importRecord: (target: { contractAddress: string; privateStateId: string }, state: unknown, point: Record<string, any>, expect: any, mode: 'copy' | 'rollback') => importRec(st(target.contractAddress, target.privateStateId), state, point, expect, mode),
    network: net,
    getSigningKey: (addr: string) => lock(async () => { const s: S = { kind: 'signing', addr: addr.toLowerCase() }; const m = await settle(s); return m && !m.tombstone ? readS(s) : null; }),
    setSigningKey: (addr: string, k: unknown) => write({ kind: 'signing', addr: addr.toLowerCase() }, k, 'write'),
    removeSigningKey: (addr: string) => write({ kind: 'signing', addr: addr.toLowerCase() }, null, 'remove'),
    signingKeyMeta: async (addr: string) => { const s: S = { kind: 'signing', addr: addr.toLowerCase() }; return lock(() => settle(s)); },
    listSigningKeys: async () => (await index()).filter((r) => r.kind === 'signing').map((r) => r.contractAddress),
    importSigningKeyRecord: (addr: string, k: unknown, point: Record<string, any>, expect: any, mode: 'copy' | 'rollback') => importRec({ kind: 'signing', addr: addr.toLowerCase() }, k, point, expect, mode),
    /** Raw rows for snapshots (no settle). */
    async raw(slot: { contractAddress: string; privateStateId?: string }) {
      const s: S = slot.privateStateId === undefined ? { kind: 'signing', addr: slot.contractAddress } : st(slot.contractAddress, slot.privateStateId);
      return { meta: await getRow(s), state: await readS(s) };
    },
    rawIndex: index,
    /** Make this vault record another network (as if the chain was restarted under it). */
    async recordNetwork(n: { networkId: string; genesis: string }) { header = { ...header!, network: n }; await metaView.set('cg~vault', header); },
  };
}

// ---------------------------------------------------------------- devices
export interface Device {
  label: string; net: FakeNet; db: MemoryLevel<string, string>; journal: MemoryJournalStore;
  vault: FakeVault; port: VaultPort; guard: ReturnType<typeof createCallGuard>; accountId: string; era?: string;
  restart(crash?: (step: string) => void, wrapJournal?: (j: MemoryJournalStore) => any): Promise<Device>;
}
let seq = 0;
export async function makeDevice(label: string, net: FakeNet, o: { accountId?: string; db?: MemoryLevel<string, string>; journal?: MemoryJournalStore; crash?: (step: string) => void; era?: string; name?: string; wrapJournal?: (j: MemoryJournalStore) => any } = {}): Promise<Device> {
  const db = o.db ?? new MemoryLevel<string, string>();
  const journal = o.journal ?? new MemoryJournalStore();
  const accountId = o.accountId ?? 'acct-1';
  const name = o.name ?? `vault-${label}-${seq++}`;
  const vault = await createFakeVault({ db, name, accountId, net, crash: o.crash });
  const sdk = o.era ? { era: o.era, createUnprovenCallTx: async () => { throw new Error('no'); }, submitTxAsync: async () => { throw new Error('no'); }, inspect: () => ({ txIds: [], zswap: [], dust: [] }) } : undefined;
  const guard = createCallGuard({ privateStateProvider: vault }, { holdUntold: false, oneProcess: true, journal: o.wrapJournal ? o.wrapJournal(journal) : journal, chain: net, scope: accountId, ttlMarginMs: 60_000, ...(sdk ? { sdk } : {}) });
  const dev: Device = {
    label, net, db, journal, vault, port: fromVault(vault as never), guard, accountId, era: o.era,
    restart: (crash, wrapJournal?: (j: MemoryJournalStore) => any) => makeDevice(label, net, { accountId, db, journal, crash, era: o.era, name, wrapJournal }),
  };
  return dev;
}
/** Copy a device's storage (profile copy / sync: the same vaultId in two places, 3.6). */
export async function cloneDb(db: MemoryLevel<string, string>): Promise<MemoryLevel<string, string>> {
  const out = new MemoryLevel<string, string>();
  if (db.status !== 'open') await db.open();
  await out.open();
  for await (const [k, v] of db.iterator()) await out.put(k, v);
  await out.close(); await db.close();
  return out;
}

/** A call pending on a device: guard.open() as a beforeSubmit hook would (phase submitting), the tx not landed yet. */
export async function pendingCall(dev: Device, addr: string, id: string, next: unknown, tx = `ab${(seq++).toString(16).padStart(4, '0')}`) {
  const r = await dev.guard.open({ contractAddress: addr, privateStateId: id, circuitId: 'vote', txIds: [tx], ttl: new Date(dev.net.time + 10 * 60_000), nextPrivateState: next });
  return { tx, key: r.key, id: r.entry.id };
}

// ---------------------------------------------------------------- snapshots (V-I12)
export type Snap = Map<string, string>;
/** Logical snapshot of the given slots (raw meta row + state, no settle), the index, and every journal entry. */
export async function snapshot(dev: Device, slots: Array<{ contractAddress: string; privateStateId?: string }>): Promise<Snap> {
  const out: Snap = new Map();
  for (const s of slots) {
    const key = s.privateStateId === undefined ? `signing-key:${s.contractAddress}` : keyOf(s.contractAddress, s.privateStateId, dev.accountId);
    const r = await dev.vault.raw(s);
    out.set(`slot:${key}`, encode({ meta: r.meta ? { ...r.meta, updatedAt: undefined, next: (r.meta as any).next ? { ...(r.meta as any).next, meta: { ...(r.meta as any).next.meta, updatedAt: undefined } } : undefined } : null, state: r.state }));
  }
  out.set('index', encode((await dev.vault.rawIndex()).map((r) => r.key).sort()));
  for (const [k, v] of dev.journal.m) out.set(`journal:${k}`, v);
  return out;
}
/** Which snapshot keys differ (added, removed or changed). */
export function diff(a: Snap, b: Snap): string[] {
  const keys = new Set([...a.keys(), ...b.keys()]);
  return [...keys].filter((k) => a.get(k) !== b.get(k)).sort();
}
export const sk = (dev: Device, addr: string, id: string) => keyOf(addr, id, dev.accountId);
export { stateHash, H };
export type { JournalEntry };

// ---------------------------------------------------------------- tiny runner (sequential)
const queued: Array<{ name: string; fn: () => Promise<void> }> = [];
export function test(name: string, fn: () => Promise<void>) { queued.push({ name, fn }); }
export async function finish(title: string) {
  const only = process.env.ONLY;
  const results: Array<{ name: string; ok: boolean }> = [];
  for (const { name, fn } of queued) {
    if (only && !name.includes(only)) continue;
    const t = performance.now();
    try { await fn(); results.push({ name, ok: true }); console.log(`ok   ${name} (${Math.round(performance.now() - t)} ms)`); }
    catch (err) { results.push({ name, ok: false }); console.log(`FAIL ${name}\n     ${String((err as Error)?.stack ?? err).split('\n').slice(0, 8).join('\n     ')}`); }
  }
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${title}: ${results.length - bad.length}/${results.length} passed${bad.length ? `, FAILED: ${bad.map((b) => b.name).join('; ')}` : ''}`);
  if (bad.length) process.exitCode = 1;
}

// ---------------------------------------------------------------- portable helpers
import { exportBackup, importBackup, inspectBackup, type ImportContext, type ImportChoice, type ImportReport } from '../portable/index.ts';
import { decode as decodeJ, encode as encodeJ, seal as sealJ, unseal as unsealJ, deriveKey as deriveJ, newSalt as saltJ } from './portable.src.ts';

export const ctxOf = (dev: Device, extra: Partial<ImportContext> = {}): ImportContext => ({ password: BPW, vault: dev.port, guard: dev.guard, networkId: NETWORK_ID, anchor: dev.net, ...extra });
export async function backupOf(dev: Device, extra: Partial<Parameters<typeof exportBackup>[0]> = {}) {
  return exportBackup({ password: BPW, vault: dev.port, journal: dev.journal, networkId: NETWORK_ID, anchor: dev.net, partial: true, ...extra });
}
export const inspect = (dev: Device, file: string, extra: Partial<ImportContext> = {}) => inspectBackup(file, ctxOf(dev, extra));
export const doImport = (dev: Device, file: string, choices?: Record<string, ImportChoice>, extra: Partial<ImportContext> = {}) => importBackup(file, ctxOf(dev, extra), choices);
export const rowOf = (rep: ImportReport, key?: string) => { const r = key === undefined ? rep.rows[0] : rep.rows.find((x) => x.key === key); assert.ok(r, `no row for ${key?.slice(0, 12)}`); return r!; };

/** Open a backup with the password (as anyone who knows it can) and give back the inner payload. */
export async function openPayload(file: string, password = BPW): Promise<any> {
  const o = JSON.parse(file);
  return decodeJ(await unsealJ(await deriveJ(password, o.salt), o.box));
}
/** Re-seal a changed payload with the password: a forged backup by someone who knows the password. */
export async function forge(file: string, mutate: (p: any) => void | Promise<void>, password = BPW, text: (t: string) => string = (t) => t): Promise<string> {
  const p = await openPayload(file, password);
  await mutate(p);
  const salt = saltJ();
  return JSON.stringify({ format: 'call-guard-backup', v: 2, salt, box: await sealJ(await deriveJ(password, salt), text(encodeJ(p))) });
}
/** An official export (Level 6.0.0) of the given states, made outside portable. */
export async function officialExport(addr: string, states: Record<string, unknown>, password = BPW) {
  const db = new MemoryLevel<string, string>();
  const p = levelPrivateStateProvider<string, unknown>({ levelFactory: () => db as never, midnightDbName: `forge-${seq++}`, accountId: 'forge', privateStoragePasswordProvider: () => password });
  for (const [id, v] of Object.entries(states)) await p.forContract(addr).set(id, v);
  const ex = await p.forContract(addr).exportPrivateStates({ password });
  await p.invalidateEncryptionCache();
  return ex;
}
