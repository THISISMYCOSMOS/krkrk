// start/autofile.ts and keepBackup() (I90-I93): the backup file that is written by itself, over a fake file system, the fake
// world of start.fixture.ts and the real vault, guard and portable. The browser's own files: test/autofile.browser.ts.
//   node test/autofile.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, type StartEnvironment } from '../start/index.ts';
import { autoFile, type AutoRecord, type AutoStore, type FileHandleLike } from '../start/autofile.ts';
import { MemoryJournalStore } from '../src/browser.ts';
import { nodeLiveness } from '../src/index.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { ADDR, PSID, PW, memoryWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type Hooks, type WorldIo } from './start.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`);
const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };
/** A file as the browser gives it: what is written appears at close(), all of it or nothing. */
class Disk { text = ''; gone = false; writes: string[] = []; permission = 'granted'; onAsk = 'granted'; asked = 0; dieAtClose = false; full = false; delay = 0; hang = false;
  handle(): FileHandleLike { const d = this; return {
    async getFile() { if (d.gone) throw Object.assign(new Error('gone'), { name: 'NotFoundError' }); const t = d.text; return { size: t.length, text: async () => t }; },
    async createWritable() { if (d.hang) await new Promise(() => {}); let next = ''; return { async write(x) { if (d.full) throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); next += String(x); }, async close() { if (d.delay) await new Promise((r) => setTimeout(r, d.delay)); if (d.dieAtClose) throw new Error('the page died'); d.text = next; d.gone = false; d.writes.push(next); } }; },
    queryPermission: async () => d.permission, async requestPermission() { d.asked++; return d.permission = d.onAsk; } }; } }
const memStore = (): AutoStore & { at: AutoRecord | null } => ({ at: null, async get() { return this.at; }, async set(r, was) { if (was !== undefined && this.at?.id !== was) return false; this.at = r; return true; } });

function device(io: WorldIo, name: string) {
  const db = new MemoryLevel<string, string>(), journal = new MemoryJournalStore(), locks = isolatedLocks(), store = memStore();
  const picks: (Disk | Error | null)[] = []; let asked = 0;
  return { store, picks, asked: () => asked, async open(hooks: Hooks = {}, extra: Partial<StartEnvironment> = {}, able = true) {
    hooks.nextState ??= (c: any) => ({ ...c, votes: c.votes + 1, at: `${c.at ?? ''}${name}` });
    const notices: (string | null)[] = [], texts: string[] = [];
    const s = await startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'unit', indexerUri: 'http://indexer.test/', lang: 'en', onBackup: (a) => { notices.push(a?.code ?? null); if (a) texts.push(a.text); } },
      { journal, liveness: nodeLiveness(), locks, levelFactory: () => db as any, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks) as any, find: fakeFind({ n: 0 }, { tag: 'schnorr', value: Buffer.from(name.padEnd(32, '.')).toString('hex') }),
        autoFile: autoFile(store, able ? async () => { asked++; const d = picks.shift(); if (!d) throw Object.assign(new Error('closed'), { name: 'AbortError' }); if (d instanceof Error) throw d; d.text = ''; return d.handle(); } : undefined),
        timing: { waitMs: 3_000, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 }, ...extra });
    return Object.assign(s, { notices, texts });
  } };
}
type S = Awaited<ReturnType<ReturnType<typeof device>['open']>>;
const settled = async (s: S) => { for (let i = 0, n = -1; i < 60; i++) { await new Promise((r) => setTimeout(r, 10)); if (n === s.notices.length && i > 8) break; n = s.notices.length; } return s.notices; };
const state = (s: S) => s.vault.forContract(ADDR).get(PSID) as Promise<any>;
const begin = async (s: S) => { const j = await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); assert.ok(j.ok); return (j as any).contract.callTx; };
const again = async (s: S) => { const j = await s.join(SPEC); assert.ok(j.ok, JSON.stringify(j)); return (j as any).contract.callTx; };

const io = memoryWorld(), A = device(io, 'A'), disk = new Disk(); let code = '';
{
  const a = await A.open();
  assert.equal(await a.autoBackup(), 'off'); assert.equal((await a.keepBackup()).advice.code, 'state-missing'); assert.equal(A.asked(), 0, 'nothing stored: no file window');
  const call = await begin(a);
  assert.equal((await a.keepBackup()).advice.code, 'auto-backup-off', 'the window was closed'); assert.equal(await a.autoBackup(), 'off');
  A.picks.push(disk); const k = await a.keepBackup(); assert.ok(k.ok, k.advice.text); if (k.ok) code = k.code; assert.equal(k.advice.code, 'auto-backup-on'); assert.equal(await a.autoBackup(), 'on');
  assert.equal((await settled(a)).at(-1), null); const n = disk.writes.length;
  assert.ok((await call.vote('yes')).ok); await settled(a);
  assert.equal(a.notices.at(-1), null, 'never told that the file is behind'); assert.ok(disk.writes.length > n);
  const B = device(io, 'B'), b = await B.open(); const r = await b.restoreBackup(disk.text, code); assert.ok(r.ok, r.advice.text); assert.deepEqual(await state(b), await state(a)); b.stop();
  assert.equal(A.asked(), 2, 'asked once more only by the press'); a.stop();
  ok('I90: keepBackup(): nothing stored -> no window; closed window -> off; a file -> written at once and after each change, no notice; another device restores the newest state from it with the same code');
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
  disk.onAsk = 'denied'; assert.equal((await a.keepBackup()).advice.code, 'auto-backup-paused'); disk.onAsk = 'granted'; disk.permission = 'prompt';
  assert.ok((await a.keepBackup()).ok); assert.equal(A.asked(), 2, 'the same file, no window'); assert.equal((await settled(a)).at(-1), null); assert.ok(disk.writes.length > n);
  a.stop(); ok('I93: without the permission nothing is written and no call waits; auto-backup-paused; the button asks for it and writes the same file');
}
{ // the permission taken away between the look and the write: write() asks for itself
  const st = memStore(), d = new Disk(), f = autoFile(st, async () => d.handle()); assert.equal(await f.choose('x.cgbackup'), 'empty'); assert.equal(await f.write('one'), true);
  for (const p of ['prompt', 'denied']) { d.permission = p; assert.equal(await f.write('two'), false); } assert.deepEqual([d.text, d.writes.length, d.asked], ['one', 1, 0]);
  d.permission = 'granted'; assert.equal(await f.write('two'), true); assert.equal(d.text, 'two');
  ok('I93: a permission taken away just before a write: that write does not happen and nothing is asked');
}
{ // another device's file
  const theirs = '{"format":"call-guard-backup", of another device'; disk.text = theirs; const a = await A.open(); const call = await again(a);
  assert.equal((await settled(a)).at(-1), 'auto-backup-other'); assert.ok((await call.vote('q')).ok); await settled(a); assert.equal(disk.text, theirs);
  assert.equal((await a.keepBackup()).advice.code, 'auto-backup-other', 'window closed: still so');
  const own = new Disk(); A.picks.push(own); assert.ok((await a.keepBackup()).ok); assert.equal(disk.text, theirs); assert.ok(own.text); assert.equal((await settled(a)).at(-1), null);
  // two tabs of this device are not two devices
  const from = a.notices.length; const b = await A.open(); const c2 = await again(b); assert.ok((await c2.vote('r')).ok); await settled(b); assert.equal(await a.autoBackup(), 'on'); assert.ok((await (await again(a)).vote('s')).ok); await settled(a); await settled(b);
  assert.ok(![...a.notices.slice(from), ...b.notices].includes('auto-backup-other'));
  // a page that dies while the file is put in place: known on the next start, whichever text it holds
  own.dieAtClose = true; assert.ok((await (await again(a)).vote('t')).ok); await settled(a); assert.ok((await (await again(a)).vote('u')).ok); await settled(a); assert.equal(a.notices.at(-1), 'backup-stale'); assert.equal(await b.autoBackup(), 'on'); own.dieAtClose = false;
  a.stop(); b.stop(); const d = await A.open(); await settled(d); assert.equal(d.notices.at(-1) ?? null, null); assert.ok(own.writes.length > 1);
  // emptied or removed: written again
  for (const how of ['', 'gone'] as const) { if (how) own.gone = true; else own.text = ''; d.vault.forContract(ADDR); assert.equal(await d.autoBackup(), 'empty'); d.recover(); assert.ok((await (await again(d)).vote('v')).ok); await settled(d); assert.equal(await d.autoBackup(), 'on'); }
  own.full = true; assert.ok((await (await again(d)).vote('w')).ok, 'a file that cannot be written never fails a call'); assert.equal((await settled(d)).at(-1), 'backup-stale'); own.full = false;
  const last = own.text; assert.equal((await d.stopKeepingBackup()).code, 'auto-backup-off'); assert.ok((await (await again(d)).vote('y')).ok); assert.equal((await settled(d)).at(-1), 'backup-stale'); assert.equal(own.text, last); assert.equal(await d.autoBackup(), 'off'); d.stop();
  ok('I92: a file this device did not write last is left as it is (auto-backup-other, a new file by the button); two tabs, a cut while writing, a removed file and a full disk are not taken for that, and never fail a call; off -> the usual notice');
}
{
  const s = await device(memoryWorld(), 'N').open({}, {}, false); assert.equal(await s.autoBackup(), 'unavailable'); assert.equal((await s.keepBackup()).advice.code, 'auto-backup-unavailable');
  Object.defineProperty(globalThis, 'navigator', { value: { storage: { persist: async () => false, persisted: async () => false } }, configurable: true });
  await begin(s); assert.equal((await settled(s)).at(-1), 'backup-missing'); assert.match(s.texts.at(-1)!, /may clear the saved data/);
  Object.defineProperty(globalThis, 'navigator', { value: { storage: { persisted: async () => true } }, configurable: true }); await s.vault.forContract(ADDR).get(PSID); assert.ok((await (await again(s)).vote('z')).ok); await settled(s); assert.doesNotMatch(s.texts.at(-1)!, /may clear/); s.stop();
  ok('no file window (Firefox, Safari): auto-backup-unavailable and the usual notice; it says so when the browser did not promise to keep the data');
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
  const w = memoryWorld(), D = device(w, 'M'), file = new Disk(), hooks: Hooks = {}, s = await D.open(hooks, { timing: T }), one = await begin(s);
  const two = ((await s.joinAsNew({ ...SPEC, privateStateId: 'second' }, { votes: 0, secret: 'two' })) as any).contract.callTx;
  D.picks.push(file); const k = await s.keepBackup(); assert.ok(k.ok); await settled(s); edit(w, (x) => { x.landOnSubmit = false; });
  const elsewhere = async (text: string, id: string) => { edit(w, (x) => { x.landed[id] = 5; }); const c = await device(w, 'M2').open(); assert.ok((await c.restoreBackup(text, (k as any).code)).ok); await c.recover(); const v = (await state(c)).votes; c.stop(); return v; };
  let fail!: (e: Error) => void; hooks.prove = new Promise((_, no) => { fail = no; }); hooks.prove.catch(() => {}); const waiting = two.vote('b'); await new Promise((r) => setTimeout(r, 50)); hooks.prove = undefined;
  let id = ''; hooks.afterSubmit = (x) => { id = x; }; let atGo = ''; hooks.beforeSubmit = () => { atGo = file.text; };
  assert.ok(!(await one.vote('a')).ok); assert.equal(await elsewhere(atGo, id), 1, 'in the file at the hand-over');
  fail(new Error('down')); await waiting; s.stop();
  // and a file that could not be written at the hand-over is made up for, or it is said
  const w2 = memoryWorld(), f2 = new Disk(), V = device(w2, 'V'), t = await V.open({}, { timing: T }), call = await begin(t); V.picks.push(f2); assert.ok((await t.keepBackup()).ok); await settled(t);
  edit(w2, (x) => { x.landOnSubmit = false; }); f2.full = true; assert.ok(!(await call.vote('a')).ok); assert.equal((await t.guard.pending()).entries.length, 1);
  assert.equal((await settled(t)).at(-1), 'backup-stale', 'the stored state did not change, the open request is what the file lacks'); f2.full = false; assert.ok(!(await call.vote('b')).ok); assert.equal((await settled(t)).at(-1), null); t.stop();
  ok('I91: a request goes while another is being proved: it is in the file all the same; a hand-over the file missed is said');
}
{ // S1, S2, S3, N1
  const D = device(memoryWorld(), 'Q'), file = new Disk(), s = await D.open({}, { timing: T }), call = await begin(s); D.picks.push(Object.assign(new Error('no gesture'), { name: 'SecurityError' })); const no = await s.keepBackup(); assert.equal(no.advice.code, 'auto-backup-off'); assert.match(no.advice.text, /once more/);
  for (const at of [0, 5, 15, 30, 60]) {
    D.picks.push(file); assert.ok((await s.keepBackup()).ok); await settled(s); file.delay = 20; const p = call.vote('a'); await new Promise((r) => setTimeout(r, at)); assert.equal((await s.stopKeepingBackup()).code, 'auto-backup-off'); await p; await settled(s); file.delay = 0;
    assert.equal(await s.autoBackup(), 'off', `off ${at} ms into a call stays off`); const n = file.writes.length; assert.ok((await call.vote('b')).ok); await settled(s); assert.equal(file.writes.length, n);
  }
  D.picks.push(file); assert.ok((await s.keepBackup()).ok); await settled(s); file.hang = true; assert.ok((await call.vote('c')).ok); await until(() => s.notices.at(-1) === 'backup-stale', 'a file that never answers is said'); assert.equal((await s.keepBackup()).advice.code, 'backup-failed'); s.stop();
  const bad = device(memoryWorld(), 'R'); bad.store.get = async () => { throw new Error('unreadable'); }; const b = await bad.open({}, { timing: T }); await begin(b); assert.equal((await settled(b)).at(-1), 'backup-missing'); b.stop();
  ok('off during a write stays off; a file that never answers is told and holds nothing up; an unreadable record of the choice does not silence the usual notice; a press the browser no longer counts asks for another');
}
{ // the narrow moments, on the file alone: between looking and writing
  const d = new Disk(), store = memStore(), f = autoFile(store, async () => d.handle()); assert.equal(await f.choose('x'), 'empty'); assert.equal(await f.write('one'), true); assert.equal(await f.state(), 'on');
  d.text = 'of another device'; assert.equal(await f.write('two'), false); assert.equal(d.text, 'of another device'); d.text = 'one';
  const h = store.at!.handle, get = h.getFile.bind(h); let go!: () => void; const gate = new Promise<void>((r) => { go = r; }); h.getFile = async () => { await gate; return get(); };
  const w = f.write('three'); await new Promise((r) => setTimeout(r, 5)); await f.off(); go(); assert.equal(await w, false); assert.equal(await f.state(), 'off'); assert.equal(d.text, 'one');
  ok('I92: another device writes, or the person switches it off, between the look and the write: nothing is written, and it stays off');
}
{ // I265: the synchronising program brings another device's file while ours is being written beside it, and right after ours took its place
  for (const when of ['before', 'after'] as const) {
    const d = new Disk(), f = autoFile(memStore(), async () => { const h = d.handle(), make = h.createWritable.bind(h); let armed = false; h.createWritable = async () => { const w = await make(); return { ...w, write: async (x: unknown) => { await w.write(x); if (armed && when === 'before') d.text = 'of another device'; }, close: async () => { await w.close(); if (armed && when === 'after') d.text = 'of another device'; armed = true; } }; }; return h; });
    await f.choose('x'); assert.equal(await f.write('one'), true); assert.equal(await f.write('two'), false, `${when}: said to be written`); assert.equal(d.text, 'of another device', 'written over'); assert.equal(d.writes.length, when === 'before' ? 1 : 2); assert.equal(await f.state(), 'other', 'and the person hears it');
  }
  ok("I265: another device's file that comes while this one writes is left there, and a file that was replaced right after is not counted as written");
}
{ // a value that comes back (off, on, off) has the hash the file already held
  const w = memoryWorld(), D = device(w, 'T'), file = new Disk(), hooks: Hooks = { nextState: (c: any) => ({ ...c, on: !c.on }) }, s = await D.open(hooks, { timing: { ...T, fileMs: 100_000 } }), call = await begin(s); assert.ok((await call.vote('0')).ok); assert.ok((await call.vote('0')).ok);
  D.picks.push(file); const k = await s.keepBackup(); assert.ok(k.ok); await settled(s); const byHand = await s.makeBackup(); assert.ok(byHand.ok);
  assert.ok((await call.vote('1')).ok); assert.equal((await settled(s)).at(-1), null); file.full = true; assert.ok((await call.vote('2')).ok); assert.equal((await settled(s)).at(-1), 'backup-stale', 'the same hash as in the file, two calls later');
  s.stop(); const again2 = await D.open(hooks, { timing: { ...T, fileMs: 40 } }); await until(() => again2.notices.at(-1) === 'backup-stale', 'the first look could not write'); file.full = false; await until(async () => { const c = await device(w, 'T2').open(); const ok = (await c.restoreBackup(file.text, (k as any).code)).ok && (await state(c)).on === (await state(again2)).on; c.stop(); return ok; }, 'written again by itself'); again2.stop();
  // the same for a file made by hand
  const H = device(memoryWorld(), 'H'), h = await H.open({ nextState: (c: any) => ({ ...c, on: !c.on }) }), hc = await begin(h); assert.ok((await hc.vote('0')).ok); assert.ok((await hc.vote('0')).ok); assert.ok((await h.makeBackup()).ok); assert.equal((await settled(h)).at(-1), null);
  assert.ok((await hc.vote('1')).ok); await settled(h); assert.ok((await hc.vote('2')).ok); assert.equal((await settled(h)).at(-1), 'backup-stale'); h.stop();
  ok('I90: a value that comes back is not taken for the one in the file; a file that could not be written is tried again by itself');
}
process.exit(0);
