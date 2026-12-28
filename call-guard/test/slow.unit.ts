// A device that is slow, with the time limits the package is shipped with (I296): what the device itself works at is not the silence of somebody else. On the clock of virtual-clock.ts: every step of
// WebCrypto takes so many ms, and nothing here waits. The whole table on such a device: SLOW=<ms> node test/situations.unit.ts (and .more, .node).
import { elapsed, slow } from './virtual-clock.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { folderStore } from '../start/files.ts';
import { Paper, Person, SPEC, fresh, said, type Call } from './backup-first.fixture.ts';
import { Device, SPEC as DEPLOY, memoryWorld, sent } from './deploy.fixture.ts';

Device.asShipped = true;
const ok = (m: string) => console.log(`ok ${m}`), FILE_MS = 10_000;
/** A person with the backup set up who has so many contracts on this device. */
async function world(contracts: number, o: { paper?: Paper; opts?: object } = {}) {
  const io = memoryWorld(), p = new Person(io), d = new Device(io), s = await p.open(d, o as any); await p.ready(s); const call: Call = await fresh(s);
  for (let i = 1; i <= contracts; i++) await s.vault.forContract(i.toString(16).padStart(2, '0').repeat(32)).set(SPEC.privateStateId!, { votes: i });
  return { io, p, d, s, call };
}
const took = async <T>(f: () => Promise<T>): Promise<[T, number]> => { const t = elapsed(), r = await f(); return [r, Math.round(elapsed() - t)]; };

const dir = mkdtempSync(path.join(tmpdir(), 'call-guard-slow-'));
for (const where of ['store', 'folder', 'backupDir'] as const) for (const [ms, contracts] of [[20, 0], [5, 100]] as const) {
  const { p, s, call } = await world(contracts, where === 'folder' ? { paper: new Paper() } : where === 'backupDir' ? { opts: { opts: { backupStore: folderStore(mkdtempSync(path.join(dir, 'b-'))) } } } : {}); slow({ ms });
  for (const word of ['a', 'b']) { const [r, t] = await took(() => call.vote(word)); assert.equal(said(r), 'ok', `${where}, ${contracts} contracts, ${ms} ms a step: pressed, and after ${t} ms ${said(r)}`); }
  const [dep, t] = await took(() => s.deploy(DEPLOY)); assert.ok(dep.ok, `${where}, deploy after ${t} ms: ${(dep as any).advice?.code}`); if (where !== 'backupDir') await p.allHeld(); slow(); s.stop();
}
rmSync(dir, { recursive: true, force: true }); ok('I296: an envelope that this device needs more than fileMs to make is waited for: the request goes with it, in the store, in a folder the person picked and in the folder of a Node app');
{ // the backups go into a folder, and the store they went to before says nothing: its silence is not the folder's (I270)
  const paper = new Paper(), io = memoryWorld(), p = new Person(io), d = new Device(io), s = await p.open(d, { paper, opts: { backupStore: p.shelf.for(d.life) } }); await p.ready(s, { with: 'store' }); const call = await fresh(s);
  for (let i = 1; i <= 100; i++) await s.vault.forContract(i.toString(16).padStart(2, '0').repeat(32)).set(SPEC.privateStateId!, { votes: i });
  p.shelf.mode = 'silent'; const w = await s.setUpBackup({ with: 'window' }); assert.ok(w.ok, w.advice.text); slow({ ms: 5 });
  for (const word of ['a', 'b']) { const [r, t] = await took(() => call.vote(word)); assert.equal(said(r), 'ok', `the old store is silent: pressed, and after ${t} ms ${said(r)}`); } assert.equal(await p.allHeld(), 2); slow(); s.stop();
}
ok('I296: a folder that answers is waited for, whatever another place says');
for (const where of ['store', 'folder'] as const) { // the work of this device is no excuse for a place that says nothing: given up on after fileMs of silence, and told as ever
  const paper = new Paper(), { io, p, s, call } = await world(40, where === 'folder' ? { paper } : {}); slow({ ms: 5 }); const [r, quick] = await took(() => call.vote('a')); assert.equal(said(r), 'ok');
  p.shelf.mode = 'silent'; paper.broken = 'hangs'; const n = sent(io).length, [no, t] = await took(() => call.vote('b')); assert.equal(said(no), 'not-sent backup-first again'); assert.equal(typeof no.setUp, 'function'); assert.equal(sent(io).length, n);
  assert.ok(t < quick + 2 * FILE_MS, `${t} ms with a silent ${where}, ${quick} ms with one that answers`); p.shelf.mode = 'up'; paper.broken = undefined; assert.equal(said(await call.vote('b')), 'ok'); await p.allHeld(); slow(); s.stop();
}
{ // several answers for one envelope, each in time and together not: one limit for all of them
  const io = memoryWorld(), p = new Person(io), s = await p.open(new Device(io)); await p.ready(s); p.shelf.slowMs = 0.6 * FILE_MS; const call = await fresh(s), n = sent(io).length, [no, t] = await took(() => call.vote('a')); assert.equal(said(no), 'not-sent backup-first again', `after ${t} ms`); assert.ok(t < 2 * FILE_MS, `${t} ms`); assert.equal(sent(io).length, n);
  p.shelf.slowMs = 0; assert.equal(said(await call.vote('a')), 'ok'); await p.allHeld(); s.stop();
}
{ // nor is a step of this device that never ends: nobody waits for it forever
  const { io, p, s, call } = await world(3); assert.equal(said(await call.vote('a')), 'ok'); slow({ ms: 5 }); const c = globalThis.crypto.subtle as any, was = c.encrypt, n = sent(io).length; let hung = 0; Object.defineProperty(c, 'encrypt', { configurable: true, value: (...a: any[]) => (new Error().stack!.includes('portable/official') ? (hung++, new Promise(() => {})) : was(...a)) }); // (only the envelope is made there)
  const [no, t] = await took(() => call.vote('b')); assert.equal(said(no), 'not-sent backup-first again'); assert.ok(hung > 0 && t < 2 * 12 * FILE_MS, `${hung} hung, ${t} ms`); assert.equal(sent(io).length, n); Object.defineProperty(c, 'encrypt', { configurable: true, value: was }); slow(); await p.allHeld(); s.stop();
}
for (const how of ['gone', 'other', 'down'] as const) { // the end of a program: what was told last cannot be taken out of the envelope any more (nothing of this device is there, another one goes on, no write is taken), and every question is answered at once
  const io = memoryWorld(), p = new Person(io), s = await p.open(new Device(io)), code = await p.ready(s), call = await fresh(s); p.shelf.during = undefined; assert.equal(said(await call.vote('a')), 'ok');
  if (how === 'gone') p.shelf.data.clear(); else if (how === 'down') p.shelf.mode = 'error'; else { const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); b.stop(); }
  const [, t] = await took(() => Promise.race([s.close(), new Promise((_, no) => setTimeout(() => no(new Error(`${how}: close() has not ended after ten times fileMs`)), 10 * FILE_MS))])); assert.ok(t < (how === 'down' ? 1.5 : 0.5) * FILE_MS, `${how}: close() took ${t} ms`);
}
{ // no envelope can be made at all (the network is away, and the last thing said is not in the store yet): trying the place again and again helps nothing
  const io = memoryWorld(), p = new Person(io), s = await p.open(new Device(io)); await p.ready(s); const call = await fresh(s); assert.equal(said(await call.vote('a')), 'ok'); io.write({ ...io.read(), offline: true });
  const [, t] = await took(() => s.close()); assert.ok(t < 0.5 * FILE_MS, `no envelope can be made: close() took ${t} ms`);
}
ok('I206: close() ends within fileMs also where nothing can be written any more, and at once where another device goes on or no envelope can be made');
ok('I296: a store or a folder that says nothing is still given up on after fileMs beside the work of this device, and the next press goes; a step of the device that never ends holds nobody forever');
