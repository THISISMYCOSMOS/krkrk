// What the machine eye found when two situations met (test/measure/pairs.ts, docs/fixes/j-race.md): a deployment pressed again after a refusal and the device lost right after (I320), a file
// that holds only a refused request (I321), several presses at once of a request whose end nobody had heard (I322), the note of a key on its way that another device cleared (I323), and a disk
// that cannot be read while somebody asks how things stand (I324).      node test/race.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { ACCOUNT, ACTS, FRESH, KEY, OTHER, PayDevice, SPEC, World, block, codeOf, edit, expire, rejected, sentence, until, wait, type Act, type Fault, type Page } from './situations.fixture.ts';
import { NEXT_KEY } from '../start/authority.ts';
import { SAY } from '../start/advice.ts';
import { MemoryJournalStore } from '../src/journal/memory.ts';
import { createGuardCore } from '../src/guard.ts';
import { nodeLiveness } from '../src/lock/owner.ts';
import { toldLog, type ToldRow, type ToldStore } from '../src/told.ts';
import { goLockOf } from '../src/journal.ts';
import { nameOf } from './authority.fixture.ts';
import { DEPLOY } from './situations.fixture.ts';
import { held } from './deploy.fixture.ts';
import { openBox } from '../portable/index.ts';
import { X } from './situations.x.ts';
import { node196 } from './transfer.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const act = (row: string): Act => ACTS.find((a) => a.row === row)!, cell = () => ({ say() {}, also() {}, limit() {}, hits: 0 }) as any;
const begin = async (row: string, o: { settleMs?: number } = {}) => { const x = new X(act(row), cell()); if (o.settleMs) x.w.settleMs = o.settleMs; await x.start(); return x; };
/** Another device of this person: it has the code and nothing else. */
const there = async (x: X) => { const d = new PayDevice(x.w.bank), p = await x.w.page(d); x.w.disks.set(d, new Map()); const r = await p.s.restoreBackup(null, x.w.code); return { p, r }; };
const envelope = async (x: X, text = x.w.p.shelf.text): Promise<any> => (await openBox(text, x.w.code)).payload;

// ---------------------------------------------------------------- I320
const REFUSED: [string, (x: X) => void][] = [
  ['refused', (x) => { x.f.submit = () => { throw rejected(); }; }],
  ['refused by the node', (x) => { x.f.submit = () => { throw node196(); }; }],
  ['relayed, and said refused', (x) => { x.w.later(); x.f.relayed = () => { throw rejected(); }; }],
];
for (const [how, set] of REFUSED) test(`I320: a deployment ${how} and pressed again: what goes is in the envelope that is there, and the device can be lost at once`, async () => {
  const x = await begin('deploy', { settleMs: 30_000 }), { w } = x; set(x); assert.equal((await x.press()).ok, false); x.calm();
  const r = await x.press(); if (!r.ok) assert.equal(r.status, 'already-done', codeOf(r)); assert.equal(await w.p.allHeld(), w.p.went.length);
  // before the page wrote anything about its end: the envelope of the hand-over is all that another device gets
  const { p, r: back } = await there(x); assert.ok(back.ok, back.advice.text); block(w.io); await p.s.recover(); await x.end(p, 1);
  const again = await x.a.press(w, p, 1); assert.ok(again.ok || again.advice.code === 'deployed', `pressed there: ${codeOf(again)}`); w.stop();
});
test('I320: pressed again and stopped before it goes: the envelope says again what is true, and the next press goes', async () => {
  const x = await begin('deploy'), { w } = x; x.f.submit = () => { throw rejected(); }; await x.press(); x.calm(); const [first] = w.deploys, d1 = (await envelope(x)).deployments; assert.deepEqual(d1.map((e: any) => e.txIds), [[first.tx]]);
  // the wallet takes the other account between the envelope and the hand-over: nothing goes, and an envelope that says so is there already
  let puts = 0; w.p.shelf.during = () => { if (++puts === 1) x.f.account = 'c1'.repeat(32); }; const r = await x.press(); assert.equal(r.advice.code, 'other-account', codeOf(r)); assert.ok(puts >= 1); w.p.shelf.during = undefined; x.f.account = ACCOUNT;
  await until('the envelope is right again', async () => { const [e, ...more] = (await envelope(x)).deployments ?? []; return !more.length && !!e?.refused && String(e.txIds) === first.tx; }, 5_000);
  assert.ok((await x.press()).ok); await w.p.allHeld(); const { p, r: back } = await there(x); assert.ok(back.ok); await p.s.recover(); await x.end(p, 1); w.stop();
});
test('I320: stopped because its envelope could not be written: the record that did go is never taken for one that was stopped', async () => {
  const x = await begin('deploy'), { w } = x; x.f.submit = () => { throw rejected(); }; await x.press(); x.calm(); const { id } = (await x.p.d.deploys.list()).entries[0];
  let struck = false; x.f.prove = { then: (a: any, b: any) => { struck = true; w.p.shelf.mode = 'error'; /* (it was well when the press looked) */ return Promise.resolve().then(a, b); } } as any; const r = await x.press(); assert.ok(struck); assert.equal(r.status, 'not-sent', codeOf(r)); assert.equal(r.advice.code, 'backup-first'); x.f.prove = undefined; w.p.shelf.mode = 'up'; const k: any = await x.p.s.vault.record('backup'); assert.ok(!k.stopped?.includes(id), 'a restore here would leave it out');
  assert.ok((await x.press()).ok); await w.p.allHeld(); await x.end(); w.stop();
});
test('I320: files saved by hand: the file of a payment, saved while the deployment is pressed again, is not taken for one that holds it', async () => {
  const x = new X(act('deploy'), cell()), { w } = x; w.settleMs = 30_000; x.p = await w.page(undefined, { store: false }); const { s } = x.p; w.code = await w.p.ready(s); x.f.submit = () => { throw rejected(); }; assert.equal((await x.press()).status, 'refused'); x.calm(); // (its file was saved, and holds the refused one)
  const save = async (during?: () => Promise<void>) => { const r = await s.setUpBackup({ saveFile: async (f) => { w.p.files.push(await f.text()); await during?.(); } }); assert.ok(r.ok); }; w.p.saves = false; s.needs.length = 0; const paid = act('pay').press(w, x.p, 1); await until('the payment waits', () => s.needs.length === 1);
  let again!: Promise<any>; await save(async () => { again = x.press(); await until('the deployment waits', () => s.needs.length === 2); }); assert.ok((await paid).ok); await until('asked once more', () => s.needs.length === 3); await save(); assert.ok((await again).ok); await w.p.allHeld(); w.stop();
});

// ---------------------------------------------------------------- I321
/** A page of an app that only reminds of a backup: the person makes files by hand. */
const reminded = async (row: string) => { const x = new X(act(row), cell()); x.p = await x.w.page(undefined, { store: false, opts: { backup: 'remind' }, timing: x.a.timing }); await x.a.prep(x.w, x.p, true); await wait(10); return x; };
// (a request without private state leaves nothing here once its person heard of it)
for (const row of ['call', 'deploy']) for (const [how, set] of REFUSED) test(`I321: ${row} ${how}, a file made then, and pressed again: that file does not hold what went after it, and the notice says so`, async () => {
  const x = await reminded(row), { w, p } = x; set(x); assert.equal((await x.press()).ok, false); x.calm(); const file: any = await p.s.makeBackup(); assert.ok(file.ok); w.code = file.code; await wait(20); assert.equal(p.s.notices.at(-1) ?? null, null, 'the file holds all there is');
  await wait(50); const before = new Set(w.all()), r = await x.press(); if (!r.ok) assert.equal(r.status, 'already-done', codeOf(r)); await wait(1_500); const its = w.all().filter((id) => !before.has(id)); assert.equal(its.length, row === 'call' && /relayed/.test(how) ? 0 /* (the very transaction the wallet had relayed: I402) */ : 1);
  const held = JSON.stringify(await envelope(x, await file.file.text())); if (row !== 'call') assert.ok(!held.includes(its[0])); /* (I402: a call goes on with the refused one's own bytes; the file knows that one as refused) */ assert.match(String(p.s.notices.at(-1)), /^backup-(stale|missing)$/, 'nothing is said of a file that knows nothing of it'); w.stop();
});
for (const row of ['call', 'deploy']) test(`I321: ${row} refused and in the file, another device goes on with that file and presses it again: the file does not hold what went there`, async () => {
  const x = await reminded(row), { w, p } = x; x.f.submit = () => { throw rejected(); }; assert.equal((await x.press()).ok, false); x.calm(); const file: any = await p.s.makeBackup(); assert.ok(file.ok); w.code = file.code; const text = await file.file.text(); p.s.stop(); p.closed = true;
  const q = await w.page(new PayDevice(w.bank), { store: false, opts: { backup: 'remind' }, timing: x.a.timing }); w.disks.set(q.d, new Map()); const back = await q.s.restoreBackup(text, w.code); assert.ok(back.ok, back.advice.text); x.p = q; await x.a.prep(w, q, false); await wait(50); assert.equal(q.s.notices.at(-1) ?? null, null, 'the file holds all there is');
  const before = new Set(w.all()), r = await x.press(); assert.ok(r.ok, codeOf(r)); await wait(1_500); assert.equal(w.all().filter((id) => !before.has(id)).length, 1); assert.match(String(q.s.notices.at(-1)), /^backup-(stale|missing)$/, 'nothing is said of a file that knows nothing of it'); w.stop();
});

// ---------------------------------------------------------------- I322
/** The next look at the account of this page takes so long: the press that asks is on its way that long before it looks at anything else. */
const slowly = (p: Page, ms: number) => { const was = p.f.account; Object.defineProperty(p.f, 'account', { configurable: true, enumerable: true, get: () => { Object.defineProperty(p.f, 'account', { configurable: true, enumerable: true, writable: true, value: was }); return wait(ms).then(() => was); } }); };
/** Presses that began before anybody was told; the later ones come to the locks once the first was told. All of it is one wish. */
const together = async (x: X, pages: Page[], ms = 600) => { const all = pages.map((p, i) => { if (i) slowly(p, ms * i); return x.press(p, 1, { alone: false }); }); return Promise.all(all); };
const ROWS = ['call', 'plain', 'batch', 'deploy', 'key', 'pay', 'steps'];
for (const row of ROWS) for (const tabs of [false, true]) {
  const where = tabs ? 'in three tabs' : 'on one page', other = async (x: X) => { if (!tabs) return [x.p, x.p, x.p]; const l = [x.p]; for (let i = 0; i < 2; i++) { const p = await x.w.page(x.p.d, { timing: x.a.timing }); await x.a.prep(x.w, p, false); l.push(p); } return l; };
  test(`I322: ${row}, pressed three times at once ${where}: the first is done before the others are on their way, and it is done once`, async () => {
    const x = await begin(row), l = await other(x), [a, b, c] = await together(x, l); assert.ok(a.ok, codeOf(a)); for (const r of [b, c]) assert.ok(r.ok || r.status === 'already-done' || r.advice.kind === 'auto', codeOf(r));
    await x.end(); await wait(1_500); const n = x.w.all().length, r = await x.press(l.at(-1), 1, { alone: false, quiet: true }).catch((e) => e); if (['call', 'plain', 'batch', 'deploy'].includes(row)) { assert.equal(x.sum(), 2 * x.a.labels(1).length, `a new press is a new wish (${r.message ?? codeOf(r)})`); assert.equal(x.w.all().length, n + 1); } x.w.stop();
  });
  if (row !== 'steps') test(`I322: ${row} landed and nobody heard, and is pressed three times at once ${where}: each hears that it is done, and nothing goes`, async () => {
    const x = await begin(row); await x.cut('landed'); x.p = await x.w.again(x.p, { timing: x.a.timing }); await x.a.prep(x.w, x.p, false); /* (nobody reads `recovered`: for a key that is hearing it) */ const l = await other(x), rs = await together(x, l); for (const r of rs) assert.ok(r.ok || r.status === 'already-done' || r.advice.kind === 'auto', codeOf(r)); await x.end(); x.w.stop();
  });
}
/** I435: this device is slow to write, and the request is pressed again while the first press has its end and still writes: its person has no answer yet. At each such write in turn. */
for (const row of ROWS) for (const tabs of [false, true]) test(`I435: ${row}, pressed again ${tabs ? 'in another tab' : 'on this page'} at each write between its landing and its answer: one wish`, async () => {
  for (let at = 1, hit = true; hit; at += row === 'steps' ? 23 : 1) {
    const x = await begin(row), v = globalThis.crypto.subtle as any, names = ['encrypt', 'decrypt'], was = names.map((m) => v[m]), other = tabs ? await x.w.page(x.p.d, { timing: x.a.timing }) : x.p; if (tabs) await x.a.prep(x.w, other, false); const n = x.w.all().length; let over = false, k = 0, b: Promise<any> | undefined; hit = false;
    names.forEach((m, i) => { v[m] = async (...a: any[]) => { if (!over && !b && x.w.all().length > n && ++k === at) { hit = true; b = x.press(other, 1, { alone: false }); await wait(700); } return was[i].apply(v, a); }; });
    const a = await x.press(x.p, 1, { alone: false }); over = true; names.forEach((m, i) => { v[m] = was[i]; }); assert.ok(a.ok || a.status === 'waiting' /* (the wait of this fixture is short) */, codeOf(a)); if (b) { const r = await b; assert.ok(r.ok || ['already-done', 'not-sent', 'waiting'].includes(r.status), codeOf(r)); if (process.env.SHOW) console.log(row, tabs, at, codeOf(r)); }
    for (let i = 0, r = a; i < 5 && !r.ok && r.status !== 'already-done'; i++) { await wait(2_000); r = await x.press(x.p, 1, { alone: false }); } // (it was still waiting: the person does what it says)
    await x.end(); x.w.stop();
  }
});
/** The same with another argument at every press (a random nonce; a key that the app draws itself): the name of the request says that it is one, and for a key the contract does. */
for (const row of Object.keys(FRESH)) for (const tabs of [false, true]) for (const cut of row === 'steps' ? [false] : [false, true]) test(`I322: ${row}, another argument at every press, ${cut ? 'landed and nobody heard, and is ' : ''}pressed three times at once ${tabs ? 'in three tabs' : 'on one page'}: done once`, async () => {
  const x = await begin(row); x.a = FRESH[row]; if (cut) { await x.cut('landed'); x.p = await x.w.again(x.p, { timing: x.a.timing }); await x.a.prep(x.w, x.p, false); } const l = [x.p, x.p, x.p]; if (tabs) for (const i of [1, 2]) { l[i] = await x.w.page(x.p.d, { timing: x.a.timing }); await x.a.prep(x.w, l[i], false); }
  const rs = await together(x, l); for (const r of rs) assert.ok(r.ok || r.status === 'already-done' || r.advice.kind === 'auto', codeOf(r)); await x.end(); if (row === 'key') { await wait(1_500); const n = x.w.all().length, r = await x.a.press(x.w, x.p, 1); assert.ok(r.ok, codeOf(r)); assert.equal(x.w.all().length, n + 1, 'everybody heard: another key is a new wish'); } x.w.stop();
});
/** "OK" beside the sentence and the next press in one go, as a screen does it that waits for nothing: the moment that counts is when the person said so, not when this device was done writing it down. */
for (const row of ROWS) test(`I322: ${row} landed, its person says OK and presses again at once: that press is a new wish, as it is after the OK is written down`, async () => {
  const seen: string[] = []; for (const waits of [true, false]) {
    const x = await begin(row); await x.cut('landed'); x.p = await x.w.again(x.p, { timing: x.a.timing }); await x.a.prep(x.w, x.p, false); const rows = [...x.p.s.recovered, ...await x.p.s.recover()], ok = rows.find((r: any) => r.acknowledge) as any; const n = x.w.all().length;
    const written = ok?.acknowledge(); if (waits) await written; const r = await x.a.press(x.w, x.p, 1); await written; seen.push(`${ok ? 'OK, ' : ''}${r.ok ? 'ok' : `${r.status} ${r.advice.code}`}, ${x.w.all().length - n} more`); x.w.stop();
  }
  if (process.env.SHOW) console.log(row, seen); assert.equal(seen[1], seen[0]); if (['call', 'plain', 'batch', 'deploy'].includes(row)) assert.equal(seen[1], 'OK, ok, 1 more');
});
/** The guard alone, as ./start makes it: pages over one journal, and what they tell each other of what was told. */
function bare(store?: ToldStore) {
  const j = new MemoryJournalStore(), landed = new Set<string>(), w = { j, landed, votes: 0n, sent: 0, lands: false, press: (g: any, pressed?: any) => g.callTx({ contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', args: ['yes'], ...(pressed ? { pressed } : {}) }).then((v: any) => ({ v }), (e: any) => ({ e })), left: async () => (await j.list()).entries.length,
    page(log = toldLog(store)) { return Object.assign(createGuardCore({ privateStateProvider: { get: async () => ({ votes: w.votes }), set: async (_: string, x: any) => { w.votes = x.votes; } }, midnightProvider: { submitTx: async (f: any) => { w.sent++; if (!w.lands) throw new Error('Remote API shut down'); landed.add(f.id); return f.id; } } } as any, {
      journal: j, liveness: nodeLiveness(), waitMs: 60, pollMs: 2, refusedSettleMs: 0, holdUntold: true, tellLater: true, toldLog: log, chain: { genesis: async () => 'g', observe: async (ids: string[]) => { const id = ids.find((i) => landed.has(i)); return { time: new Date(), network: 'g', found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: 1 } : null }; } },
      sdk: { createUnprovenCallTx: async () => ({ private: { nextPrivateState: { votes: w.votes + 1n }, unprovenTx: { id: `ab${w.sent}`, ttl: Date.now() + 600_000 } } }), submitTxAsync: async (p: any, y: any) => p.midnightProvider.submitTx(y.unprovenTx), inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }) },
    } as any), { log }); },
    /** One that landed while nobody looked. */ async cut() { const { e } = await w.press(w.page()); assert.ok(e); w.lands = true; landed.add('ab0'); } };
  return w;
}
const heldBack = (r: any) => assert.equal(r.e?.settled?.reason, 'landed-untold', String(r.e ?? 'sent'));
test('I322: the marker of a landed request stays until the app has the answer that tells of it: another press before that does not clear it, and a page that dies then loses nothing', async () => {
  const w = bare(); await w.cut(); const a = w.page(); heldBack(await w.press(a)); heldBack(await w.press(a)); /* (both answers are here, and the app has not seen them) */ assert.equal(await w.left(), 1, 'the marker stays');
  const b = w.page(), three = await w.press(b); heldBack(three); assert.equal(w.sent, 1); await b.told(three.e)!(); assert.equal(await w.left(), 0); assert.ok((await w.press(b)).v); assert.equal(w.sent, 2);
});
test('I322: acknowledge() counts from when it was called: the press after it goes, also when it is not done yet; one that began before hears that it is done; and one that is refused tells nobody', async () => {
  const w = bare(); await w.cut(); const a = w.page(), before = a.log.press(); await a.reconcile(); const [e] = (await w.j.list()).entries, said = a.acknowledge(e.key, { id: e.id }), next = await w.press(a); assert.ok(next.v, `the press after the OK: ${next.e}`); assert.equal((await said)?.entry.id, e.id); assert.equal(w.sent, 2);
  heldBack(await w.press(a, before)); assert.equal(w.sent, 2);
  const v = bare(); const { e: no } = await v.press(v.page()); assert.ok(no); const b = v.page(), [open] = (await v.j.list()).entries; await assert.rejects(b.acknowledge(open.key, { id: open.id }), /not one that landed/); v.lands = true; v.landed.add('ab0'); heldBack(await v.press(b)); assert.equal(v.sent, 1, 'an OK to what had not landed is no OK to its landing');
});
test('I322: that it was told cannot be written down: its marker stays, and a press of another tab that is on its way finds it', async () => {
  const rows: ToldRow[] = []; let full = true; const w = bare({ read: async () => rows, add: async (r) => { if (full) throw new Error('the disk is full'); rows.unshift(r); } }); await w.cut(); const a = w.page(), b = w.page(), before = b.log.press(); await wait(2);
  const one = await w.press(a); heldBack(one); await a.told(one.e)!(); assert.equal(await w.left(), 1, 'the marker stays'); heldBack(await w.press(b, before)); assert.equal(w.sent, 1);
  full = false; const c = w.page(), two = await w.press(c); heldBack(two); await c.told(two.e)!(); assert.equal(await w.left(), 0); assert.equal(rows.length, 1); heldBack(await w.press(b, before)); await wait(2); assert.ok((await w.press(b)).v);
});

// ---------------------------------------------------------------- I362
for (const how of ['drop', 'store'] as const) test(`I362: it landed over a state that was changed, and a person decided (${how}): a press of the same request from before that hears that it is done, on every page; one after it goes`, async () => {
  const rows: ToldRow[] = [], w = bare({ read: async () => rows, add: async (r) => { rows.unshift(r); } }); await w.cut(); const a = w.page(), b = w.page(), before = [a.log.press(), b.log.press()]; w.votes = 7n; await wait(2);
  const [x] = await a.reconcile(); assert.equal(x.outcome, 'conflict'); await a.resolve(x.key, how, { id: x.entry!.id, storedHash: x.storedHash! }, how === 'drop' ? { allowLanded: true } : undefined); assert.equal(await w.left(), 0);
  for (const [i, p] of [a, b].entries()) { const r = await w.press(p, before[i]); heldBack(r); assert.equal(/its private state is saved/.test(r.e.message), how === 'store'); } assert.equal(w.sent, 1); await wait(2); assert.ok((await w.press(b)).v); assert.equal(w.sent, 2);
});
test('I362: that it is over cannot be written down: nothing is decided, and the request is still in the way', async () => {
  const w = bare({ read: async () => [], add: async () => { throw new Error('the disk is full'); } }); await w.cut(); w.votes = 7n; const a = w.page(), [x] = await a.reconcile(); await assert.rejects(a.resolve(x.key, 'drop', { id: x.entry!.id, storedHash: x.storedHash! }, { allowLanded: true }), /the disk is full/); assert.equal(await w.left(), 1); assert.ok((await w.press(w.page())).e); assert.equal(w.sent, 1);
});

// ---------------------------------------------------------------- I323
/** The key of this contract is the one the chain takes, no key is on its way any more, and a new replacement can be made. */
const keyIs = async (x: X, p: Page) => { assert.equal(nameOf(await p.s.vault.getSigningKey(SPEC.contractAddress as any)), x.w.keys.now(SPEC.contractAddress).key); for (const e of (await p.s.vault.list()).entries) if (e.privateStateId.startsWith(NEXT_KEY)) assert.equal(await p.s.vault.forContract(e.contractAddress).get(e.privateStateId), null, 'a key is noted as on its way, and it is in place'); };
test('I323: a key on its way comes to an empty device, and the first device writes that it is in place before the new one has the store: the new device is no other branch of the data', async () => {
  const x = await begin('key'), { w } = x; w.later(); const r = await x.press(); assert.equal(r.advice.code, 'authority-checking'); await wait(200);
  const d = new PayDevice(w.bank), p = await w.page(d); let go = () => {}; const n = w.p.shelf.asked; w.p.shelf.hold = new Promise<void>((y) => { go = y; }); const back = p.s.restoreBackup(null, w.code); const own = () => w.p.shelf.asked - n >= 2; await until('it is about to write', own); w.p.shelf.hold = undefined;
  block(w.io); await x.p.s.recover(); const was = w.p.shelf.puts.length; await until('the first device wrote that', () => w.p.shelf.puts.length > was, 5_000); await wait(100); go(); const b = await back; assert.ok(b.ok, `${b.advice.code}: ${b.advice.text}`); assert.equal(b.advice.code, 'restored'); await x.a.prep(w, p, false); await keyIs(x, p); await x.end(p); w.stop();
});
test('I323: a key on its way is on two devices; one sees that it is in place, and the other takes over from it: it is only a note, and goes', async () => {
  const x = await begin('key'), { w } = x; w.later(); await x.press(); await wait(200); const { p, r } = await there(x); assert.ok(r.ok); const t = await x.p.s.takeOver(); assert.ok(t.ok, t.advice.text);
  block(w.io); await x.p.s.recover(); await until('it is in the store', async () => (await envelope(x)).contracts.flatMap((c: any) => c.points).some((y: any) => y.privateStateId.startsWith(NEXT_KEY) && y.stateHash === 'absent'), 5_000); const b = await p.s.takeOver(); assert.ok(b.ok, `${b.advice.code}: ${b.advice.text}`); await x.a.prep(w, p, false); await keyIs(x, p); w.later(false); const again = await x.a.press(w, p, 1); assert.ok(again.ok, codeOf(again)); w.stop();
});
test('I323: what the app keeps is no note: a state that the other device has no more is a question for the person, as before', async () => {
  const x = await begin('call'), { w } = x; assert.ok((await x.press()).ok); await wait(200); const { p, r } = await there(x); assert.ok(r.ok); const t = await x.p.s.takeOver(); assert.ok(t.ok); await x.p.s.vault.forContract(SPEC.contractAddress).remove(SPEC.privateStateId!); await x.p.s.vault.create(OTHER, 'other', { a: 1 }); await until('it is in the store', async () => (JSON.stringify(await envelope(x))).includes('"other"'), 5_000);
  const b = await p.s.takeOver(); assert.equal(b.ok, false, b.advice.code); assert.equal(b.advice.code, 'backup-parted'); w.stop();
});

// ---------------------------------------------------------------- I324
const file = async (x: X) => new Blob([x.w.p.shelf.text]);
/** Everything a session offers that reads this device. */
const ASKED: [string, (x: X) => Promise<unknown>][] = [
  ['recover', (x) => x.p.s.recover()], ['join', (x) => x.p.s.join(SPEC)], ['joinAsNew', (x) => x.p.s.joinAsNew(SPEC, { votes: 0, secret: 's' })], ['callTx', (x) => act('call').press(x.w, x.p, 2)], ['batch', (x) => act('batch').press(x.w, x.p, 2)], ['steps', (x) => act('steps').press(x.w, x.p, 2)],
  ['deploy', (x) => act('deploy').press(x.w, x.p, 2)], ['replaceAuthority', (x) => act('key').press(x.w, x.p, 2)], ['transfer', (x) => act('pay').press(x.w, x.p, 2)], ['makeBackup', (x) => x.p.s.makeBackup()], ['setUpBackup', (x) => x.p.s.setUpBackup()], ['restoreBackup', async (x) => x.p.s.restoreBackup(await file(x), x.w.code)],
  ['takeOver', (x) => x.p.s.takeOver()], ['codeQuestion', (x) => x.p.s.codeQuestion()], ['confirmCode', (x) => x.p.s.confirmCode('AAAA')], ['stopKeepingBackup', (x) => x.p.s.stopKeepingBackup()], ['autoBackup', (x) => x.p.s.autoBackup()], ['undoChange', (x) => x.p.s.undoChange(SPEC)],
];
for (const [name, ask] of ASKED) for (const n of [1, 3, Infinity]) test(`I324: ${name} while the disk cannot be read (${n === Infinity ? 'at all' : n === 1 ? 'once' : `${n} times`}): a sentence, and never a bare error`, async () => {
  const x = await begin('call'), { w } = x; await act('steps').prep(w, x.p, false); w.later(); await x.press(); await wait(200); w.readFails = n; let r: any; try { r = await ask(x); } catch (e: any) { assert.ok(e?.advice, `it threw: ${e?.message}`); sentence(e.advice); }
  w.readFails = 0; for (const y of Array.isArray(r) ? r : [r]) if (y?.advice) sentence(y.advice); if (name === 'recover' && n === Infinity) assert.ok(r.some((y: any) => y.advice.code === 'storage-unavailable'), `nothing says so: ${JSON.stringify(r)}`);
  block(w.io); x.calm(); const rows = await x.p.s.recover(); assert.ok(!rows.some((y) => y.advice.code === 'storage-unavailable')); await x.follow(); w.stop();
});

// ---------------------------------------------------------------- I325
const FULL = (x: X) => { x.p.d.life.on = (what) => { if (!/hand over|answered|wallet asked|store put|^key$/.test(what)) throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); }; };
for (const row of ROWS) for (const [how, bad] of [['takes no writes', FULL], ['cannot be read', (x: X) => { x.w.readFails = Infinity; const j: any = x.p.d.journal, d: any = x.p.d.deploys; for (const y of [j, d, x.p.d.pays as any]) { const get = y.get; y.get = async (...a: any[]) => { if (x.w.readFails) throw new Error('the disk cannot be read'); return get.apply(y, a); }; } }]] as [string, (x: X) => void][]) test(`I325: ${row}: the proof does not come and the disk ${how}: one press of "cancel" stops it, and nothing goes`, async () => {
  const x = await begin(row), { w } = x; w.stallMs = 20; x.p = await w.again(x.p, { timing: x.a.timing }); await x.a.prep(w, x.p, false); x.f.prove = w.never('no proof'); if (row === 'pay') x.f.window = w.never('no window'); let r: any; const p = x.press().then((y) => { r = y; }); await until('a way to stop', () => x.p.s.rows.some((y) => y.cancel)); await wait(50); bad(x);
  const n = w.all().length; await x.cancel(); await Promise.race([p, wait(20_000)]); assert.ok(r, `it still waits: ${x.p.s.rows.at(-1)?.advice.text}`); assert.ok(!r.ok); sentence(r.advice); assert.equal(r.status, 'not-sent', codeOf(r)); assert.equal(w.all().length, n);
  x.calm(); await wait(100); await x.follow(); w.stop();
});
for (const row of ['deploy', 'key', 'pay']) test(`I325: ${row}: refused, pressed again and stopped, pressed once more: it goes (the word "stopped" is of one press, not of the record it goes on with)`, async () => {
  const x = await begin(row), { w } = x; w.stallMs = 20; x.p = await w.again(x.p, { timing: x.a.timing }); await x.a.prep(w, x.p, false); if (row !== 'pay') { x.f.submit = () => { throw rejected(); }; assert.ok(!(await x.press()).ok); x.calm(); } // (a payment that was refused goes again as the same bytes, and nobody is asked)
  for (let i = 0; i < 2; i++) { x.f[row === 'pay' ? 'window' : 'prove'] = w.never('no answer'); const n = x.p.s.rows.length; let r: any; const p = x.press().then((y) => { r = y; }); await until('a way to stop', () => r || x.p.s.rows.slice(n).some((y) => y.cancel)); assert.ok(!r, r && codeOf(r)); await x.cancel(); await p; assert.equal(r.advice.code, 'cancelled', codeOf(r)); x.calm(); }
  const n = w.all().length, r = await x.press(); if (!r.ok) await x.follow(); assert.ok(w.all().length > n); await x.end(); w.stop();
});
test('I325: the decision about a request is held by somebody else for longer than it is waited for: "press cancel once more", and once more does it', async () => {
  const x = await begin('call'), { w } = x; w.stallMs = 20; x.p = await w.again(x.p, { timing: x.a.timing }); await x.a.prep(w, x.p, false); x.f.prove = w.never('no proof'); let r: any; const p = x.press().then((y) => { r = y; }), row = () => x.p.s.rows.findLast((y) => y.cancel); await until('a way to stop', () => !!row()); await wait(50);
  let free!: () => void; const other = x.p.d.locks.request(`call-guard:${goLockOf(row()!.key)}`, {}, () => new Promise<void>((y) => { free = y; })); await wait(5); assert.ok(free); await row()!.cancel!(); assert.ok(row(), 'the button stays'); assert.ok([SAY.cancelAgain.ko, SAY.cancelAgain.en].some((t) => row()!.advice.text.startsWith(t)), row()!.advice.text); sentence(row()!.advice); assert.equal(r, undefined);
  free(); await other; await row()!.cancel!(); await Promise.race([p, wait(20_000)]); assert.equal(r?.status, 'not-sent'); assert.equal(w.all().length, 0); x.calm(); await x.follow(); w.stop();
});

// ---------------------------------------------------------------- what a page leaves on its window
for (const row of ROWS) test(`a page listens to its window as often as when it was opened, however long ${row} is used in it, and stop() takes all of it back`, async () => {
  const now = new Set<string>(), g = globalThis as any, { addEventListener: add, removeEventListener: rem } = g, ids = new Map<unknown, number>(), name = (t: string, f: unknown) => `${t} ${ids.get(f) ?? ids.set(f, ids.size).get(f)}`;
  g.addEventListener = (t: string, f: any, o: any) => { now.add(name(t, f)); return add(t, f, o); }; g.removeEventListener = (t: string, f: any, o: any) => { now.delete(name(t, f)); return rem(t, f, o); };
  try {
    const x = await begin(row), one = now.size; assert.ok(one > 0); for (let i = 1; i <= 3; i++) { await x.a.press(x.w, x.p, i); await x.p.s.recover(); await x.a.prep(x.w, x.p, false); await x.p.s.makeBackup(); } assert.equal(now.size, one, [...now].join(', '));
    const q = await x.w.page(x.p.d); assert.equal(now.size, 2 * one); q.s.stop(); assert.equal(now.size, one); x.w.stop(); assert.equal(now.size, 0, [...now].join(', '));
  } finally { Object.assign(g, { addEventListener: add, removeEventListener: rem }); }
});

// ---------------------------------------------------------------- I372
const clockOf = (iso: string) => new Date(iso).toTimeString().slice(0, 8);
test('I372: a press that waited is told of by the time it was pressed, here and on the device its entry is carried to', async () => {
  const w = bare(), a = w.page(), before = a.log.press(); await wait(31_000); assert.ok((await w.press(a, before)).e);
  const [e] = (await w.j.list()).entries, at = new Date(before.at).toISOString(); assert.equal(e.pressedAt, at); assert.ok(Date.parse(e.createdAt) - before.at >= 31_000);
  const v = bare(), b = v.page(); await b.open({ phase: 'submitted', id: e.id, contractAddress: 'c', privateStateId: 'p', circuitId: 'vote', txIds: e.txIds, ttl: e.ttl, era: 'v9', prevHash: e.prevHash, nextPrivateState: e.nextPrivateState, createdAt: e.createdAt, pressedAt: e.pressedAt } as any);
  const [x] = await b.reconcile(); assert.deepEqual([x.entry!.pressedAt, x.entry!.createdAt], [at, e.createdAt]);
});
test('I372: one the wallet refused and that landed after all, found by the press of another request: both rows name it by the time it was pressed', async () => {
  const x = await begin('call'), { w } = x; w.later(); x.f.relayed = () => { throw rejected(); }; assert.equal((await x.press()).ok, false); x.calm();
  const j = x.p.d.journal, [e] = (await j.list()).entries, at = new Date(Date.parse(e.createdAt) - 31_000).toISOString(); await j.put({ ...e, pressedAt: at }); block(w.io); w.later(false);
  const r: any = await x.a.press(w, x.p, 2); assert.equal(r.advice.code, 'refused-landed', codeOf(r)); assert.equal(r.earlier.pressedAt, at); assert.ok(r.earlier.advice.text.includes(clockOf(at)), r.earlier.advice.text);
  await x.again(); const row = x.p.s.recovered.find((y) => y.circuitId)!; assert.ok(row, 'its row'); assert.equal(row.pressedAt, at); assert.ok(row.advice.text.includes(clockOf(at)), row.advice.text); w.stop();
});
test('I372: a payment that waited for a slow store is told of by the time it was pressed', async () => {
  const x = await begin('pay'), { w } = x, { pays } = x.p.d; w.later(); const real = pays.list.bind(pays); let first = true; pays.list = async () => { if (first) { first = false; await wait(3_000); } return real(); }; /* (a slow store) */ const t0 = Date.now(), r: any = await x.press(); assert.equal(r.ok, false, codeOf(r));
  await x.again(); const rows = await x.p.s.recover(), row = rows.find((y) => y.payment)!; assert.ok(row, 'its row'); assert.ok(Math.abs(Date.parse(row.pressedAt!) - t0) < 500, `${row.pressedAt} for ${new Date(t0).toISOString()}`); w.stop();
});

test('I372: pressed again after "not sent, press again": the row says when it was pressed last, not when the wish began', async () => {
  const x = await begin('call'), { w } = x; w.p.shelf.mode = 'error'; const no = await x.press(); assert.equal(no.advice.code, 'backup-first', codeOf(no)); x.calm(); await wait(30_000); w.later(); x.f.relayed = () => { throw rejected(); }; const t0 = Date.now(); assert.equal((await x.press()).ok, false);
  x.calm(); await x.again(); const row = x.p.s.recovered.find((y) => y.circuitId)!; assert.ok(row, 'its row'); assert.ok(Math.abs(Date.parse(row.pressedAt!) - t0) < 500, `${row.pressedAt} for ${new Date(t0).toISOString()}`); w.stop();
});
// ---------------------------------------------------------------- I373 (the calls: test/settling.unit.ts)
test('I373: a deployment the wallet refused, and an indexer a minute behind: the next press waits until the head is past the refusal, and hears that it landed', async () => {
  const x = await begin('deploy', { settleMs: 30_000 }), { w } = x; edit(w.io, (y) => { y.chainTime = Date.now() - 60_000; }); w.later(); x.f.relayed = () => { throw rejected(); }; assert.equal((await x.press()).ok, false); x.f.relayed = undefined; const went = w.p.went.length;
  let on = true; const go = (async () => { for (let i = 0; on; i++) { await wait(1_000); edit(w.io, (y) => { y.chainTime += 1_000; }); if (i === 50) block(w.io); } })(); const r = await x.press(); on = false; await go; assert.ok(!r.ok); assert.equal(r.status, 'already-done', codeOf(r)); assert.equal(w.p.went.length, went, 'nothing more went'); w.stop();
});

for (const row of ['deploy', 'call']) test(`I505: ${row}: the same with a device clock that is a minute slow: the head from before the refusal is not taken for one from after it`, async () => {
  const slow = 60_000, x = new X(act(row), cell()), { w } = x; w.settleMs = 30_000; edit(w.io, (y) => { y.chainTime = Date.now() + slow - 8_000; });
  const env = w.env.bind(w); w.env = ((...a: Parameters<typeof env>) => { const r = env(...a), c: any = r.chain; c.identity = async () => ({ network: await c.genesis(), height: 9, time: new Date(w.io.read().chainTime) }); return r; }) as any; await x.start();
  edit(w.io, (y) => { y.chainTime = Date.now() + slow - 60_000; }); w.later(); x.f.relayed = () => { throw rejected(); }; assert.equal((await x.press()).ok, false); x.f.relayed = undefined; const went = w.p.went.length;
  let on = true; const go = (async () => { for (let i = 0; on; i++) { await wait(1_000); edit(w.io, (y) => { y.chainTime += 1_000; }); if (i === 50) block(w.io); } })();
  const r: any = row === 'deploy' ? await x.press() : await x.a.press(w, x.p, 2); on = false; await go; assert.equal(r.ok, false); assert.equal(w.p.went.length, went, `nothing more went: ${codeOf(r)}`); assert.equal(r.advice.code, row === 'deploy' ? 'deployed' : 'refused-landed', codeOf(r)); w.stop();
});

test('I373: while another request waits for the head there is a way to stop it, and stopped it ends at once', async () => {
  const x = await begin('call', { settleMs: 30_000 }), { w } = x; edit(w.io, (y) => { y.chainTime = Date.now() - 100_000; }); x.f.submit = () => { throw rejected(); }; assert.equal((await x.press()).ok, false); x.calm(); const went = w.p.went.length;
  const p = x.a.press(w, x.p, 2), t0 = Date.now(); let row: any; await until('a way to stop', () => !!(row = x.p.s.rows.findLast((r) => r.cancel)), 70_000); const at = Date.now(); await row.cancel(); const r: any = await p; assert.equal(r.advice.code, 'cancelled', codeOf(r)); assert.ok(at - t0 <= 61_000, `a way to stop after ${at - t0}`); assert.ok(Date.now() - at < 5_000, `${Date.now() - at} ms`); assert.equal(w.p.went.length, went); w.stop();
});

let failed = 0; for (const [name, f] of tests) try { await f(); console.log(`ok   ${name}`); } catch (e: any) { failed++; console.log(`FAIL ${name}\n     ${String(e.message ?? e).split('\n').slice(0, 12).join('\n     ')}`); if (process.env.TRACE) console.log(e.stack, e.cause?.stack ?? ''); }
console.log(`race: ${tests.length - failed} of ${tests.length}`); process.exit(failed || !tests.length ? 1 : 0);
