// IndexedDB journal with fake-indexeddb: same rules as the file journal. node test/idb.unit.ts
import './virtual-clock.ts'; // (no wait here ends because the machine is slow: I31 below gives the wallet 20 ms)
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

// I33 (나) / W7: put/remove check the plaintext <key>#id record inside their transaction. This store writes it with
// the box (create, put) and removes both together, so a box without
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
    oneProcess: true, journal: s, chain: { genesis: async () => 'g', observe: async () => ({ time: new Date(), found: null, network: 'g' }) } as any,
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

// ACCEPTANCE-RC3 #7 (s5-idb-faults): the site data was cleared, or only the salt, while this tab stays open. Its key is in
// memory, so its entries still read fine here, and after a reload nobody can read them: that is not 'kept'. (The private
// state such a call lands with is lost either way: the journal cannot bring back a cleared database; it must not promise to.)
{
  const { createCallGuard, CallNotStoredError, WalletRefusedError } = await import('../src/index.ts');
  const PW = 'demo-password-123'; let n = 0;
  const conn = (name: string) => new Promise<IDBDatabase>((ok, bad) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  const edit = async (name: string, f: (t: IDBTransaction) => void) => { const db = await conn(name); const t = db.transaction(['entries', 'meta'], 'readwrite'); f(t); await new Promise<void>((ok) => { t.oncomplete = () => ok(); }); db.close(); };
  const clearAll = (name: string) => edit(name, (t) => { t.objectStore('entries').clear(); t.objectStore('meta').clear(); });
  const cases: [string, ((name: string) => Promise<void>) | null, RegExp | null][] = [
    ['nothing happened', null, null],
    ['site data cleared (both stores)', clearAll, /holds no salt any more/],
    ['only the salt cleared', (name) => edit(name, (t) => { t.objectStore('meta').clear(); }), /holds no salt any more/],
    ['cleared, then made again by another tab', async (name) => { await clearAll(name); await new IndexedDbJournalStore(name, PW).list(); }, /holds another salt/],
  ];
  const rows: string[] = [];
  for (const [what, hit, says] of cases) for (const answer of ['accepted', 'refused'] as const) {
    const name = `f7-${n++}`; const store = new IndexedDbJournalStore(name, PW); let state: any = { votes: 0 }; const landed = new Set<string>();
    const mk = (journal: IndexedDbJournalStore) => createCallGuard({
      privateStateProvider: { get: async () => state, set: async (_k: string, v: any) => { state = v; } },
      midnightProvider: { submitTx: async (t: any) => { await hit?.(name); if (answer === 'refused') throw Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected' }); return t.id; } },
    }, { oneProcess: true, journal, waitMs: 20, pollMs: 5,
      chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => landed.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } } as any,
      sdk: { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { votes: 1 }, unprovenTx: { id: 'ab01', ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx), inspect: (t: any) => ({ txIds: [t.id], ttl: t.ttl, zswap: [], dust: [] }) } as any });
    const g = mk(store); const err = await g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote' } as any).then(() => null, (x) => x);
    assert.ok(answer === 'refused' ? err instanceof WalletRefusedError : err instanceof CallNotStoredError && err.outcome === 'pending', `${what}: ${err}`);
    const [again] = await g.reconcile(); // the same tab looks again: the entry reads fine here
    landed.add('ab01'); const after = await mk(new IndexedDbJournalStore(name, PW)).reconcile(); // a reload
    const saved = state.votes === 1;
    assert.equal(err.journal, says ? 'unknown' : 'kept', `${what}, ${answer}: callTx said ${err.journal}, and after a reload the call was ${saved ? 'saved' : 'lost'}`);
    assert.equal(again.journal, says ? 'unknown' : 'kept', `${what}, ${answer}: reconcile said ${again.journal}`);
    for (const text of [answer === 'refused' ? err.message : err.detail, again.detail]) if (says) assert.match(text, says); else assert.doesNotMatch(text, /reload/);
    assert.equal(saved, says === null); if (says) assert.ok(after.every((r) => r.outcome === 'unreadable' && r.journal === 'unknown'), JSON.stringify(after));
    if (answer === 'accepted') rows.push(`${what}: ${err.journal}`);
  }
  console.log(`ok ACCEPTANCE-RC3 #7 / I31 'kept' only when a reload can read the entry back (callTx, a wallet refusal, reconcile(); an unreadable row is 'unknown' too): ${rows.join('; ')}`);

  // reopenable() itself: it never makes the database, never hangs behind a deletion, looks at the entry it is asked about
  const s7 = new IndexedDbJournalStore('f7-r', PW); await s7.create({ ...e, id: 'r1' });
  assert.deepEqual([await s7.reopenable(), await s7.reopenable(key, 'r1')], [null, null]); assert.match((await s7.reopenable(key, 'other'))!, /does not hold this entry/); assert.match((await s7.reopenable('00', 'r1'))!, /does not hold this entry/);
  const own = await new Promise<IDBDatabase>((ok, bad) => { const r = indexedDB.open('f7-r'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); // a page of an older version: it does not let go (I314)
  const del = indexedDB.deleteDatabase('f7-r'); await new Promise<void>((ok) => { del.onblocked = () => ok(); }); // waits for that page's connection
  const t0 = performance.now(); assert.match((await s7.reopenable(key, 'r1'))!, /could not be opened again within 2 s/); const took = performance.now() - t0; assert.ok(took >= 1_900 && took < 2_200, `${took} ms`);
  own.close(); await new Promise<void>((ok) => { del.onsuccess = () => ok(); }); await new Promise((r) => setTimeout(r, 20));
  assert.match((await s7.reopenable(key, 'r1'))!, /is gone/); assert.ok(!(await indexedDB.databases()).some((d) => d.name === 'f7-r'), 'looking made the database again');
  console.log('ok ACCEPTANCE-RC3 #7 reopenable(): null / another entry / a deletion in progress (2 s at most) / the database gone (and not made again by looking)');
}

// R4: as test/journal.unit.ts: the password's other Unicode form opens the entries; the envelope is checked.
{
  const nfc = '비밀번호를아주길게씁니다é'.normalize('NFC'), nfd = nfc.normalize('NFD'); const k = keyOf('c', 'nf');
  for (const [i, [made, typed]] of [[nfc, nfd], [nfd, nfc]].entries()) {
    const a = new IndexedDbJournalStore(`cg-nf-${i}`, made), b = new IndexedDbJournalStore(`cg-nf-${i}`, typed);
    assert.equal(await a.create({ ...e, key: k }), true); assert.equal((await b.get(k))?.id, 'a');
    await b.put({ ...e, key: k, phase: 'submitting' }); assert.equal((await a.get(k))?.phase, 'submitting'); assert.equal((await b.list()).entries.length, 1);
    await assert.rejects(new IndexedDbJournalStore(`cg-nf-${i}`, `${typed}x`).get(k), JournalUnreadableError);
  }
  const db: IDBDatabase = await new Promise((ok, bad) => { const r = indexedDB.open('cg-nf-0'); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); });
  const rw = <T>(f: (os: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((ok, bad) => { const t = db.transaction('entries', 'readwrite'); const r = f(t.objectStore('entries')); t.oncomplete = () => ok(r.result); t.onerror = () => bad(t.error); });
  const good = String(await rw((os) => os.get(k))); await rw((os) => os.put(JSON.stringify({ ...JSON.parse(good), it: 1 }), k));
  await assert.rejects(new IndexedDbJournalStore('cg-nf-0', nfc).get(k), (x: any) => x instanceof JournalUnreadableError && /unsupported journal envelope/.test(x.message)); db.close();
  console.log('ok R4 NFC and NFD forms of the journal password open each other\'s entries; another iteration count in the envelope: unreadable by name');
}

// I56: the slot name of a call without private state is the same after reopening and differs with the password or the database
{
  const tag = (db: string, pw: string, text = 'request') => new IndexedDbJournalStore(db, pw).tag(text);
  const one = await tag('tag-a', 'correct horse battery');
  assert.match(one, /^[0-9a-f]{64}$/); assert.equal(await tag('tag-a', 'correct horse battery'), one);
  assert.notEqual(await tag('tag-a', 'correct horse battery', 'other'), one);
  assert.notEqual(await tag('tag-a', 'wrong password here'), one); assert.notEqual(await tag('tag-b', 'correct horse battery'), one);
  console.log('ok I56 tag(): same after reopening; another text, password or database gives another name');
}
{ // I671: a salt that was gone: every tab and a later page say so of what was there then, and of nothing else; the warning names what was kept; a salt that could not be put back is none
  const warns: string[] = [], hear = (w: Error) => { warns.push(w.message); }; process.on('warning', hear); const tick = () => new Promise((r) => setTimeout(r, 20)), k = (id: string) => keyOf('c', id), entry = (ps: string) => ({ ...e, key: k(ps), privateStateId: ps });
  const at = (name: string, f: (meta: IDBObjectStore, entries: IDBObjectStore) => void) => new Promise<void>((ok, bad) => { const r = indexedDB.open(name, 1); r.onsuccess = () => { const t = r.result.transaction(['meta', 'entries'], 'readwrite'); f(t.objectStore('meta'), t.objectStore('entries')); t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = () => bad(t.error); }; });
  const PW = 'correct horse battery', why = async (j: IndexedDbJournalStore, ps: string) => j.get(k(ps)).then(() => 'read', (x: Error) => (/salt was gone/.test(x.message) ? 'salt' : 'other'));
  for (const [name, salt, says] of [['gone', undefined, /Nothing was in its place/], ['junk', 'junk', /kept beside it as "salt\.damaged"/], ['again', 'junk2', /kept beside it as "salt\.damaged\.2"/]] as const) {
    const db = `lost-${name}`; if (name === 'again') { await new IndexedDbJournalStore(db, PW).list(); await at(db, (m) => { m.put('junk1', 'salt'); }); await new IndexedDbJournalStore(db, PW).list(); }
    await new IndexedDbJournalStore(db, PW).create(entry('old')); await at(db, (m) => { m.delete('salt'); if (salt) m.put(salt, 'salt'); }); warns.length = 0; const [t1, t2] = [new IndexedDbJournalStore(db, PW), new IndexedDbJournalStore(db, PW)];
    assert.deepEqual([await why(t1, 'old'), await why(t2, 'old')], ['salt', 'salt'], name); await tick(); assert.equal(warns.length, 1); assert.match(warns[0], says);
    await t1.create(entry('new')); assert.equal(await why(t2, 'new'), 'read'); await at(db, (_, os) => { os.put('damaged', k('new')); }); const t3 = new IndexedDbJournalStore(db, PW); assert.deepEqual([await why(t3, 'old'), await why(t3, 'new'), await why(t1, 'new')], ['salt', 'other', 'other'], name);
    await t3.remove(k('old')); await t3.create(entry('old')); assert.equal(await why(t1, 'old'), 'read'); assert.equal(await why(new IndexedDbJournalStore(db, 'another password'), 'old'), 'other', 'a later one under the same key');
  }
  const db = 'lost-abort'; await new IndexedDbJournalStore(db, PW).create(entry('old')); await at(db, (m) => { m.put('ab'.repeat(31), 'salt'); }); const P = (globalThis as any).IDBObjectStore.prototype, put = P.put; let once = true;
  P.put = function (v: unknown, key: unknown) { const r = put.call(this, v, key); if (once && key === 'salt') { once = false; queueMicrotask(() => this.transaction.abort()); } return r; };
  try { await assert.rejects(new IndexedDbJournalStore(db, PW).create(entry('new')), /could not store its salt/); } finally { P.put = put; } process.off('warning', hear);
  console.log('ok I671: entries whose salt was gone are told so in every tab and after a reload, later ones are not; the warning names what is kept; no key is made from a damaged salt');
}
