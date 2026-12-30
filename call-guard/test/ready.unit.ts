// I256: "the backup is ready" is said after one write that was read back, not after a look at an empty place: a store that takes nothing (measured with one that answered
// every write with 500: docs/fixes/y-real.md 6), that loses or changes what it was given, a file on a disk that takes nothing.      node test/ready.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { storeFile } from '../start/place.ts';
import path from 'node:path';
import type { BackupStore } from '../start/index.ts';
import { Device, Paper, Person, QUICK, fresh, plain, said, type Page } from './backup-first.fixture.ts';
import { memoryWorld } from './deploy.fixture.ts';
import { CODE, openNode } from './node.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`), READY = /is ready|준비됐/;
const world = () => { const io = memoryWorld(); return { io, p: new Person(io), d: new Device(io) }; };
/** What a store does wrong, over one that does it right. */
const WRONG: Record<string, (s: BackupStore) => BackupStore> = {
  'refuses every write': (s) => ({ ...s, put: async () => { throw new Error('backup store: 500'); } }),
  'never answers a write': (s) => ({ ...s, put: () => new Promise(() => {}) }),
  'says yes and keeps nothing': (s) => ({ ...s, put: async () => ({ ok: true, version: '1' }) }),
  'always says that another one was first': (s) => ({ ...s, put: async () => ({ ok: false, conflict: true }) }),
  'gives back another text (a JSON column)': (s) => ({ ...s, get: async (id) => { const x = await s.get(id); return x && { ...x, text: JSON.stringify(JSON.parse(x.text), null, 1) }; } }),
};
const red: string[] = [], look = (name: string, x: boolean, why: string) => { if (!x) red.push(`${name}: ${why}`); };

for (const [name, wrong] of Object.entries(WRONG)) for (const kept of [false, true]) { // something is stored here already, or nothing
  const { p, d } = world(); let broken = true; const right = p.shelf.for(d.life), bad = wrong(right), at = `${name}${kept ? ', something stored' : ''}`;
  const store: BackupStore = { get: (...x) => (broken ? bad : right).get(...x), put: (...x) => (broken ? bad : right).put(...x), delete: (...x) => right.delete!(...x) };
  const s = await p.open(d, { more: QUICK, opts: { backupStore: store } }); let call = kept ? await fresh(s) : undefined;
  const r = await s.setUpBackup(); look(at, !r.ok, `setUpBackup() said "${r.advice.text}"`); if (r.ok) { s.stop(); continue; }
  assert.ok(!READY.test(r.advice.text), r.advice.text); assert.ok(['backup-store-unreachable', 'app-config'].includes(r.advice.code), r.advice.code); look(at, r.error !== undefined, 'the app is not told why');
  call ??= await fresh(s); assert.equal(said(await call.vote('a')).split(' ')[0], 'not-sent'); assert.equal(p.went.length, 0);
  broken = false; s.stop(); const s2 = await p.open(await d.died(), { opts: { backupStore: p.shelf.for() } }); await p.ready(s2); s2.stop(); // the store works again, or is another one
}
if (process.env.STRICT !== '0') assert.deepEqual(red, []); else console.log(red.join('\n'));
ok(`a store that ${Object.keys(WRONG).join(', or ')}: no backup is ready, the app hears why, and no request goes; when it works, the same button makes it ready`);

for (const canDelete of [true, false]) { // what the try leaves behind: nothing that anybody could take for a backup
  const { io, p, d } = world(); p.shelf.canDelete = canDelete; const s = await p.open(d), code = await p.ready(s); assert.equal(p.shelf.data.size, canDelete ? 0 : 1);
  const b = await p.open(new Device(io)), r = await b.restoreBackup(null, code); assert.equal(r.advice.code, 'backup-not-found', r.advice.text); b.stop();
  const n = p.shelf.tries; assert.ok(n > 0); assert.equal(p.shelf.puts.length, 0); assert.ok((await s.setUpBackup()).ok, 'pressed again'); assert.ok(p.shelf.tries > n); const call = await fresh(s); assert.equal(said(await call.vote('a')), 'ok'); await p.allHeld(); s.stop();
  const c = await p.open(new Device(io)); assert.equal((await c.restoreBackup(null, code)).advice.code, 'restored'); c.stop();
}
ok('the try is written at a place of its own and taken away: a new device with the code finds no backup there until there is one');

{ // the file that the browser writes
  const { p, d } = world(), paper = new Paper(), s = await p.open(d, { paper, more: QUICK }); paper.broken = 'write';
  const r = await s.setUpBackup(); assert.ok(!r.ok, `a file that cannot be written: "${r.advice.text}"`); assert.ok(!READY.test(r.advice.text)); assert.equal(paper.picked, 1);
  paper.broken = 'loses'; const q = await s.setUpBackup(); assert.ok(!q.ok, 'a file that does not hold what was written'); assert.equal(paper.picked, 2, 'another file can be chosen');
  paper.broken = undefined; await p.ready(s); assert.equal(paper.picked, 3); assert.equal(paper.text, '', 'the try is not left in it'); const call = await fresh(s); assert.equal(said(await call.vote('a')), 'ok'); await p.allHeld(); s.stop();
  const w = world(), full = new Paper(), t = await w.p.open(w.d, { paper: full, more: QUICK }); await fresh(t); full.broken = 'loses'; const x = await t.setUpBackup(); assert.ok(!x.ok, 'with something stored'); full.broken = undefined; assert.ok((await t.setUpBackup()).ok); assert.ok(full.text.length > 500); t.stop();
  ok('a backup file: written, read back and emptied before it is called ready; one that takes nothing is let go, and the next press asks for another one');
}
{ // a file that is written just when the button gives up on it: it is the place of the backups then, or the store is, and a request is in the one that is
  let kept = 0, left = 0;
  for (let i = 0; i < 24; i++) {
    const { p, d } = world(), paper = new Paper(), held: Promise<boolean>[] = [], hooks = { beforeSubmit: () => { const tx = d.life.handing; held.push(Promise.all([p.holds(p.shelf.text, tx), p.holds(paper.text, tx)]).then(([a, b]) => a || b)); } };
    const s = await p.open(d, { hooks, more: { timing: { fileMs: 150, laterMs: 150 }, autoFile: paper.file(d.life) } }); await p.ready(s); const call = await fresh(s); assert.equal(said(await call.vote('a')), 'ok'); paper.delay = 110 + 4 * i; (await s.setUpBackup({ with: 'window' })).ok ? kept++ : left++;
    const r = await call.vote('b'); assert.ok(said(r) === 'ok' || said(r) === 'ok behind' || /^not-sent/.test(said(r)), said(r)); if (said(r) === 'ok') assert.ok(await held.at(-1), `a request went and is in no backup, and nobody was told (${110 + 4 * i} ms)`); s.stop();
  }
  assert.ok(left > 0, `${kept} ${left}`); ok(`a file that is written as the button gives up on it: chosen ${kept} times, let go ${left} times, and every request was in the backup that counts`);
}
{ // a code that was confirmed, and no place
  const { p, d } = world(); p.shelf.mode = 'error'; const s: Page = await p.open(d, { more: QUICK }), r = await s.setUpBackup(); assert.ok(!r.ok); const code = (await s.vault.record<{ code?: string }>('backup'))!.code!, c = await s.confirmCode(code);
  assert.ok(!READY.test(c.advice.text) && c.advice.code === 'backup-first', `no backup is set up: "${c.advice.text}"`); plain(c.advice.text); s.stop(); ok('a confirmed code is no backup');
}
{ // Node: said at the start, not at the first request
  const tmp = mkdtempSync(path.join(tmpdir(), 'cg-ready-')), warned: string[] = []; process.on('warning', (w: any) => { if (w.code === 'CALL_GUARD_BACKUP') warned.push(w.message); });
  const { p, d } = world(), store = WRONG['refuses every write'](p.shelf.for(d.life)), s = await openNode({ world: path.join(tmp, 'world'), dir: path.join(tmp, 'data') }, { backupStore: store, recoveryCode: CODE }); await new Promise((r) => setTimeout(r, 20));
  assert.equal(warned.length, 1, 'the start of a program warns that its backups cannot be written'); await s.close(); rmSync(tmp, { recursive: true, force: true }); ok('Node: a backup place that takes nothing is told at the start');
}
{ // I701: another device with the same code is at the same place in the same moment: that says nothing against the store
  const world_ = (heeds = true, versions = true) => {
    const data = new Map<string, { text: string; version: string }>(), hold: ((what: string, id: string) => Promise<void> | undefined)[] = []; let n = 0; const wait_ = async (what: string, id: string) => { for (const h of hold) await h(what, id); };
    const store = { get: async (id: string) => { await wait_('get', id); const x = data.get(id); return x ? { ...x } : null; }, put: async (id: string, text: string, o: any) => { await wait_(o?.ifVersion === null ? 'put new' : 'put', id); if (heeds && o?.ifVersion !== undefined && (data.get(id)?.version ?? null) !== o.ifVersion) return { ok: false as const, conflict: true as const }; const version = `v${++n}`; data.set(id, { text, version }); return versions ? { ok: true as const, version } : { ok: true as const }; },
      delete: async (id: string, o: any) => { await wait_('delete', id); if (o?.ifVersion !== undefined && data.get(id)?.version !== o.ifVersion) return { ok: false as const, conflict: true as const }; data.delete(id); } };
    const device = () => { const sent: string[] = []; return storeFile({ store, ms: 5_000, noted: async () => ({ id: 'the place', there: false, sent }), sending: async (h) => { sent.unshift(h); }, there: async () => {}, whose: async () => 'other', late: () => {} }); }; return { data, hold, device };
  };
  for (const versions of [true, false]) for (let i = 0; i < 40; i++) { // two that try it at once, in many orders
    const w = world_(true, versions), a = w.device(), b = w.device(); let k = i; w.hold.push(async () => { for (let j = (k = (k * 7 + 3) % 23); j > 0; j--) await Promise.resolve(); if (k % 3 === 0) await new Promise((r) => setImmediate(r)); });
    const r = await Promise.all([a, b].map((f) => f.tries().then(() => undefined, (e: Error) => e.message))); assert.deepEqual(r, [undefined, undefined], `order ${i}`); assert.ok(!a.unfit() && !b.unfit()); assert.equal(w.data.size, 0, 'both took theirs away');
  }
  { // the place of the backups itself: taken away (forgetBackup() on the other one) between the write and the question
    const w = world_(), a = w.device(); let puts = 0; w.hold.push(async (what, id) => { if (what === 'put new' && ++puts === 2) w.data.delete(id); }); assert.equal(await a.write('the text', 1), true); assert.equal(a.unfit(), undefined); assert.equal(w.data.get('the place')?.text, 'the text'); assert.equal(puts, 3);
  }
  const bad = world_(false).device(); await assert.rejects(bad.tries(), /although ifVersion was null/); assert.ok(bad.unfit(), 'a store that does not compare is still found');
  ok('I701 a store in which another device takes away what was just written is not called unfit; one that does not compare versions is');
}
process.exit(0);
