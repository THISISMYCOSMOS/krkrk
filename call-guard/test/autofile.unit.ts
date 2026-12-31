// start/autofile.ts and setUpBackup({ with: 'window' }) (I90-I93): the file of one device that is written by itself into the folder the person picked, over a fake folder, the fake
// world of start.fixture.ts and the real vault, guard and portable. Several devices in one folder: test/folder.unit.ts. The browser's own folders: test/autofile.browser.ts.
//   node test/autofile.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, type StartEnvironment } from '../start/index.ts';
import { autoFolder, folderStore, type AutoRecord, type AutoStore } from '../start/autofile.ts';
import { openBox } from '../portable/index.ts';
import { MemoryJournalStore } from '../src/browser.ts';
import { nodeLiveness } from '../src/index.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { Paper } from './backup-first.fixture.ts';
import { ADDR, PSID, PW, memoryWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type Hooks, type WorldIo } from './start.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`);
const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };
const memStore = (): AutoStore & { at: AutoRecord | null } => ({ at: null, async get() { return this.at; }, async set(r) { this.at = r; } });

function device(io: WorldIo, name: string) {
  const db = new MemoryLevel<string, string>(), journal = new MemoryJournalStore(), locks = isolatedLocks(), store = memStore();
  const picks: (Paper | Error | null)[] = []; let asked = 0;
  return { store, picks, asked: () => asked, async open(hooks: Hooks = {}, extra: Partial<StartEnvironment> = {}, able = true) {
    hooks.nextState ??= (c: any) => ({ ...c, votes: c.votes + 1, at: `${c.at ?? ''}${name}` });
    const notices: (string | null)[] = [], texts: string[] = [];
    const s = await startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'unit', indexerUri: 'http://indexer.test/', lang: 'en', onBackup: (a) => { notices.push(a?.code ?? null); if (a) texts.push(a.text); } },
      { journal, liveness: nodeLiveness(), locks, levelFactory: () => db as any, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks) as any, find: fakeFind({ n: 0 }, { tag: 'schnorr', value: Buffer.from(name.padEnd(32, '.')).toString('hex') }),
        autoFile: autoFolder(store, able ? async () => { asked++; const d = picks.shift(); if (!d) throw Object.assign(new Error('closed'), { name: 'AbortError' }); if (d instanceof Error) throw d; return d.handle(); } : undefined),
        timing: { waitMs: 3_000, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }, ...extra });
    return Object.assign(s, { notices, texts });
  } };
}
type S = Awaited<ReturnType<ReturnType<typeof device>['open']>>;
const keep = (s: Pick<S, 'setUpBackup'>) => s.setUpBackup({ with: 'window' });
const settled = async (s: S) => { for (let i = 0, n = -1; i < 60; i++) { await new Promise((r) => setTimeout(r, 10)); if (n === s.notices.length && i > 8) break; n = s.notices.length; } return s.notices; };
const state = (s: S) => s.vault.forContract(ADDR).get(PSID) as Promise<any>;
const begin = async (s: S) => { const j = await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); assert.ok(j.ok); return (j as any).contract.callTx; };
const again = async (s: S) => { const j = await s.join(SPEC); assert.ok(j.ok, JSON.stringify(j)); return (j as any).contract.callTx; };

const io = memoryWorld(), A = device(io, 'A'), disk = new Paper(); let code = '';
{
  const a = await A.open();
  assert.equal(await a.autoBackup(), 'off'); 
  const call = await begin(a);
  assert.equal((await keep(a)).advice.code, 'backup-first', 'the window was closed'); assert.equal(await a.autoBackup(), 'off');
  A.picks.push(disk); const k = await keep(a); assert.ok(k.ok, k.advice.text); if (k.ok) code = k.code; assert.equal(k.advice.code, 'backup-ready'); assert.equal(await a.autoBackup(), 'on');
  assert.equal((await settled(a)).at(-1), null); const n = disk.writes.length;
  assert.ok((await call.vote('yes')).ok); await settled(a);
  assert.equal(a.notices.at(-1), null, 'never told that the file is behind'); assert.ok(disk.writes.length > n);
  const B = device(io, 'B'), b = await B.open(); const r = await b.restoreBackup(disk.text, code); assert.ok(r.ok, r.advice.text); assert.deepEqual(await state(b), await state(a)); b.stop();
  assert.equal(A.asked(), 2, 'asked once more only by the press'); a.stop();
  ok('I90: the folder window: closed -> off; a folder -> a file in it, written at once and after each change, no notice; another device restores the newest state from it with the same code');
}
{ // I91: at the moment of the hand-over the file already holds the open call
  let there = ''; const hooks: Hooks = { beforeSubmit: () => { there = disk.text; } };
  const a = await A.open(hooks); const call = await again(a); const before = disk.text; await settled(a); assert.ok((await call.vote('no')).ok);
  assert.notEqual(there, before); const now = await state(a);
  const C = device(io, 'C'), c = await C.open(); const r = await c.restoreBackup(there, code); assert.ok(r.ok, r.advice.text); assert.equal(await c.recover().then(() => state(c)).then((x) => x.votes), now.votes, 'lost right after the hand-over: another device goes on to the landed state'); c.stop();
  await new Promise((r) => setTimeout(r, 200)); /* (this tab has noted that its result was told, and looks at the file once more: I206) */ disk.delay = 400; const slow = await A.open({}, { timing: { waitMs: 3_000, pollMs: 2, backupMs: 50, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 } }); const t = performance.now(); assert.ok((await (await again(slow)).vote('x')).ok); assert.ok(performance.now() - t < 390, `${performance.now() - t} ms`); await new Promise((r) => setTimeout(r, 900)); disk.delay = 0; assert.equal((await settled(slow)).at(-1) ?? null, null); slow.stop(); a.stop();
  ok('I91: the file holds the call before the wallet has it (restored from it elsewhere, the landed state is reached); a slow disk holds a call up for backupMs at most, and the file follows');
}
{ // permission
  disk.permission = 'prompt'; const a = await A.open(); const call = await again(a); const n = disk.writes.length;
  assert.equal((await settled(a)).at(-1), 'auto-backup-paused'); assert.ok((await call.vote('p')).ok); await settled(a); assert.equal(disk.writes.length, n); assert.equal(disk.asked, 0, 'never asked for without a press');
  disk.onAsk = 'denied'; assert.equal((await keep(a)).advice.code, 'auto-backup-paused'); disk.onAsk = 'granted'; disk.permission = 'prompt';
  assert.ok((await keep(a)).ok); assert.equal(A.asked(), 2, 'the same folder, no window'); assert.equal((await settled(a)).at(-1), null); assert.ok(disk.writes.length > n);
  a.stop(); ok('I93: without the permission nothing is written and no call waits; auto-backup-paused; the button asks for it and writes the same file');
}
{ // the permission taken away between the look and the write
  const d = new Paper(), f = autoFolder(memStore(), async () => d.handle()), o = { by: 'a' }; assert.equal(await f.choose(), 'on'); const at = folderStore(f), one = await at.put('x', 'one', { ifVersion: null, ...o }); assert.ok(one.ok);
  for (const p of ['prompt', 'denied']) { d.permission = p; await assert.rejects(at.put('x', 'two', { ifVersion: one.version, ...o })); assert.equal(await f.state(), 'paused'); } assert.deepEqual([d.text, d.writes.length, d.asked], ['one', 1, 0]);
  d.permission = 'granted'; assert.ok((await at.put('x', 'two', { ifVersion: one.version, ...o })).ok); assert.equal(d.text, 'two');
  ok('I93: a permission taken away just before a write: that write does not happen and nothing is asked');
}
{ // something this device did not write stands under the name of its file (I290)
  const theirs = '{"format":"call-guard-backup", of another device', name = disk.last; disk.text = theirs; const a = await A.open(); const call = await again(a);
  assert.ok((await call.vote('q')).ok); assert.equal((await settled(a)).at(-1) ?? null, null); assert.equal(disk.files.get(name), theirs); assert.notEqual(disk.last, name); assert.equal(disk.files.size, 2); assert.equal(await a.autoBackup(), 'on');
  const own = new Paper(); assert.equal((await a.stopKeepingBackup()).code, 'auto-backup-off'); A.picks.push(own); assert.ok((await keep(a)).ok); assert.equal(disk.files.get(name), theirs); assert.ok(own.text); assert.equal((await settled(a)).at(-1), null);
  // nor one that opens, of another device that has the code (a copy of this profile, say)
  const C = device(io, 'C2'), c = await C.open(), other = new Paper(); assert.ok((await c.restoreBackup(own.text, code)).ok); C.picks.push(other); assert.ok((await keep(c)).ok); c.stop(); const at = own.last, its = other.text; await a.stopKeepingBackup(); own.files.set(at, its); A.picks.push(own); assert.ok((await keep(a)).ok); assert.ok((await (await again(a)).vote('q2')).ok); await settled(a); assert.equal(own.files.get(at), its); assert.notEqual(own.last, at); own.files.delete(at);
  // two tabs of this device are not two devices
  const from = a.notices.length; const b = await A.open(); const c2 = await again(b); assert.ok((await c2.vote('r')).ok); await settled(b); assert.equal(await a.autoBackup(), 'on'); assert.ok((await (await again(a)).vote('s')).ok); await settled(a); await settled(b);
  assert.ok(![...a.notices.slice(from), ...b.notices].includes('changed-elsewhere')); assert.equal(own.files.size, 1);
  // a page that dies while the file is put in place: known on the next start, whichever text it holds
  own.broken = 'dies'; assert.ok((await (await again(a)).vote('t')).ok); await settled(a); assert.ok((await (await again(a)).vote('u')).ok); await settled(a); assert.equal(a.notices.at(-1), 'backup-stale'); assert.equal(await b.autoBackup(), 'on'); own.broken = undefined;
  own.during = () => { throw new Error('the page died'); }; assert.ok((await (await again(a)).vote('u2')).ok); await settled(a); own.during = undefined; // (it is in its place, and nobody heard)
  a.stop(); b.stop(); const d = await A.open(); await settled(d); assert.equal(d.notices.at(-1) ?? null, null); assert.ok(own.writes.length > 1); assert.equal(own.files.size, 1, 'its own, and written over');
  // emptied: written again. I585: not in the folder any more, and no other backup either: the folder is not taken for the one it was, until it is picked again
  for (const how of ['', 'gone'] as const) { if (how) { own.files.clear(); assert.equal(await d.autoBackup(), 'lost'); assert.ok((await (await again(d)).vote('v')).ok); assert.equal((await settled(d)).at(-1), 'auto-backup-lost'); assert.equal(own.files.size, 0); A.picks.push(own); assert.ok((await keep(d)).ok); assert.equal(await d.autoBackup(), 'on'); continue; } own.text = ''; d.vault.forContract(ADDR); assert.equal(await d.autoBackup(), 'empty'); d.recover(); assert.ok((await (await again(d)).vote('v')).ok); await settled(d); assert.equal(await d.autoBackup(), 'on'); }
  own.broken = 'full'; assert.ok((await (await again(d)).vote('w')).ok, 'a file that cannot be written never fails a call'); assert.equal((await settled(d)).at(-1), 'backup-stale'); own.broken = undefined;
  assert.equal((await d.stopKeepingBackup()).code, 'auto-backup-off'); const last = own.text; assert.equal((await openBox(last, code)).payload.writer!.left, true, 'its file says that it is an old one from now on (I295)'); assert.equal(own.files.size, 1); assert.ok((await (await again(d)).vote('y')).ok); assert.equal((await settled(d)).at(-1), 'backup-stale'); assert.equal(own.text, last); assert.equal(await d.autoBackup(), 'off'); d.stop();
  ok('I92, I290: what this device did not write is left as it is, and it writes a file of another name; two tabs, a cut while writing, a removed file and a full disk are not taken for that, and never fail a call; off -> the usual notice');
}
{
  const s = await device(memoryWorld(), 'N').open({}, {}, false); assert.equal(await s.autoBackup(), 'unavailable'); assert.equal((await keep(s)).advice.code, 'auto-backup-unavailable');
  Object.defineProperty(globalThis, 'navigator', { value: { storage: { persist: async () => false, persisted: async () => false } }, configurable: true });
  await begin(s); assert.equal((await settled(s)).at(-1), 'backup-missing'); assert.match(s.texts.at(-1)!, /may clear the saved data/);
  Object.defineProperty(globalThis, 'navigator', { value: { storage: { persisted: async () => true } }, configurable: true }); await s.vault.forContract(ADDR).get(PSID); assert.ok((await (await again(s)).vote('z')).ok); await settled(s); assert.doesNotMatch(s.texts.at(-1)!, /may clear/); s.stop();
  ok('no folder window (Firefox, Safari): auto-backup-unavailable and the usual notice; it says so when the browser did not promise to keep the data');
}
{ // what the wallet or the disk is short of
  const w = memoryWorld(); const hooks: Hooks = {}; const s = await device(w, 'F').open(hooks); const call = await begin(s);
  for (const [e, c] of [[new Error('insufficient dust to pay the fee'), 'not-enough-funds'], [Object.assign(new Error('x'), { name: '(FiberFailure) Wallet.InsufficientFunds' }), 'not-enough-funds'], [Object.assign(new Error('Insufficient Funds: could not balance dust'), { code: 'InternalError', type: 'DAppConnectorAPIError' }), 'not-enough-funds'], [Object.assign(new Error('x'), { name: 'QuotaExceededError' }), 'storage-full']] as const) {
    hooks.balance = Promise.reject(e); hooks.balance.catch(() => {}); const r = await call.vote('a'); assert.deepEqual([r.ok, r.status, r.advice?.code, r.sendAgain], [false, 'not-sent', c, true]); assert.match(r.advice.text, /not sent/);
  }
  hooks.balance = undefined; assert.ok((await call.vote('a')).ok); s.stop();
  ok('too little DUST or token, no space left: not sent, one sentence each, and the next press goes');
}
// ---- found by the review of 2c323e1 (Fable, 12-24)
const T = { waitMs: 300, pollMs: 2, backupMs: 200, fileMs: 150, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 };
const until = async (f: () => boolean | Promise<boolean>, what: string) => { for (let i = 0; i < 300; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error(what); };
{ // M1: a request of one private state goes while another one is still being proved
  const w = memoryWorld(), D = device(w, 'M'), file = new Paper(), hooks: Hooks = {}, s = await D.open(hooks, { timing: T }), one = await begin(s);
  const two = ((await s.joinAsNew({ ...SPEC, privateStateId: 'second' }, { votes: 0, secret: 'two' })) as any).contract.callTx;
  D.picks.push(file); const k = await keep(s); assert.ok(k.ok); await settled(s); edit(w, (x) => { x.landOnSubmit = false; });
  const elsewhere = async (text: string, id: string) => { edit(w, (x) => { x.landed[id] = 5; }); const c = await device(w, 'M2').open(); assert.ok((await c.restoreBackup(text, (k as any).code)).ok); await c.recover(); const v = (await state(c)).votes; c.stop(); return v; };
  let fail!: (e: Error) => void; hooks.prove = new Promise((_, no) => { fail = no; }); hooks.prove.catch(() => {}); const waiting = two.vote('b'); await new Promise((r) => setTimeout(r, 50)); hooks.prove = undefined;
  let id = ''; hooks.afterSubmit = (x) => { id = x; }; let atGo = ''; hooks.beforeSubmit = () => { atGo = file.text; };
  assert.ok(!(await one.vote('a')).ok); assert.equal(await elsewhere(atGo, id), 1, 'in the file at the hand-over');
  fail(new Error('down')); await waiting; s.stop();
  // and a file that could not be written at the hand-over is made up for, or it is said
  const w2 = memoryWorld(), f2 = new Paper(), V = device(w2, 'V'), t = await V.open({}, { timing: T }), call = await begin(t); V.picks.push(f2); assert.ok((await keep(t)).ok); await settled(t);
  edit(w2, (x) => { x.landOnSubmit = false; }); f2.broken = 'full'; assert.ok(!(await call.vote('a')).ok); assert.equal((await t.guard.pending()).entries.length, 1);
  assert.equal((await settled(t)).at(-1), 'backup-stale', 'the stored state did not change, the open request is what the file lacks'); f2.broken = undefined; assert.ok(!(await call.vote('b')).ok); await until(() => t.notices.at(-1) === null, 'made up for'); t.stop();
  ok('I91: a request goes while another is being proved: it is in the file all the same; a hand-over the file missed is said');
}
{ // S1, S2, S3, N1
  const D = device(memoryWorld(), 'Q'), file = new Paper(), s = await D.open({}, { timing: T }), call = await begin(s); D.picks.push(Object.assign(new Error('no gesture'), { name: 'SecurityError' })); const no = await keep(s); assert.equal(no.advice.code, 'auto-backup-off'); assert.match(no.advice.text, /once more/);
  for (const at of [0, 5, 15, 30, 60]) {
    D.picks.push(file); assert.ok((await keep(s)).ok); await settled(s); file.delay = 20; const p = call.vote('a'); await new Promise((r) => setTimeout(r, at)); assert.equal((await s.stopKeepingBackup()).code, 'auto-backup-off'); await p; await settled(s); file.delay = 0;
    assert.equal(await s.autoBackup(), 'off', `off ${at} ms into a call stays off`); const n = file.writes.length; assert.ok((await call.vote('b')).ok); await settled(s); assert.equal(file.writes.length, n);
  }
  D.picks.push(file); assert.ok((await keep(s)).ok); await settled(s); file.broken = 'hangs'; assert.ok((await call.vote('c')).ok); await until(() => s.notices.at(-1) === 'backup-stale', 'a file that never answers is said'); assert.equal((await keep(s)).advice.code, 'backup-failed'); s.stop();
  const bad = device(memoryWorld(), 'R'); bad.store.get = async () => { throw new Error('unreadable'); }; const b = await bad.open({}, { timing: T }); await begin(b); assert.equal((await settled(b)).at(-1), 'backup-missing'); b.stop();
  const lost = device(memoryWorld(), 'R2'); let l = await lost.open({}, { timing: T }); await begin(l); lost.picks.push(new Paper()); assert.ok((await keep(l)).ok); await settled(l); l.stop(); lost.store.get = bad.store.get; l = await lost.open({}, { timing: T }); assert.ok((await (await again(l)).vote('a')).ok); assert.equal((await settled(l)).at(-1), 'backup-stale', 'the folder is not known any more: said'); l.stop();
  ok('off during a write stays off; a file that never answers is told and holds nothing up; an unreadable record of the choice does not silence the usual notice; a press the browser no longer counts asks for another');
}
{ // the narrow moments, on the folder alone: between looking and writing
  const d = new Paper(), f = autoFolder(memStore(), async () => d.handle()), at = folderStore(f), o = { by: 'a' }; assert.equal(await f.choose(), 'on'); const one = await at.put('x', 'one', { ifVersion: null, ...o }); assert.ok(one.ok);
  d.files.set('x-b.cgbackup', 'of another device'); assert.deepEqual(await at.put('x', 'two', { ifVersion: one.version, ...o }), { ok: false, conflict: true }, 'something new beside it: looked at first'); assert.equal(d.files.get('x-a.cgbackup'), 'one');
  const now = (await at.get('x', o))!; assert.deepEqual([now.text, now.beside], ['one', [{ name: 'x-b.cgbackup', text: 'of another device' }]]); assert.equal(await at.get('x-c', o), null);
  d.during = (name) => { d.files.set(name, 'of a copy of this device'); }; await assert.rejects(at.put('x', 'two', { ifVersion: now.version, ...o }), /does not hold what was written/, 'said to be written'); d.during = undefined; assert.equal(d.files.get('x-a.cgbackup'), 'of a copy of this device');
  const w = at.put('x', 'three', { ifVersion: (await at.get('x', o))!.version, ...o }); await f.off(); assert.notEqual((await w.catch(() => null))?.ok, true); assert.equal(await f.state(), 'off'); assert.equal(d.files.get('x-a.cgbackup'), 'of a copy of this device'); assert.equal(d.files.get('x-b.cgbackup'), 'of another device');
  // two tabs over one record: what the other one chose since is where this one writes
  const st = memStore(), [p1, p2] = [new Paper(), new Paper()], t1 = autoFolder(st, async () => (p1.picked ? p2 : p1).handle()), t2 = autoFolder(st, async () => null as never); p1.picked = 0; await t1.choose(); p1.picked = 1; const in2 = folderStore(t2); assert.equal(await in2.get('x', o), null); await t1.choose(true); assert.ok((await in2.put('x', 'new', { ifVersion: null, ...o })).ok); assert.deepEqual([p1.files.size, p2.files.get('x-a.cgbackup')], [0, 'new']);
  ok('I92, I290: something comes beside it, or in its place, or the person switches it off, between the look and the write: nothing is written over and nothing is said to be written');
}
{ // a value that comes back (off, on, off) has the hash the file already held
  const w = memoryWorld(), D = device(w, 'T'), file = new Paper(), hooks: Hooks = { nextState: (c: any) => ({ ...c, on: !c.on }) }, s = await D.open(hooks, { timing: { ...T, fileMs: 100_000 } }), call = await begin(s); assert.ok((await call.vote('0')).ok); assert.ok((await call.vote('0')).ok);
  D.picks.push(file); const k = await keep(s); assert.ok(k.ok); await settled(s); const byHand = await s.makeBackup(); assert.ok(byHand.ok);
  assert.ok((await call.vote('1')).ok); assert.equal((await settled(s)).at(-1), null); file.broken = 'full'; assert.ok((await call.vote('2')).ok); assert.equal((await settled(s)).at(-1), 'backup-stale', 'the same hash as in the file, two calls later');
  s.stop(); const again2 = await D.open(hooks, { timing: { ...T, fileMs: 40 } }); await until(() => again2.notices.at(-1) === 'backup-stale', 'the first look could not write'); file.broken = undefined; await until(async () => { const c = await device(w, 'T2').open(); const ok = (await c.restoreBackup(file.text, (k as any).code)).ok && (await state(c)).on === (await state(again2)).on; c.stop(); return ok; }, 'written again by itself'); again2.stop();
  // the same for a file made by hand
  const H = device(memoryWorld(), 'H'), h = await H.open({ nextState: (c: any) => ({ ...c, on: !c.on }) }), hc = await begin(h); assert.ok((await hc.vote('0')).ok); assert.ok((await hc.vote('0')).ok); assert.ok((await h.makeBackup()).ok); assert.equal((await settled(h)).at(-1), null);
  assert.ok((await hc.vote('1')).ok); await settled(h); assert.ok((await hc.vote('2')).ok); assert.equal((await settled(h)).at(-1), 'backup-stale'); h.stop();
  ok('I90: a value that comes back is not taken for the one in the file; a file that could not be written is tried again by itself');
}
{ // I857: the page dies between taking away a file of its own (the first try of a folder) and noting that: the folder, empty now, is not one that lost a backup. One that cannot be taken away is still known
  for (const at of ['the record', 'the file'] as const) {
    const p = new Paper(), life = { step: () => {}, live: () => {} } as any, f = p.file(life); assert.equal(await f.choose(), 'on'); await f.write('a-new.cgbackup', 'x'); assert.deepEqual(p.records.get(p)!.wrote, ['a-new.cgbackup']); let dead = false; const die = () => { dead = true; throw new Error('the page died'); };
    if (at === 'the record') life.step = die; else p.files.delete = () => die(); await f.remove('a-new.cgbackup').catch(() => {}); assert.ok(dead); life.step = () => {};
    if (at === 'the record') assert.equal(await p.file().state(), 'on', 'I857'); else { p.files.clear(); assert.equal(await p.file().state(), 'lost', 'I857 it was there, and somebody else took it away'); }
  }
  ok('I857: a page that dies while it takes its own file away does not leave a folder that is said to have lost a backup');
}
process.exit(0);
