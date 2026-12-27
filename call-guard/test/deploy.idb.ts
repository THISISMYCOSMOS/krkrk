// deploy() with the journal the start path makes itself (IndexedDB, here fake-indexeddb): a database of its own, only for an app
// that deploys, sealed.    node test/deploy.idb.ts
import './fast-kdf.ts';
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { Device, PW, SPEC, block, edit, held, memoryWorld } from './deploy.fixture.ts';

const NAME = 'unit-dapp-call-guard@undeployed-deploys', names = async () => (await indexedDB.databases()).map((d) => d.name).sort();
const raw = async (name: string) => {
  const db: IDBDatabase = await new Promise((ok, no) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), out: unknown[] = [name];
  for (const store of db.objectStoreNames) { const os = db.transaction(store).objectStore(store); for (const what of [os.getAllKeys(), os.getAll()]) out.push(await new Promise((ok, no) => { what.onsuccess = () => ok(what.result); what.onerror = () => no(what.error); })); }
  db.close(); return JSON.stringify(out, (_k, v) => (v instanceof Uint8Array || v instanceof ArrayBuffer ? Buffer.from(v as Uint8Array).toString('latin1') : v));
};
const own = { journal: undefined, deployJournal: undefined }; // what a DApp gives: nothing
const io = memoryWorld(), d = new Device(io);
{ // an app that never deploys
  const s = await d.open({}, own); await s.recover(); assert.ok((await s.joinAsNew({ ...SPEC, contractAddress: 'a1'.repeat(32) }, { count: 1 })).ok); assert.ok((await s.makeBackup()).ok); assert.equal(s.deployGuard, undefined);
  assert.ok(!(await names()).includes(NAME), String(await names())); s.stop();
  console.log('ok an app that never deploys: no second database, and deployGuard is undefined');
}
edit(io, (w) => { w.landOnSubmit = false; }); const s = await d.open({}, own), r = await s.deploy(SPEC); assert.ok(!r.ok && r.advice.code === 'checking', r.ok ? '' : String((r.error as any)?.stack)); const [m] = d.made;
const text = await raw(NAME); assert.ok(text.length > 500); for (const secret of [m.key.value, m.state.secret, Buffer.from(m.key.value, 'hex').toString('latin1'), PW]) for (const t of [text, await raw('unit-dapp-call-guard@undeployed-journal')]) assert.ok(!t.includes(secret), 'a secret lies in the database as it is');
assert.ok(s.deployGuard && (await s.deployGuard.pending()).entries.length === 1); assert.equal((await s.guard.pending()).entries.length, 0, 'not in the journal of calls, which older versions read too'); s.stop();
console.log('ok a deployment is journaled in a database of its own, sealed: no signing key and no private state readable in it');
{ // a browser that cannot list its databases, or lists them only with an error
  const real = indexedDB.databases; for (const broken of [undefined, async () => { throw new Error('no'); }]) { (indexedDB as any).databases = broken; const t = await d.open({}, own); assert.deepEqual(t.recovered.map((x) => [x.outcome, x.advice.code]), [['pending', 'checking']]); t.stop(); } (indexedDB as any).databases = real;
  console.log('ok a browser that cannot list its databases: it is opened and read, nothing is missed');
}
{ // the page is opened again: the database is there, so it is looked at
  block(io); const t = await d.open({}, own); assert.deepEqual(t.recovered.map((x) => [x.outcome, x.advice.code, x.deployment?.contractAddress]), [['stored', 'deployed', m.address]]); assert.deepEqual(await held(t, m.address), { key: m.key, state: m.state });
  await t.recovered[0].acknowledge!(); assert.deepEqual(await t.recover(), []); t.stop();
  console.log('ok opened again: found there, told, acknowledged');
}
{ // an app that brings its own journal for calls and none for deployments
  const t = await d.open({}, { deployJournal: undefined }), x = await t.deploy(SPEC); assert.ok(!x.ok); assert.deepEqual([x.status, x.sendAgain, d.made.length], ['not-sent', x.sendAgain, 1]); assert.match(String((x.error as Error).message), /deployJournal/); t.stop();
  console.log('ok StartEnvironment.journal without deployJournal: deploy() is refused before anything is built');
}
console.log('deploy IndexedDB: 5 ok');
