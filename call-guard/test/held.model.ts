// I885, I886, docs/fixes/i3b.md: what exportBackup() says a file covers (held), and what an import makes of a request whose result is saved while its entry is still in the journal, against the truth. Every one of: what was
// done before (up to two of: a request, one that leaves the value as it was, one that turns a switch, a write of the app), the last request (of each kind, also one that removes the state), its entry (over, open, open with the
// result saved, the same of one the wallet refused, saved with a write of the app on top, saved and given up for a backup that carries it), and who is given the file: its own device, at once or later, or another one that has less, as much, more, or went its own way.
//   too high   "another device goes on" and "restored" with nothing new               too low, or a request left out   something new is passed over in silence (this one weighs more)
//      node test/held.model.ts
import assert from 'node:assert/strict';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { exportBackup, inspectBackup } from '../portable/index.ts';
import { newBackupKey, keyring } from '../portable/official.ts';
import { H, savedBy, stepHere, stepOf } from '../portable/format.ts';
import type { PortMeta, VaultPort } from '../portable/vault-port.ts';
import { stateHash, type JournalEntry } from '../src/browser.ts';
import { A1, BPW, FakeNet, NETWORK_ID, makeDevice, pendingCall } from './portable.fixture.ts';

type Kind = 'step' | 'same' | 'turn' | 'gone' | 'note';
/** has: the requests whose result is in the value, or was. */
interface Copy { m: PortMeta; v: Record<string, unknown> | null; has: Set<string> }
interface Side { c: Copy | null; open: JournalEntry[] }
const net = new FakeNet(), dev = await makeDevice('A', net), scope = dev.accountId; await dev.vault.forContract(A1).set('s1', { votes: 0n });
const { key } = await pendingCall(dev, A1, 's1', { votes: 1n }), FORM = (await dev.journal.get(key))!, sealKey = await newBackupKey(BPW), keys = keyring([{ ...sealKey, password: BPW }]);
let ids = 0, lines = 0; const uuid = () => `00000000-0000-4000-8000-${String(++ids).padStart(12, '0')}`;
const hashOf = (v: Copy['v']) => H(v), first = (): Copy => { const v = { votes: 0n, on: false, note: 0n }; return { m: { root: 'a.r', lineage: 'a.r', generation: 1, ancestry: [], stateHash: hashOf(v) }, v, has: new Set() }; };
const leads = (v: Copy['v'], k: Kind, id: string): Copy['v'] => { const x = v ?? { votes: 0n, on: false, note: 0n }; return k === 'gone' ? null : k === 'same' ? v : k === 'turn' ? { ...x, on: !x.on } : k === 'note' ? { ...x, note: BigInt(Number(id.slice(-6))) } : { ...x, votes: (x.votes as bigint) + 1n }; };
/** One generation on, as vault/vault.ts counts. */
const saves = (who: string, c: Copy, k: Kind, id: string): Copy => {
  const v = leads(c.v, k, id), h = hashOf(v), by = stepOf(h, k === 'note' ? `app ${id}` : id), past = [`${c.m.generation} ${stepHere(c.m) ?? stepOf(c.m.stateHash, '')}`, ...(c.m.past ?? [])].slice(0, 16), own = c.m.lineage.startsWith(`${who}.`);
  return { v, has: k === 'note' ? c.has : new Set([...c.has, id]), m: { root: c.m.root, generation: c.m.generation + 1, stateHash: h, by, past, lineage: own ? c.m.lineage : `${who}.${++lines}`, ancestry: own ? c.m.ancestry : [{ lineage: c.m.lineage, generation: c.m.generation, to: by }, ...c.m.ancestry], ...(h === 'absent' ? { tombstone: true as const } : {}) } };
};
const entry = (c: Copy, k: Kind, id: string, refused = false): JournalEntry => { const next = leads(c.v, k, id); return { ...FORM, id, txIds: [`ab${id.slice(-6)}`], prevHash: stateHash(c.v), nextHash: stateHash(next), nextPrivateState: next, ...(refused ? { refused: new Date(net.time).toISOString() } : {}) }; };
const portOf = (vaultId: string, c: Copy | null): VaultPort => ({ vaultId, scope, network: async () => ({ state: 'same' as const }), list: async () => ({ entries: c ? [{ key, contractAddress: A1, privateStateId: 's1' }] : [], unreadable: [] }), meta: async () => (c ? { ...c.m, key } : null), read: async () => c?.v ?? null, importRecord: async () => { throw new Error('nothing is written here'); }, signingKeySlots: async () => [] });

let n = 0, files = 0; const met = new Map<string, number>();
const BEFORE: Kind[][] = [[], ...(['step', 'same', 'turn', 'note'] as Kind[]).flatMap((a) => [[a], ...(['step', 'same', 'turn', 'note'] as Kind[]).map((b) => [a, b])])];
for (const before of BEFORE) for (const kind of ['step', 'same', 'turn', 'gone'] as Kind[]) for (const how of ['over', 'open', 'saved', 'refused, open', 'refused, saved', 'saved, and a write on top', 'saved, given up, open'] as const) {
  const p = before.reduce((c, k) => saves('a', c, k, uuid()), first()), id = uuid(), e = entry(p, kind, id, how.startsWith('refused')), q = saves('a', p, kind, id), top = how.endsWith('on top') ? saves('a', q, 'note', uuid()) : undefined;
  // (as importRecord 'rollback' of vault/vault.ts: the person took the side of a backup from before it, which carries it: it is to be saved once more, and its first step is still among those the value came through)
  const back: Copy = { ...p, m: { ...p.m, generation: q.m.generation + 1, lineage: `a.${++lines}`, by: stepOf(p.m.stateHash, `back ${uuid()}`), past: [`${p.m.generation} ${stepHere(p.m) ?? stepOf(p.m.stateHash, '')}`, `${q.m.generation} ${stepHere(q.m)}`, ...(q.m.past ?? [])], ancestry: [{ lineage: q.m.lineage, generation: q.m.generation }, { lineage: p.m.lineage, generation: p.m.generation }, ...p.m.ancestry] } };
  const now: Side = { c: how.includes('given up') ? back : how.endsWith('open') ? p : top ?? q, open: how === 'over' ? [] : [e] }, where = `${[...before, kind].join(', ')} (${how})`;
  const journal = new MemoryJournalStore(); for (const x of now.open) await journal.put(x);
  const r = await exportBackup({ password: BPW, sealKey, vault: portOf('a', now.c), journal, networkId: NETWORK_ID, anchor: net, partial: true }), held = r.held.find((x) => x.key === key)!; files++;
  assert.deepEqual(r.skipped, [], where);
  // ---- what it covers. A request that is refused is in held by its transactions (I321), and leads to no value here
  const truth = now.c!.m.generation + (how === 'open' || how.includes('given up') ? 1 : 0); assert.ok(held.generation! >= truth, `${where}: it covers ${held.generation}, and what is in it leads to ${truth}: written anew for nothing`);
  assert.ok(held.generation! <= truth + (top ? 1 : 0), `${where}: it covers ${held.generation}, and what is in it leads to ${truth}: the next request that comes to this value would be called saved`); // (top: named in the record, "남은 것")
  for (const k of ['step', 'same', 'turn'] as Kind[]) if (!top) { const later = saves('a', how === 'open' ? q : how.includes('given up') ? saves('a', back, kind, id) : now.c!, k, uuid()); assert.ok(later.m.generation > held.generation!, `${where}: a request after it (${k}) is covered by it`); }
  // ---- who is given it
  const other = (c: Copy, k: Kind, i = uuid()) => saves('b', c, k, i), more = saves('a', q, 'step', uuid()), E3 = entry(q, 'step', uuid());
  const READERS: Record<string, Side> = {
    'its own device, as it was': now, 'its own device, a moment later': { c: top ?? q, open: [] }, 'its own device, one request later': { c: top ? saves('a', top, 'step', uuid()) : more, open: [] }, 'its own device, the next one open': { c: q, open: [E3] }, 'its own device, before it was saved': { c: p, open: [e] },
    'its own device, only its mark left': { c: q, open: [{ ...e, landed: new Date(net.time).toISOString() }] }, 'its own device, the mark of the next one left': { c: more, open: [{ ...E3, id: stepHere(more.m)!.split(' ')[1], landed: new Date(net.time).toISOString() }] },
    'a new device': { c: null, open: [] }, 'a device from before it': { c: p, open: [] }, 'one that settled it too': { c: other(p, kind, id), open: [] }, 'one that has it from a later file': { c: q, open: [] }, 'one that settled it too, its entry there': { c: other(p, kind, id), open: [e] },
    'one that settled it and went on': { c: other(other(p, kind, id), 'step'), open: [] }, 'one that made the same request itself': { c: other(p, kind), open: [] }, 'one that went its own way': { c: other(p, 'step'), open: [] }, 'one that wrote something itself': { c: other(p, 'note'), open: [] },
  };
  for (const [name, x] of Object.entries(READERS)) {
    n++; const at = `${where}, given to ${name}`, rep = await inspectBackup(r.file, { password: BPW, keys, vault: portOf(name.startsWith('its own') ? 'a' : 'b', x.c), guard: { pending: async () => ({ entries: x.open, unreadable: [] }), open: async () => { throw new Error('no'); }, reconcile: async () => [] }, networkId: NETWORK_ID, anchor: net }), row = rep.rows.find((y) => y.key === key)!;
    met.set(row.verdict, (met.get(row.verdict) ?? 0) + 1);
    const knows = !!x.c?.has.has(id), brings = now.open.length > 0, still = x.open.some((y) => y.id === id), named = row.carriedHash !== undefined;
    // the heavier side: a request that this device knows nothing of is never left out, and what it has not is never called the same
    if (brings && !knows && !still) assert.ok(named && row.verdict !== 'same', `${at}: the request is left out (${row.verdict})`);
    if ([...now.c!.has].some((y) => !x.c?.has.has(y)) && x.c && !(row.verdict === 'busy')) assert.ok(row.verdict !== 'same' || H(x.c.v) === H(now.c!.v), `${at}: called the same, and it has more`);
    // nothing in it is new: it does not come in
    const same = !!x.c && hashOf(x.c.v) === hashOf(now.c!.v) && savedBy(x.c.m, id);
    if (same && !x.open.some((y) => y.landed === undefined || y.refused)) assert.ok((row.verdict === 'same' && !named) || (how.endsWith('open') && row.verdict === 'older') /* (made before the request that left the value as it was) */, `${at}: nothing in it is new here, and it says ${row.verdict}${named ? ', with the request' : ''}`);
    if (knows && !x.open.length && !(how === 'over' || same)) assert.ok(row.verdict !== 'fresh', at);
  }
}
for (const v of ['same', 'older', 'newer', 'fresh', 'carried', 'busy', 'diverged']) assert.ok(met.get(v), `never seen: ${v}`);
console.log(`ok I885, I886: ${files} files and ${n} readers of them: ${[...met].map(([k, v]) => `${k} ${v}`).join(', ')}`);
process.exit(0);
