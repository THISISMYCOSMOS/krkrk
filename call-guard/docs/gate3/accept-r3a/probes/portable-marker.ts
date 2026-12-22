// ACCEPT-R3A: what a landed marker (JournalEntry.landed, ACCEPTANCE-RC3 #1) does to a backup, over the real vault. To run: copy
// next to test/portable.realvault.ts. Without portable-marker.patch the key is skipped as 'busy' until acknowledge() or the next press.
// portable over the REAL vault (vault/index.ts, MASTER-PLAN C5) through fromVault(), not the test fake: the CONTRACTS 1.3
// surface portable uses (meta, list, forContract().get, importRecord, network) and the vault's own archive() file read by
// portable (CONTRACTS 2, one format). Runs only where vault/ exists (it lands from branch wt-vault); elsewhere it prints
// "skipped" and passes. Signing keys (1.4.2 'include'): the vault's signingKeyMeta / listSigningKeys /
// importSigningKeyRecord carry them with points, judged with the same table (3.3.3).
//   node test/portable.realvault.ts
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MemoryLevel } from 'memory-level';
import { FakeNet, test, finish, A1, A2, PW, BPW, NETWORK_ID, H } from './portable.fixture.ts';
import { createCallGuard, MemoryJournalStore, keyOf, sideKey } from './portable.src.ts';
import { fromVault, exportBackup, inspectBackup, importBackup, type ImportContext, type ImportChoice, type ImportReport } from '../portable/index.ts';
import { openFile, verifyContents } from '../portable/inner.ts';

const VAULT = new URL('../vault/index.ts', import.meta.url);
if (!existsSync(fileURLToPath(VAULT))) {
  console.log('portable over the real vault: skipped (vault/ is not on this branch yet)');
  process.exit(0);
}
const mod: any = await import(VAULT.href);

const ACCT = 'acct-1';
const v = (n: number, tag = 'v') => ({ votes: BigInt(n), tag, bytes: new Uint8Array([n & 255, 2]) });
let seq = 0;

async function device(net: FakeNet, label: string, o: { signing?: boolean } = {}) {
  const db = new MemoryLevel<string, string>();
  const chain = {
    observe: (t: string[]) => net.observe(t), genesis: () => net.genesis(),
    anchor: async () => { const r = await net.read(); return { height: r.height, blockHash: r.blockHash, chainTime: r.chainTime }; },
  };
  const keys = o.signing ? { signingKeys: 'include' } : { signingKeyDelegate: null };
  const vault = await mod.createVault({ name: `pv-${label}-${seq++}`, accountId: ACCT, password: () => PW, networkId: NETWORK_ID, chain, locks: mod.memoryLocks(), levelFactory: () => db, ...keys });
  const journal = new MemoryJournalStore();
  const guard = createCallGuard({ privateStateProvider: vault }, { journal, chain: net, scope: ACCT, ttlMarginMs: 60_000 });
  return { label, net, vault, port: fromVault(vault), journal, guard };
}
type Dev = Awaited<ReturnType<typeof device>>;
const ctx = (d: Dev, extra: Partial<ImportContext> = {}): ImportContext => ({ password: BPW, vault: d.port, guard: d.guard, networkId: NETWORK_ID, anchor: d.net, ...extra });
const backup = (d: Dev, extra: Record<string, unknown> = {}) => exportBackup({ password: BPW, vault: d.port, journal: d.journal, networkId: NETWORK_ID, anchor: d.net, ...extra });
const k = (id: string) => keyOf(A1, id, ACCT);
const rowOf = (rep: ImportReport, key?: string) => { const r = key === undefined ? rep.rows[0] : rep.rows.find((x) => x.key === key); assert.ok(r, `no row ${key?.slice(0, 10)}`); return r!; };
async function imp(d: Dev, file: string, key: string, verdict: string, choices?: Record<string, ImportChoice>) {
  const rep = await importBackup(file, ctx(d), choices);
  const r = rowOf(rep, key);
  assert.equal(r.verdict, verdict, r.detail);
  return r;
}


test('probe: a landed marker and a backup', async () => {
  const net = new FakeNet(); const a = await device(net, 'a'), b = await device(net, 'b');
  await a.vault.forContract(A1).set('s1', v(2));
  await b.vault.forContract(A1).set('s1', v(1));
  const now = Date.now(), base = { key: k('s1'), id: 'aaaaaaaa-0000-4000-8000-000000000001', scope: ACCT, contractAddress: A1, privateStateId: 's1', circuitId: 'vote', phase: 'submitting', prevHash: H(v(1)), nextHash: H(v(2)), next: '', nextState: v(2), txIds: ['00' + 'ab'.repeat(32)], ttl: new Date(now + 600000).toISOString(), createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString(), network: (await net.genesis()), refused: new Date(now).toISOString(), landed: new Date(now).toISOString() } as any;
  await a.journal.put(base);
  const r1 = await a.guard.reconcile(); console.log('reconcile with a marker ->', r1.map((r: any) => [r.outcome, r.reason, r.journal]));
  let e = await backup(a); console.log('export with the marker: skipped', JSON.stringify(e.skipped), 'carried', e.carried);
  const c = await device(net, 'c'); await c.vault.forContract(A1).set('s1', v(5)); const f = (await backup(c)).file;
  const rep = await importBackup(f, ctx(a)); console.log('import onto a device with the marker:', rep.rows.map((r: any) => [r.verdict, r.outcome, r.detail]));
  await (a.guard as any).acknowledge(k('s1'), { id: base.id });
  e = await backup(a); console.log('export after acknowledge(): skipped', JSON.stringify(e.skipped));
});
finish('probe');
