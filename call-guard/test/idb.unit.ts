// IndexedDB journal with fake-indexeddb: same rules as the file journal. node test/idb.unit.ts
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { IndexedDbJournalStore } from '../src/journal/indexeddb.ts';
import { JournalUnreadableError, JournalOwnershipError } from '../src/core/types.ts';
import { keyOf } from '../src/core/hash.ts';
const key = keyOf('c', 'ps');
const e = { key, id: 'a', contractAddress: 'c', privateStateId: 'ps', circuitId: 'vote', phase: 'built' as const, owner: { pid: 0, host: 'browser-tab', run: 'r' },
  nextPrivateState: { sk: new Uint8Array([9, 9]), n: 5n }, createdAt: '1', updatedAt: '1' };
const s = new IndexedDbJournalStore('cg', 'correct horse battery');
assert.equal(await s.create(e), true);
assert.equal(await s.create({ ...e, id: 'b' }), false); console.log('ok exclusive create');
assert.deepEqual((await new IndexedDbJournalStore('cg', 'correct horse battery').get(key))?.nextPrivateState, e.nextPrivateState); console.log('ok reopen restores bigint/bytes');
await assert.rejects(new IndexedDbJournalStore('cg', 'wrong password here').get(key), JournalUnreadableError);
assert.equal((await new IndexedDbJournalStore('cg', 'wrong password here').list()).unreadable.length, 1); console.log('ok wrong password: unreadable, listed not thrown');
await s.put({ ...e, phase: 'submitting' }); assert.equal((await s.get(key))?.phase, 'submitting');
await assert.rejects(s.put({ ...e, id: 'b' }), JournalOwnershipError);
await s.remove(key, 'b'); assert.ok(await s.get(key));
await s.remove(key, 'a'); assert.equal(await s.get(key), null); console.log('ok put/remove conditional on entry id');
assert.equal(await s.create({ ...e, id: 'c' }), true); assert.equal((await s.list()).entries.length, 1); console.log('ok slot free again after remove');

// I33 (나) / W7: put/remove check the plaintext <key>#id record inside their transaction. Every version of this store
// wrote it with the box (create, put) and removed both together (since 1d50b5f, labelled 0.1.0-rc1), so a box without
// it was never written by call-guard: put/remove(key, id) refuse it with nothing changed, get/list report it unreadable,
// and the guard's discard(key) (an id-less remove) clears it, so it never strands a private state.
{
  const { createCallGuard } = await import('../src/index.ts');
  const db: IDBDatabase = await new Promise((ok, bad) => { const r = indexedDB.open('cg'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  const raw = <T>(mode: IDBTransactionMode, fn: (os: IDBObjectStore) => IDBRequest<T> | void) => new Promise<T | undefined>((ok, bad) => {
    const t = db.transaction('entries', mode); const r = fn(t.objectStore('entries')); let v: T | undefined;
    if (r) r.onsuccess = () => { v = r.result; };
    t.oncomplete = () => ok(v); t.onerror = () => bad(t.error); t.onabort = () => bad(t.error);
  });
  const k2 = keyOf('c', 'no-id');
  assert.equal(await s.create({ ...e, key: k2, id: 'n1' }), true);
  assert.equal(await raw('readonly', (os) => os.get(`${k2}#id`)), 'n1', 'create did not write the #id record');
  await raw('readwrite', (os) => { os.delete(`${k2}#id`); });
  const box = await raw('readonly', (os) => os.get(k2));
  await assert.rejects(s.get(k2), (err: any) => err instanceof JournalUnreadableError && /no #id field/.test(err.message));
  assert.deepEqual((await s.list()).unreadable.map((u) => u.key), [k2]);
  await assert.rejects(s.put({ ...e, key: k2, id: 'n1', phase: 'submitting' }), JournalUnreadableError);
  await assert.rejects(s.remove(k2, 'n1'), JournalUnreadableError);
  assert.equal(await raw('readonly', (os) => os.get(k2)), box); assert.equal(await raw('readonly', (os) => os.get(`${k2}#id`)), undefined);
  const g = createCallGuard({ privateStateProvider: { get: async () => null, set: async () => {} } }, {
    journal: s, chain: { genesis: async () => 'g', observe: async () => ({ time: new Date(), found: null, network: 'g' }) } as any,
    sdk: { createUnprovenCallTx: async () => { throw new Error('must not build'); }, submitTxAsync: async () => 'x', inspect: () => ({ txIds: [], zswap: [], dust: [] }) },
  });
  assert.deepEqual((await g.reconcile()).filter((r) => r.key === k2).map((r) => r.outcome), ['unreadable']);
  const rec = await g.discard(k2); assert.equal(rec?.action, 'discard');
  assert.equal(await raw('readonly', (os) => os.get(k2)), undefined); assert.equal(await s.get(k2), null);
  // #id of another call beside an entry: put/remove follow the #id (owner check), get reports the record unreadable
  assert.equal(await s.create({ ...e, key: k2, id: 'n2' }), true); await raw('readwrite', (os) => { os.put('n3', `${k2}#id`); });
  await assert.rejects(s.get(k2), (err: any) => err instanceof JournalUnreadableError && /does not match/.test(err.message));
  await assert.rejects(s.put({ ...e, key: k2, id: 'n2' }), JournalOwnershipError); await s.remove(k2, 'n2'); assert.ok(await raw('readonly', (os) => os.get(k2)));
  await s.remove(k2); assert.equal(await raw('readonly', (os) => os.get(`${k2}#id`)), undefined);
  console.log('ok #id: written with every entry; a box without it -> get/list unreadable, put/remove(key, id) refused with nothing changed, guard reconcile says unreadable and discard(key) clears it; a #id of another call -> unreadable, owner check follows #id');
}
