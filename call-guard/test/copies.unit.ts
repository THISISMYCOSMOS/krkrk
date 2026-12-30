// I80-I82 on the vault with a second place for its values (vault CopyStore, start/copies.ts), without a browser: a "disk" is
// two maps, the Level store and the copies, and a power cut puts an older picture of the Level store beside the newest copies
// (the copies are written strictly, Level is not). Random histories check what a person may rely on:
//   - a value whose write was accepted is there after any cut; a refused write never appears
//   - a value written on purpose without copies (a vault opened without them, an import) is never replaced by a copy, also A -> B -> A
//   node test/copies.unit.ts [part of a name]        FC_RUNS=2000 FC_SEED=1 node test/copies.unit.ts
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { MemoryLevel } from 'memory-level';
import { createVault, memoryLocks, VaultNetworkError, VaultUnreadOverwriteError, type CopyStore, type Vault } from '../vault/index.ts';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { memoryCopies } from '../start/copies.ts';
import { putBack } from '../start/removed.ts';
import { createClosing } from '../start/closing.ts';
import { check as all, summary } from './vault.helpers.ts';

const only = process.argv[2], check: typeof all = async (name, f) => { if (!only || name.includes(only)) await all(name, f); };
const A = 'ab'.repeat(32), ID = 'me', PW = 'Copies-Unit-Pw-2026!x', G1 = '11'.repeat(32), G2 = '22'.repeat(32);
const K1 = { tag: 'schnorr', value: '55'.repeat(32) };
type Rows = [string, string][];
class Disk {
  level: Rows = []; copies = new Map<string, string>(); genesis: string | null = G1; n = 0;
  /** A page: a vault over what the disk holds now. */
  async open(o: { copies?: boolean; store?: CopyStore; networkId?: string } = {}): Promise<{ v: Vault; db: MemoryLevel<string, string>; warned: string[]; save: () => Promise<Rows> }> {
    const db = new MemoryLevel<string, string>(); for (const [k, v] of this.level) await db.put(k, v);
    const warned: string[] = [];
    const v = await createVault({ name: `d${this.n}`, accountId: 'acct', password: () => PW, networkId: o.networkId ?? 'undeployed', signingKeys: 'include', locks: memoryLocks(), levelFactory: () => db as any,
      chain: { genesis: async () => { if (this.genesis === null) throw new Error('offline'); return this.genesis; }, observe: async () => { throw new Error('not used'); } } as any,
      ...(o.copies === false ? {} : { copies: o.store ?? memoryCopies(this.copies) }), onEvent: (e) => warned.push(e.code) });
    const save = async () => { await db.open(); return (this.level = await db.iterator().all() as Rows); };
    return { v, db, warned, save };
  }
}
const at = (n: number) => ({ n, sk: new Uint8Array([n]) });

await check('I81: the last writes of the store are gone after a power cut: the newest accepted value is put back, once, and the history goes on from it', async () => {
  const d = new Disk(); const p = await d.open(); await p.v.create(A, ID, at(1)); await p.v.setSigningKey(A as any, K1 as any); const old = await p.save();
  await p.v.forContract(A).set(ID, at(2)); await p.v.forContract(A).set(ID, at(3)); d.level = old;
  const q = await d.open(); assert.deepEqual(await q.v.open(A, ID), at(3)); assert.deepEqual(q.warned, ['rolled-back']); assert.equal((await q.v.meta(A, ID))!.generation, 3); assert.deepEqual(await q.v.getSigningKey(A as any), K1);
  await q.v.forContract(A).set(ID, at(4)); await q.save(); const r = await d.open(); assert.deepEqual(await r.v.open(A, ID), at(4)); assert.deepEqual(r.warned, []);
});
await check('I81: the whole store is gone and the copies are not: states and signing keys are back, removed ones are not', async () => {
  const d = new Disk(); const p = await d.open(); await p.v.create(A, ID, at(1)); await p.v.setSigningKey(A as any, K1 as any); await p.v.create(A, 'gone', at(9)); await p.v.forContract(A).remove('gone'); d.level = [];
  const q = await d.open(); assert.deepEqual(await q.v.open(A, ID), at(1)); assert.deepEqual(await q.v.getSigningKey(A as any), K1); assert.equal(await q.v.forContract(A).get('gone'), null);
  await assert.rejects(q.v.create(A, ID, at(5)), /already stored/, 'a first state does not go over the one that came back');
});
await check('I81: never across networks; offline, a lost store is looked at again once the chain answers', async () => {
  const d = new Disk(); const p = await d.open(); await p.v.create(A, ID, at(1)); d.level = []; d.genesis = null;
  const q = await d.open(); assert.equal(await q.v.forContract(A).get(ID), null); d.genesis = G1; assert.deepEqual(await q.v.open(A, ID), at(1));
  d.level = []; d.genesis = G2; const r = await d.open(); assert.equal(await r.v.forContract(A).get(ID), null, 'another chain');
});
await check('I207: a record of the layer above comes back as well; the row of a version without copies is the newer one; a refused write leaves no copy', async () => {
  const d = new Disk(), p = await d.open(), R = <T>(v: Vault, x?: T) => v.record<any>('backup', x === undefined ? undefined : () => x); await R(p.v, { n: 1, not: undefined }); const old = await p.save(); await R(p.v, { n: 2 }); await R(p.v, { n: 3 }); d.level = old;
  const q = await d.open(); assert.deepEqual(await R(q.v), { n: 3 }); assert.deepEqual(q.warned, ['rolled-back']); assert.deepEqual(await q.v.record<any>('backup', (k) => ({ n: k.n + 1 })), { n: 4 }); const four = await q.save();
  const o = await d.open({ copies: false }); await R(o.v, { n: 5 }); await o.save(); const r = await d.open(); assert.deepEqual(await R(r.v), { n: 5 }); assert.deepEqual(r.warned, []); d.level = four; assert.deepEqual(await R((await d.open()).v), { n: 5 }, 'written without a copy, and copied when it was read');
  d.level = []; assert.deepEqual(await (await d.open()).v.record<any>('backup', (k) => k ?? { n: 'first' }), { n: 5 }, 'the whole store is gone'); d.level = []; d.genesis = G2; const other = await d.open(); assert.equal(await R(other.v), null, 'another chain'); await R(other.v, { n: 'there' }); await other.save(); assert.deepEqual(await R((await d.open()).v), { n: 'there' });
  // Level takes nothing any more: the caller hears it, and no later page brings the value in
  const s = await d.open(), db = s.db as any, put = db.put; await R(s.v); db.put = async () => { throw new Error('full'); }; await assert.rejects(R(s.v, { n: 'refused' })); db.put = put; await s.save(); assert.deepEqual(await R((await d.open()).v), { n: 'there' });
  const m = await d.open(); await R(m.v, { m: undefined, n: 1 }); await m.save(); assert.deepEqual(await R((await d.open()).v), { m: undefined, n: 1 }, 'what a copy cannot hold is not taken from one');
});
await check('I207: a state, a signing key and a record that are new since what the disk has are found by whoever asks for all of them', async () => {
  const d = new Disk(), p = await d.open(), B = 'cd'.repeat(32); await p.v.create(A, ID, at(1)); const old = await p.save(); await p.v.create(B, 'new', at(2)); await p.v.setSigningKey(B as any, K1 as any); d.level = old;
  const names = async (v: Vault) => [(await v.list()).entries.map((e) => e.privateStateId).sort(), await v.listSigningKeys()]; const q = await d.open(); assert.deepEqual(await names(q.v), [[ID, 'new'], [B]]); assert.deepEqual(await q.v.open(B, 'new'), at(2));
  d.level = []; d.genesis = G2; assert.deepEqual(await names((await d.open()).v), [[], []], 'another chain: a name without its value is none');
  d.genesis = G1; d.level = old; d.copies.clear(); assert.deepEqual(await names((await d.open()).v), [[ID], []]); d.level = []; assert.deepEqual(await names((await d.open()).v), [[ID], []], 'a store from before this rule: its names are copied when it is opened');
});
await check('I80: a write the store refused leaves no copy; a copy that cannot be written does not stop the write; an unreadable one is ignored', async () => {
  const d = new Disk(); const p = await d.open(); await p.v.create(A, ID, at(1));
  await assert.rejects(p.v.update(A, ID, () => { throw new Error('app'); })); await assert.rejects(p.v.forContract(A).set(ID, { f: () => 1, toJSON() { throw new Error('cannot be carried'); } }));
  await p.save(); const q = await d.open(); assert.deepEqual(await q.v.open(A, ID), at(1)); assert.deepEqual(q.warned, []);
  const full: CopyStore = { get: async () => null, kept: async () => null, put: async () => { throw Object.assign(new Error('x'), { name: 'QuotaExceededError' }); } };
  const r = await d.open({ store: full }); await r.v.forContract(A).set(ID, at(2)); assert.deepEqual(await r.v.open(A, ID), at(2)); assert.ok(r.warned.includes('copy-failed'));
  await r.save(); for (const k of d.copies.keys()) d.copies.set(k, '{broken'); const s = await d.open(); assert.deepEqual(await s.v.open(A, ID), at(2));
  await assert.rejects((await d.open({ networkId: 'other' })).v.forContract(A).set(ID, at(7)), VaultNetworkError); assert.deepEqual(await (await d.open()).v.open(A, ID), at(2), 'refused for its network: not in the copies either');
});
await check('I83: a value without a hash (undefined inside it) is told by its point in the history: unread is refused, read or written by this view is not', async () => {
  const d = new Disk(), p = await d.open(), app = p.v.forApp({ landed: () => true }), c = app.forContract(A), m = (x: string) => ({ m: undefined, x }); // (landed: V-I20 does not refuse the kind)
  await c.set(ID, m('first')); await c.set(ID, m('mine')); await c.set(ID, m('mine too')); await p.v.forContract(A).set(ID, m('landed'));
  await assert.rejects(c.set(ID, m('stale')), VaultUnreadOverwriteError); assert.deepEqual(await app.open(A, ID), m('landed')); await c.set(ID, m('knowing')); await c.get(ID); await c.set(ID, m('again'));
});
await check('I83: a value that came back is another point: what was derived from the first one is not written over the last; the app can still write what is there', async () => {
  const d = new Disk(), p = await d.open(), app = p.v.forApp(), c = app.forContract(A), g = p.v.forContract(A);
  await p.v.create(A, ID, at(1)); await c.get(ID); await g.set(ID, at(2)); await g.set(ID, at(1)); await assert.rejects(c.set(ID, at(5)), VaultUnreadOverwriteError); await c.set(ID, at(1)); await c.set(ID, at(5)); assert.deepEqual(await g.get(ID), at(5));
});
await check('I204: a signing key the app has not read is not replaced, removed, cleared or imported over; one it replaces knowingly is kept', async () => {
  const K2 = { tag: 'schnorr', value: '66'.repeat(32) }, B = 'cd'.repeat(32), d = new Disk(), p = await d.open(), own = p.v as any, app = p.v.forApp() as any; await own.setSigningKey(A, K1); const file = await own.exportSigningKeys({ password: PW });
  for (const f of [() => app.setSigningKey(A, K2), () => app.removeSigningKey(A), () => app.clearSigningKeys(), () => app.importSigningKeys(file, { password: PW, conflictStrategy: 'overwrite' })]) await assert.rejects(f(), (e: any) => e instanceof VaultUnreadOverwriteError && /signing key/.test(e.message) && !e.message.includes('55'));
  assert.deepEqual(await own.getSigningKey(A), K1); await app.setSigningKey(A, K1); await app.setSigningKey(B, K2); assert.deepEqual(await own.getSigningKey(B), K2, 'a contract that has none: a deployment of the app');
  // midnight-js reads the key, sends, and stores the new one: that goes on working, and the one before is kept
  assert.equal(await own.keptSigningKey(A), null); await app.getSigningKey(A); await app.setSigningKey(A, K2); assert.deepEqual(await own.getSigningKey(A), K2); assert.deepEqual(await own.keptSigningKey(A), K1); await app.clearSigningKeys(); assert.equal(await own.getSigningKey(A), null);
});
await check('I84, I204: clear() of the app: each value can be put back; what is not the app\'s stays, and is not written; an import that overwrites needs to have read', async () => {
  const d = new Disk(), p = await d.open(), app = p.v.forApp({ own: (id) => id.startsWith('(') }), c = app.forContract(A), B = 'cd'.repeat(32); await p.v.create(A, ID, at(1)); await p.v.create(A, '(mine)', at(2)); await p.v.create(B, ID, at(3));
  const file = await p.v.forContract(A).exportPrivateStates({ password: PW }); await p.v.forContract(A).set(ID, at(4)); await assert.rejects(c.importPrivateStates(file, { password: PW, conflictStrategy: 'overwrite' }), VaultUnreadOverwriteError); assert.deepEqual(await p.v.open(A, ID), at(4));
  await c.clear(); assert.equal(await c.get(ID), null); assert.deepEqual(await p.v.open(A, '(mine)'), at(2)); assert.deepEqual(await p.v.open(B, ID), at(3)); assert.equal(await p.v.putBack(A, ID), true); assert.deepEqual(await p.v.open(A, ID), at(4));
  for (const f of [() => c.set('(mine)', at(9)), () => c.remove('(mine)'), () => app.update(A, '(mine)', () => at(9)), () => app.create(A, '(new)', at(9))]) await assert.rejects(f(), /not the app's/); assert.deepEqual(await c.get('(mine)'), at(2)); await app.clearAll(); assert.equal(await p.v.forContract(B).get(ID), null); assert.deepEqual(await p.v.open(A, '(mine)'), at(2));
});
await check('I650: an import that overwrites keeps what it replaces, state and signing key: it can be put back, also by the next page; what it did not change keeps what it had', async () => {
  const K2 = { tag: 'schnorr', value: '66'.repeat(32) }, d = new Disk(), p = await d.open(), app = p.v.forApp() as any, c = app.forContract(A), over = { password: PW, conflictStrategy: 'overwrite' as const }; await app.create(A, ID, at(1)); await app.create(A, 'other', at(5));
  await app.getSigningKey(A); await app.setSigningKey(A, K1); const file = await c.exportPrivateStates({ password: PW }), keys = await app.exportSigningKeys({ password: PW }); await c.set(ID, at(2)); await app.setSigningKey(A, K2); await c.set('other', at(6)); await c.set('other', at(5));
  await c.importPrivateStates(file, { ...over, conflictStrategy: 'skip' }); assert.deepEqual(await p.v.keptState(A, ID), at(1), 'nothing overwritten, nothing kept anew');
  assert.equal((await c.importPrivateStates(file, over)).overwritten, 2); assert.deepEqual(await c.get(ID), at(1)); assert.deepEqual(await p.v.keptState(A, ID), at(2)); assert.deepEqual(await p.v.keptState(A, 'other'), at(6));
  await app.importSigningKeys(keys, over); assert.deepEqual(await app.getSigningKey(A), K1); assert.deepEqual(await p.v.keptSigningKey(A), K2);
  await p.save(); const q = await d.open(); assert.equal(await q.v.putBack(A, ID), true); assert.deepEqual(await q.v.open(A, ID), at(2)); assert.equal(await q.v.putBack(A, ID), true); assert.deepEqual(await q.v.open(A, ID), at(1));
  const g = q.v.forApp().forContract(A); await g.importPrivateStates(file, { ...over }).catch(() => {}); await g.get(ID); await g.set(ID, at(3)); await g.get('other'); await g.importPrivateStates(file, over); await q.v.forContract(A).set(ID, at(4)); assert.equal(await q.v.putBack(A, ID), false, 'something landed since');
});
await check('I801: the second copy of the last write was not made (its disk was full), and then an import overwrites that value: what stood there is kept from the store itself, state and signing key', async () => {
  const K2 = { tag: 'schnorr', value: '66'.repeat(32) }, d = new Disk(), inner = memoryCopies(d.copies); let full = false; const store: CopyStore = { ...inner, put: async (...a) => { if (full) throw new Error('full'); return inner.put(...a); } };
  const p = await d.open({ store }), app = p.v.forApp() as any, c = app.forContract(A), over = { password: PW, conflictStrategy: 'overwrite' as const }; await app.create(A, ID, at(1)); await app.getSigningKey(A); await app.setSigningKey(A, K1); const file = await c.exportPrivateStates({ password: PW }), keys = await app.exportSigningKeys({ password: PW });
  await c.set(ID, at(2)); full = true; await c.set(ID, at(3)); await app.setSigningKey(A, K2); full = false; await c.importPrivateStates(file, over); await app.importSigningKeys(keys, over);
  assert.deepEqual(await c.get(ID), at(1)); assert.deepEqual(await p.v.keptState(A, ID), at(3)); assert.deepEqual(await app.getSigningKey(A), K1); assert.deepEqual(await p.v.keptSigningKey(A), K2); assert.equal(await p.v.putBack(A, ID), true); assert.deepEqual(await p.v.open(A, ID), at(3));
});
await check('I670: another page imported and ended before it kept what it replaced: a page that was open all the while still has the replaced value, state and signing key', async () => {
  const K2 = { tag: 'schnorr', value: '66'.repeat(32) }, d = new Disk(), p = await d.open(), app = p.v.forApp() as any, c = app.forContract(A), over = { password: PW, conflictStrategy: 'overwrite' as const };
  await app.create(A, ID, at(1)); await app.getSigningKey(A); await app.setSigningKey(A, K1); const file = await c.exportPrivateStates({ password: PW }), keys = await app.exportSigningKeys({ password: PW }); await c.set(ID, at(2)); await c.set(ID, at(3)); await app.setSigningKey(A, K2);
  const bare = levelPrivateStateProvider<string, any>({ midnightDbName: 'd0', accountId: 'acct', privateStoragePasswordProvider: () => PW, levelFactory: () => p.db as any }) as any; await bare.forContract(A).importPrivateStates(file, over as any); await bare.importSigningKeys(keys, over as any);
  assert.deepEqual(await p.v.open(A, ID), at(1)); assert.deepEqual(await p.v.keptState(A, ID), at(3)); assert.deepEqual(await p.v.getSigningKey(A), K1); assert.deepEqual(await p.v.keptSigningKey(A), K2);
  assert.equal(await p.v.putBack(A, ID), true); assert.deepEqual(await p.v.open(A, ID), at(3));
});
// I750: a value is in the index before it is in the store. blind: a store whose names nobody can list, as in a browser (there is no levelFactory there, and nothing is looked through when it opens)
const blind = (db: any) => new Proxy(db, { get: (o, k) => (k !== 'sublevel' ? (typeof o[k] === 'function' ? o[k].bind(o) : o[k]) : (...a: any[]) => { const s = o.sublevel(...a), keys = s.keys.bind(s); s.keys = (q: any) => { if (!q) throw new Error('lists nothing'); return keys(q); }; return s; }) });
const pageOn = async (rows: Rows, copies: Map<string, string>, after?: (db: any) => Promise<void>) => {
  const db: any = new MemoryLevel<string, string>(); for (const [k, v] of rows) await db.put(k, v);
  const seen = blind(!after ? db : new Proxy(db, { get: (o, k) => (k !== 'sublevel' ? (typeof o[k] === 'function' ? o[k].bind(o) : o[k]) : (...a: any[]) => { const s = o.sublevel(...a), put = s.put.bind(s); s.put = async (...x: any[]) => { await put(...x); await after(o); }; return s; }) }));
  return createVault({ name: `d${Math.random()}`, accountId: 'acct', password: () => PW, networkId: 'undeployed', signingKeys: 'include', locks: memoryLocks(), levelFactory: () => seen, chain: { genesis: async () => G1, observe: async () => { throw new Error('not used'); } } as any, copies: memoryCopies(copies) });
};
await check('I750: an official import of states and signing keys this device never had: all of them are named at once, with a second copy; cut off after any of its writes, the next page of a browser names every one that got there', async () => {
  const B = 'cd'.repeat(32), C = 'ef'.repeat(32), K2 = { tag: 'schnorr', value: '66'.repeat(32) }, d = new Disk(), from = await d.open(), o = { password: PW }; await from.v.create(B, 'one', at(1)); await from.v.create(B, 'a:b', at(2)); await from.v.setSigningKey(B as any, K1 as any); await from.v.setSigningKey(C as any, K2 as any);
  const file = await from.v.forContract(B).exportPrivateStates(o), keys = await from.v.exportSigningKeys(o), names = async (v: Vault) => [(await v.list()).entries.map((e) => `${e.contractAddress === B}${e.privateStateId}`).sort(), (await v.listSigningKeys()).sort()];
  const cuts: [Rows, Map<string, string>][] = []; let on = false; const copies = new Map<string, string>(), v = await pageOn([], copies, async (db) => { if (on) cuts.push([await db.iterator().all(), new Map(copies)]); }); await v.create(A, ID, at(5));
  for (const app of [v.forApp()]) { on = true; assert.deepEqual(await app.forContract(B).importPrivateStates(file, o), { imported: 2, skipped: 0, overwritten: 0 }); assert.deepEqual(await app.importSigningKeys(keys, o), { imported: 2, skipped: 0, overwritten: 0 }); on = false; }
  const all = [[`false${ID}`, 'truea:b', 'trueone'], [B, C]]; assert.deepEqual(await names(v), all); assert.equal((await v.held()).length, 5); assert.equal(await v.uncopied(), null);
  // the whole store is gone: what is there now came from the second copies
  const back = await pageOn([], copies); assert.deepEqual(await names(back), all); assert.deepEqual(await back.open(B, 'a:b'), at(2)); assert.deepEqual(await back.getSigningKey(C as any), K2);
  assert.ok(cuts.length > 8); let some = 0; for (const [rows, kept] of cuts) {
    const q = await pageOn(rows, kept), [states, signing] = await names(q); const there = (await Promise.all(['one', 'a:b'].map(async (id) => (await q.forContract(B).get(id)) !== null))).filter(Boolean).length, signed = (await Promise.all([B, C].map(async (a) => (await q.getSigningKey(a as any)) !== null))).filter(Boolean).length;
    assert.deepEqual([states.length - 1, signing.length], [there, signed], 'a value is in the store and nobody names it'); if (there === 1 || signed === 1) some++;
  } assert.ok(some >= 2, 'no cut was in the middle');
});
await check('I750: an import that is refused changes nothing: another password, a value that is there already; and one that overwrites a value nobody had named keeps it', async () => {
  const B = 'cd'.repeat(32), d = new Disk(), from = await d.open(); await from.v.create(B, 'one', at(1)); await from.v.create(B, 'two', at(2)); const file = await from.v.forContract(B).exportPrivateStates({ password: PW });
  const v = await pageOn([], new Map()); await assert.rejects(v.forContract(B).importPrivateStates(file, { password: 'Another-Unit-Pw-2026!y' }), (e: any) => e.name === 'ExportDecryptionError'); assert.deepEqual((await v.list()).entries, []);
  await v.create(B, 'two', at(9)); await assert.rejects(v.forContract(B).importPrivateStates(file, { password: PW }), (e: any) => e.name === 'ImportConflictError'); assert.deepEqual((await v.list()).entries.map((e) => e.privateStateId), ['two']); assert.deepEqual(await v.open(B, 'two'), at(9));
  // written past the vault, as another program does it, into a store that names nothing
  const db: any = new MemoryLevel<string, string>(), w = await createVault({ name: 'past', accountId: 'acct', password: () => PW, networkId: 'undeployed', signingKeys: 'include', locks: memoryLocks(), levelFactory: () => blind(db), chain: { genesis: async () => G1, observe: async () => { throw new Error('not used'); } } as any, copies: memoryCopies(new Map()) });
  await (levelPrivateStateProvider<string, any>({ midnightDbName: 'past', accountId: 'acct', privateStoragePasswordProvider: () => PW, levelFactory: () => db }) as any).forContract(B).set('one', at(7)); await w.forContract(B).importPrivateStates(file, { password: PW, conflictStrategy: 'overwrite' }); assert.deepEqual(await w.open(B, 'one'), at(1)); assert.deepEqual(await w.keptState(B, 'one'), at(7));
});
await check('I710: what the app removed is put back only where nothing is by then: another tab had put it back, and a request had gone on from there', async () => {
  const d = new Disk(), p = await d.open(), app = p.v.forApp(), c = app.forContract(A); await app.create(A, ID, at(1)); await c.remove(ID); let other = false;
  const v = new Proxy(p.v, { get: (o: any, k) => (k === 'signingKeyMeta' ? async (a: string) => { const m = await o.signingKeyMeta(a); if (!other) { other = true; assert.equal(await o.putBack(A, ID), true); await o.update(A, ID, () => at(7), { mustExist: true, keep: true }); } return m; } : o[k]) }) as Vault;
  assert.equal(await putBack(v, A, ID), false); assert.ok(other); assert.deepEqual(await p.v.open(A, ID), at(7)); await c.get(ID); await c.remove(ID); assert.equal(await putBack(p.v, A, ID), true); assert.deepEqual(await p.v.open(A, ID), at(7));
});
await check('I710: the data that was put aside takes the place of what is stored beside no request: one is open, and nothing is changed', async () => {
  const d = new Disk(), p = await d.open(); await p.v.create(A, ID, at(1)); let open = true; const closing = createClosing({ vault: p.v, shape: () => 0, fit: async () => {}, undisturbed: async (_a, _i, fn) => { if (open) throw new Error('a request is open'); await fn(); }, over: () => {}, again: () => {} });
  await closing.aside(A, ID, at(9)); const go = (await closing.other(A, ID))!; await go(); assert.deepEqual(await p.v.open(A, ID), at(1)); open = false; await go(); assert.deepEqual(await p.v.open(A, ID), at(9)); await (await closing.other(A, ID))!(); assert.deepEqual(await p.v.open(A, ID), at(1), 'and back');
});
await check('I84: a refused write leaves the kept value as it was; nothing is undone below a call that landed since; there and back', async () => {
  const d = new Disk(), p = await d.open(), app = p.v.forApp(), c = app.forContract(A);
  await app.create(A, ID, at(1)); assert.equal(await p.v.putBack(A, ID), false); await c.set(ID, at(2)); await c.set(ID, at(2));
  await assert.rejects(c.set(ID, { n: 3, toJSON() { throw new Error('cannot be carried'); } })); assert.deepEqual(await p.v.keptState(A, ID), at(1));
  assert.equal(await p.v.putBack(A, ID), true); assert.deepEqual(await c.get(ID), at(1)); assert.equal(await p.v.putBack(A, ID), true); assert.deepEqual(await c.get(ID), at(2));
  await p.v.forContract(A).set(ID, at(4)); assert.equal(await p.v.putBack(A, ID), false); assert.deepEqual(await c.get(ID), at(4)); assert.deepEqual(await p.v.keptState(A, ID), at(1));
});
await check('I84: the store itself refuses a write (a full disk), before the value is in place: the value, the one kept beside it and the copy are what they were', async () => {
  let refused = 0;
  for (let nth = 1; nth <= 5; nth++) {
    const d = new Disk(), p = await d.open(), app = p.v.forApp(), c = app.forContract(A); await app.create(A, ID, at(1)); await c.set(ID, at(2)); assert.deepEqual(await p.v.keptState(A, ID), at(1));
    const db = p.db as any, puts = db._put, batches = db._batch; let n = 0; const full = () => { if (++n === nth) throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); };
    db._put = async function (...x: unknown[]) { full(); return puts.apply(this, x); }; db._batch = async function (...x: unknown[]) { full(); return batches.apply(this, x); };
    const no = await c.set(ID, at(3)).then(() => false, () => true); delete db._put; delete db._batch; if (!no) continue;
    if ((await c.get(ID) as any).n === 3) { await p.save(); assert.deepEqual(await (await d.open()).v.open(A, ID), at(3), `write ${nth}: it was in place already, and stays`); continue; } // (only the note that it is done was refused)
    refused++;
    assert.deepEqual(await p.v.keptState(A, ID), at(1), `write ${nth}: the kept value`); await p.save(); const q = await d.open(); assert.deepEqual(await q.v.open(A, ID), at(2), `write ${nth}: on the next page`); assert.equal(await q.v.putBack(A, ID), true); assert.deepEqual(await q.v.open(A, ID), at(1));
  }
  assert.equal(refused, 3, 'the note of what is written (I371), the mark before the value, and the value');
});
/** The second place does not answer the next `n` questions of this kind (a DOMException, as IndexedDB has them), and then it does. */
const deaf = (d: Disk, what: 'get' | 'kept', about: (key: string) => boolean = () => true) => { const s = memoryCopies(d.copies), o = { n: 0, store: { ...s, [what]: async (k: string) => { if (o.n > 0 && about(k)) { o.n--; throw new DOMException('connection lost', 'UnknownError'); } return s[what](k); } } as CopyStore }; return o; };
await check('I84: the value kept beside the last one cannot be read for a moment: a write that is refused then does not lose it, and one that is taken keeps the value it replaced', async () => {
  const d = new Disk(), o = deaf(d, 'kept'), p = await d.open({ store: o.store }), app = p.v.forApp(), c = app.forContract(A); await app.create(A, ID, at(1)); await c.set(ID, at(2)); assert.deepEqual(await p.v.keptState(A, ID), at(1));
  const db = p.db as any, puts = db._put; let n = 0; db._put = async function (...x: unknown[]) { if (++n === 2) throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); return puts.apply(this, x); }; // (the mark before the value is taken, the value is not)
  o.n = 1; await assert.rejects(c.set(ID, at(3))); delete db._put; assert.equal(o.n, 0); assert.deepEqual(await p.v.keptState(A, ID), at(1), 'as it was'); assert.deepEqual(await c.get(ID), at(2));
  o.n = 1; await c.set(ID, at(3)); assert.equal(o.n, 0); assert.deepEqual(await p.v.keptState(A, ID), at(2)); assert.equal(await p.v.putBack(A, ID), true); assert.deepEqual(await c.get(ID), at(2));
});
await check('I501: a removal that the store refuses leaves the value kept beside it, too; one that is taken lets it go, also when it could not be read for a moment', async () => {
  for (const nth of [1, 2]) { // the mark before it, the removal itself
    const d = new Disk(), p = await d.open(), app = p.v.forApp(); await app.create(A, ID, at(1)); await app.forContract(A).set(ID, at(2)); const db = p.db as any; let n = 0;
    const put = db._put, del = db._del, full = () => { if (++n === nth) throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); }; db._put = async function (...x: unknown[]) { full(); return put.apply(this, x); }; db._del = async function (...x: unknown[]) { full(); return del.apply(this, x); };
    await assert.rejects(p.v.forContract(A).remove(ID)); delete db._put; delete db._del; assert.deepEqual(await p.v.forContract(A).get(ID), at(2)); assert.deepEqual(await p.v.keptState(A, ID), at(1), `write ${nth}`);
    await p.save(); const q = await d.open(); assert.equal(await q.v.putBack(A, ID), true); assert.deepEqual(await q.v.open(A, ID), at(1));
  }
  const d = new Disk(), o = deaf(d, 'kept'), p = await d.open({ store: o.store }), app = p.v.forApp(); await app.create(A, ID, at(1)); await app.forContract(A).set(ID, at(2)); o.n = 1; await p.v.forContract(A).remove(ID); assert.equal(o.n, 0); assert.equal(await p.v.keptState(A, ID), null);
});
await check('I304, I81: a value that is gone, or older than its copy, while the second place does not answer: it is not taken for removed, and comes back when it answers', async () => {
  { const d = new Disk(), p = await d.open(); await p.v.create(A, ID, at(1)); await p.save(); d.level = d.level.filter(([k]) => !(k.includes(ID) && !/__cg|meta/i.test(k))); const n = d.level.length;
    const o = deaf(d, 'get'), q = await d.open({ store: o.store }); o.n = 3; const first = await q.v.forContract(A).get(ID).then((x) => x, (e: Error) => e.name); assert.ok(o.n === 0, `${n} rows`); assert.equal(first, 'UnknownError', 'nobody says that nothing is there'); assert.deepEqual(await q.v.open(A, ID), at(1)); }
  { const d = new Disk(), p = await d.open(); await p.v.create(A, ID, at(1)); const old = await p.save(); await p.v.forContract(A).set(ID, at(2)); d.level = old;
    const o = deaf(d, 'get'), q = await d.open({ store: o.store }); o.n = 3; assert.equal(await q.v.open(A, ID).then((x) => (x as { n: number }).n, (e: Error) => e.name), 'UnknownError', 'I333: an older value is not handed out as the last one'); assert.equal(o.n, 0); assert.deepEqual(await q.v.open(A, ID), at(2), 'asked again'); }
  { const d = new Disk(), p = await d.open(); await p.v.create(A, ID, at(1)); const old = await p.save(); await p.v.forContract(A).set(ID, at(2)); d.level = old;
    const o = deaf(d, 'get'), q = await d.open({ store: o.store }); o.n = 1; assert.deepEqual(await q.v.open(A, ID), at(2), 'one question without an answer is asked again at once'); }
});
await check('I242: a damaged value whose copy does not answer at the moment does not make room for a backup: its copy has it, and it is there at the next look', async () => {
  const d = new Disk(), p = await d.open(), ref = { contractAddress: A, privateStateId: ID }; await p.v.create(A, ID, at(1)); await p.save(); const spoil = () => { d.level = d.level.map(([k, v]) => [k, k.includes(ID) && !/__cg|meta/i.test(k) ? `${v.slice(0, 60)}${v[60] === 'A' ? 'B' : 'A'}${v.slice(61)}` : v]); }; spoil();
  const o = deaf(d, 'get'), q = await d.open({ store: o.store }); o.n = 3; assert.equal(await q.v.dropDamaged(ref).then(String, (e: Error) => e.name), 'UnknownError'); assert.equal(o.n, 0); assert.deepEqual(await q.v.open(A, ID), at(1));
});
await check('I82: a first state written while the lost one cannot be judged yet (offline) keeps the lost one', async () => {
  const d = new Disk(), p = await d.open(); await p.v.create(A, ID, at(1)); d.level = []; d.genesis = null;
  const q = await d.open(); assert.equal(await q.v.forContract(A).get(ID), null); await q.v.create(A, ID, at(7)); assert.deepEqual(await q.v.keptState(A, ID), at(1)); assert.deepEqual(await q.v.open(A, ID), at(7));
});
await check('I80-I82: random histories of writes, pages without copies, refused writes and power cuts', async () => {
  const step = fc.oneof(
    { weight: 5, arbitrary: fc.record({ k: fc.constant('set' as const), x: fc.integer({ min: 0, max: 3 }) }) }, { weight: 1, arbitrary: fc.constant({ k: 'remove' as const, x: 0 }) },
    { weight: 2, arbitrary: fc.constant({ k: 'reopen' as const, x: 0 }) }, { weight: 3, arbitrary: fc.record({ k: fc.constant('cut' as const), x: fc.integer({ min: 0, max: 3 }) }) },
    { weight: 2, arbitrary: fc.record({ k: fc.constant('old' as const), x: fc.integer({ min: 0, max: 3 }) }) }, { weight: 1, arbitrary: fc.constant({ k: 'refused' as const, x: 0 }) });
  const seen: Record<string, number> = {};
  await fc.assert(fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 14 }), async (steps) => {
    const d = new Disk(); let p = await d.open(), want: number | null = null; let pictures: Rows[] = [[]], note: any = null; const write = async (v: Vault, i: number) => { note = { i }; await v.record('r', () => note); }; // since the last write without copies: that one a cut may take back only as far as it is on the disk
    const get = async () => { assert.deepEqual(await p.v.record('r'), note, 'the record (I207)'); return (await p.v.forContract(A).get(ID) as { n: number } | null)?.n ?? null; };
    for (const [i, s] of steps.entries()) {
      seen[s.k] = (seen[s.k] ?? 0) + 1;
      if (s.k === 'set') { await p.v.forContract(A).set(ID, at(s.x)); want = s.x; if (i % 2) await write(p.v, i); pictures.push(await p.save()); }
      else if (s.k === 'remove') { await p.v.forContract(A).remove(ID); want = null; pictures.push(await p.save()); }
      else if (s.k === 'refused') { await assert.rejects(p.v.update(A, ID, () => { throw new Error('no'); })); await p.v.forContract(A).set(ID, { toJSON() { throw new Error('no'); } }).catch(() => {}); if (await get() !== want) return; await p.save(); }
      else if (s.k === 'reopen') { await p.save(); p = await d.open(); assert.equal(await get(), want, 'reopened'); }
      else if (s.k === 'old') { await p.save(); const o = await d.open({ copies: false }); await o.v.forContract(A).set(ID, at(s.x)); want = s.x; if (i % 2) await write(o.v, i); pictures = [await o.save()]; p = await d.open(); assert.equal(await get(), want, 'written on purpose by an older version'); pictures.push(await p.save()); }
      else { d.level = pictures[Math.max(0, pictures.length - 1 - s.x)]; p = await d.open(); assert.equal(await get(), want, 'after a power cut'); pictures = [await p.save()]; }
    }
  }), { numRuns: Number(process.env.FC_RUNS ?? 25), ...(process.env.FC_SEED ? { seed: Number(process.env.FC_SEED) } : {}) });
  console.log(`   seen: ${JSON.stringify(seen)}`);
});
await check('I266: record(name, fn, { anew }): a damaged one with a damaged or no copy begins anew, once; with a good copy it is that; while the copies do not answer, and without anew, it is thrown', async () => {
  const boom = (e: unknown): CopyStore => ({ ...memoryCopies(new Map()), get: async (k: string) => { if (k.includes('note')) throw e; return null; } }), idb = Object.assign(new Error('EIO'), { syscall: 'read' });
  for (const [what, store, is] of [['good', undefined, { x: 1 }], ['none', memoryCopies(new Map()), null], ['damaged', boom(new DOMException('no', 'OperationError')), null], ['silent', boom(idb), 'thrown'], ['silent IndexedDB', boom(new DOMException('closing', 'InvalidStateError')), 'thrown']] as [string, CopyStore | undefined, unknown][]) {
    const d = new Disk(), p = await d.open(); await p.v.create(A, ID, at(1)); await p.v.record('note', () => ({ x: 1 })); await p.save(); d.level = d.level.map(([k, v]) => [k, /note/.test(k) ? `${v.slice(0, 60)}${v[60] === 'A' ? 'B' : 'A'}${v.slice(61)}` : v]);
    const there = d.level.filter(([k]) => /note/.test(k)); const q = await d.open({ store }); if (what !== 'good') await assert.rejects(q.v.record('note'), undefined, `${what}: without anew`); const r = await q.v.record('note', undefined, { anew: true }).catch(() => 'thrown'); assert.deepEqual(r, is, what);
    if (is === null) { assert.ok(q.warned.includes('damaged')); assert.deepEqual(await q.v.record<any>('note', (c) => ({ x: 2, was: c })), { x: 2, was: null }); assert.deepEqual(await q.v.record('note'), { x: 2, was: null }); } if (is === 'thrown') { await q.save(); assert.deepEqual(d.level.filter(([k]) => /note/.test(k)), there, 'left as it is'); }
    assert.deepEqual(await q.v.forContract(A).get(ID), at(1));
  }
});
summary('copies');
