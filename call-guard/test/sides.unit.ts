// I271, I272: a device and the backup of another one, in every state the two can be in (the table in docs/fixes/w-shell.md), and every button there is: each sentence is true,
// each names a button that leads on, nothing that landed is replaced untold, and what is not chosen is kept aside. node test/sides.unit.ts [part of a name]: only those.
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { memoryWorld, type Hooks } from './start.fixture.ts';
import { Device, Paper, Person, SPEC, SPEC2, after, edit, fresh, join, plain, said, state, until, wait, type Call, type Page } from './backup-first.fixture.ts';

const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => { tests.push([name, fn]); };
const T = { waitMs: 300, fileMs: 300, laterMs: 60, retryMs: 25, tidyMs: 5, backupMs: 80, ttlMarginMs: 1_000 };
/** What device A has beyond the common state, and what became of the one request device B made after it took the common state from the store. */
type There = 'nothing' | 'told' | 'open' | 'landed' | 'gone';
type World = { p: Person; a: Page; ca: Call; code: string; io: ReturnType<typeof memoryWorld>; dA: Device; land: () => void };
async function begin(here: boolean, there: There, o: { opts?: any } = {}): Promise<World> {
  let n = 0; const hooks = (d: string): Hooks => ({ nextState: (cur: any) => ({ ...cur, votes: cur.votes + 1, log: [...(cur.log ?? []), d + (++n)] }) });
  const io = memoryWorld(), p = new Person(io), dA = new Device(io), paper = new Paper();
  const a = await p.open(dA, { hooks: hooks('A'), more: { timing: T, autoFile: paper.file(dA.life) }, ...o }), code = await p.ready(a); assert.ok((await a.joinAsNew(SPEC, { votes: 0, log: [] } as any)).ok); const ca = await join(a);
  assert.equal(said(await ca.vote('1')), 'ok'); assert.ok((await a.setUpBackup({ with: 'window' })).ok);
  const b = await p.open(new Device(io), { hooks: hooks('B'), more: { timing: there === 'told' ? T : { ...T, tidyMs: 600_000 } } }); assert.equal((await b.restoreBackup(null, code)).advice.code, 'backup-older');
  if (here) assert.equal(said(await ca.vote('2')), 'ok');
  assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b), w = io; let tx = '';
  if (there === 'open' || there === 'landed' || there === 'gone') { edit(w, (x) => { x.landOnSubmit = false; }); void after(() => cb.vote('3')); await until('it is on its way', () => { tx = Object.keys(w.read().mempool)[0] ?? ''; return tx !== ''; }); }
  if (there === 'told') { assert.equal(said(await after(() => cb.vote('3'))), 'ok'); await wait(60); }
  b.stop(); await wait(20);
  const land = () => edit(w, (x) => { x.landed[tx] = 9; delete x.mempool[tx]; x.landOnSubmit = true; });
  if (there === 'landed') land(); if (there === 'gone') edit(w, (x) => { x.mempool = {}; x.landOnSubmit = true; x.chainTime += 40 * 60_000; });
  const stopped = await ca.vote('4'); assert.equal(said(stopped), 'not-sent changed-elsewhere again'); assert.match(stopped.advice.text, /press the backup button/);
  return { p, a, ca, code, io, dA, land };
}
const log = async (a: Page) => (await state(a)).log as string[], aside = async (a: Page) => Object.values(((await a.vault.record<any>('closed'))?.by ?? {}) as Record<string, { value: any }[]>).flat().map((x) => x.value.log.join());
/** The rules every sentence of these buttons keeps. */
const honest = async (w: World, r: { ok: boolean; advice: { text: string } }, there: There, mine: string[]) => {
  const t = plain(r.advice.text), now = await log(w.a), lacksB = (there === 'told' || there === 'landed') && !now.some((x) => x.startsWith('B'));
  if (/is newer than/.test(t)) assert.ok(!lacksB && there !== 'open', `"newer" is said of data that lacks what the other device did: ${t}`);
  if (/just (use it|go on)/i.test(t)) assert.equal(said(await w.ca.vote('x')), 'ok', `"just use it", and the next request is stopped: ${t}`);
  assert.ok(!/app's team/.test(t), t); if (!r.ok) { assert.deepEqual(now, mine, 'nothing changed'); assert.match(t, /press|once more|type 1 or 2/i); }
};

// ---- the table: what this device has × what became of the other device's request × the button
type Row = [here: boolean, there: There, first: string, here2: string | null];
const TABLE: Row[] = [
  // same data on both                                 the backup is newer
  [false, 'nothing', 'true backup-same', null], [false, 'told', 'true restored', null], [false, 'landed', 'true restored', null], [false, 'open', 'true restored', null], [false, 'gone', 'true restored', null],
  // this device is newer                              nobody knows yet                         apart
  [true, 'nothing', 'true backup-older', null], [true, 'gone', 'true backup-older', null], [true, 'open', 'false backup-older', null], [true, 'told', 'false backup-parted', 'true backup-older'], [true, 'landed', 'false backup-parted', 'true backup-older'],
];
const show = (r: any) => `${r.ok} ${r.advice.code}`;
for (const [here, there, first, second] of TABLE) {
  const name = `${here ? 'this device went on' : 'this device did not'}, the other one's request: ${there}`;
  test(`backup button: ${name}`, async () => {
    const w = await begin(here, there), mine = await log(w.a); let r = await w.a.setUpBackup(); assert.equal(show(r), first, r.advice.text); await honest(w, r, there, mine);
    if (there === 'open' && here) { const again = await w.a.setUpBackup(); assert.equal(show(again), first, 'as often as pressed'); w.land(); r = await w.a.setUpBackup(); assert.equal(show(r), 'false backup-parted', 'and once it is decided, the choice'); }
    if (second || (there === 'open' && here)) { r = await w.a.setUpBackup(); assert.equal(show(r), 'true backup-older', r.advice.text); assert.match(r.advice.text, /goes on with its own data now/); assert.deepEqual(await log(w.a), mine, 'this device\'s data, and nothing of it was replaced'); assert.ok((await aside(w.a)).includes('A1,B3'), 'the other one\'s is kept aside'); }
    if (!(there === 'open' && !here)) assert.equal(said(await w.ca.vote('9')), 'ok', 'and the next request goes'); w.a.stop();
  });
  for (const pick of ['1', '2'] as const) test(`backup button with a question, ${pick}: ${name}`, async () => {
    const w = await begin(here, there), mine = await log(w.a), asked: string[] = [];
    const press = () => w.a.setUpBackup({ showCode: async () => {}, ask: async (q) => { asked.push(q); assert.deepEqual(await log(w.a), mine); return pick; } }); let r = await press();
    if (there === 'open' && here) { assert.equal(show(r), 'false backup-older'); assert.equal(asked.length, 0); w.land(); r = await press(); }
    const choice = here && there !== 'nothing' && there !== 'gone'; assert.equal(asked.length, choice ? 1 : 0); assert.ok(r.ok, r.advice.text);
    if (choice) { assert.match(plain(asked[0]), /1: the data of this device\. 2: the data in the backup/); assert.deepEqual(await log(w.a), pick === '1' ? mine : ['A1', 'B3']); assert.deepEqual((await aside(w.a)).includes(pick === '1' ? 'A1,B3' : mine.join()), true); }
    if (!(there === 'open' && !here)) assert.equal(said(await w.ca.vote('9')), 'ok'); w.a.stop();
  });
  test(`takeOver(): ${name}`, async () => {
    const w = await begin(here, there), mine = await log(w.a); let r = await w.a.takeOver(); assert.equal(show(r), first, r.advice.text); await honest(w, r, there, mine);
    if (there === 'open' && here) { w.land(); r = await w.a.takeOver(); assert.equal(show(r), 'false backup-parted'); }
    if (second || (there === 'open' && here)) { r = await w.a.takeOver(); assert.equal(show(r), 'true restored', r.advice.text); assert.deepEqual(await log(w.a), ['A1', 'B3'], 'the other one\'s, with the request that was under way'); assert.ok((await aside(w.a)).includes(mine.join())); }
    if (!(there === 'open' && !here)) assert.equal(said(await w.ca.vote('9')), 'ok'); w.a.stop();
  });
}

// ---- beside the table
/** Two devices that are apart; the other one's page is open. */
async function apart(o: { store?: false } = {}) {
  let n = 0; const hooks = (d: string): Hooks => ({ nextState: (cur: any) => ({ ...cur, votes: cur.votes + 1, log: [...(cur.log ?? []), d + (++n)] }) });
  const io = memoryWorld(), p = new Person(io), paper = new Paper(), dA = new Device(io), a = await p.open(dA, { hooks: hooks('A'), ...o, more: { timing: T, ...(o.store === false ? {} : { autoFile: paper.file(dA.life) }) } }), code = await p.ready(a); assert.ok((await a.joinAsNew(SPEC, { votes: 0, log: [] } as any)).ok);
  if (o.store === false) await a.makeBackup(); await wait(20); const ca = await join(a); assert.equal(said(await ca.vote('1')), 'ok'); const b = await p.open(new Device(io), { hooks: hooks('B'), ...o, more: { timing: T } });
  if (o.store === false) { const f = await a.makeBackup(); assert.ok(f.ok && (await b.restoreBackup(f.file, code)).ok); assert.equal(said(await ca.vote('2')), 'ok'); }
  else { assert.ok((await a.setUpBackup({ with: 'window' })).ok); assert.equal((await b.restoreBackup(null, code)).advice.code, 'backup-older'); assert.equal(said(await ca.vote('2')), 'ok'); assert.ok((await b.restoreBackup(null, code)).ok); }
  const cb = await join(b); assert.equal(said(await after(() => cb.vote('3'))), 'ok'); await wait(60); if (o.store !== false) assert.equal(said(await ca.vote('4')), 'not-sent changed-elsewhere again');
  return { io, p, a, b, ca, cb, code, dA, paper };
}
test('a file of the other device, restored by hand where this one is stopped: the sentence names both buttons, and each works at the first press after it', async () => {
  for (const which of ['here', 'backup'] as const) {
    const { a, b, ca, code } = await apart(), f = await b.makeBackup(); assert.ok(f.ok); let r = await a.restoreBackup(f.file, code); assert.equal(show(r), 'false backup-parted'); assert.match(plain(r.advice.text), /this device, press the backup button; to go on with the backup instead, restore it once more/);
    if (which === 'here') { const s = await a.setUpBackup(); assert.equal(show(s), 'true backup-older', s.advice.text); assert.deepEqual(await log(a), ['A1', 'A2']); assert.ok((await aside(a)).includes('A1,B3')); } else { r = await a.restoreBackup(f.file, code); assert.equal(show(r), 'true restored'); assert.deepEqual(await log(a), ['A1', 'B3']); await a.setUpBackup(); }
    assert.equal(said(await after(() => ca.vote('9'))), 'ok'); a.stop(); b.stop();
  }
});
test('files by hand only, nobody is stopped: "just use it" is true, and restoring once more takes the other side', async () => {
  const { a, b, ca, code } = await apart({ store: false }), f = await b.makeBackup(); assert.ok(f.ok); let r = await a.restoreBackup(f.file, code); assert.equal(show(r), 'false backup-parted'); assert.match(plain(r.advice.text), /just use it/); await a.makeBackup(); await wait(20); assert.equal(said(await ca.vote('5')), 'ok');
  r = await a.restoreBackup(f.file, code); assert.equal(show(r), 'false backup-parted', 'this device changed since: asked again'); r = await a.restoreBackup(f.file, code); assert.equal(show(r), 'true restored'); assert.deepEqual(await log(a), ['A1', 'B3']); a.stop(); b.stop();
});
test('an older file by hand where another device goes on: not "just go on", which would be stopped', async () => {
  const w = await begin(true, 'nothing'), f = await w.p.open(new Device(w.io), { more: { timing: T } }); assert.ok((await f.restoreBackup(null, w.code)).ok); const file = await f.makeBackup(); assert.ok(file.ok); await wait(30);
  const r = await w.a.restoreBackup(file.file, w.code); assert.equal(show(r), 'true backup-older'); assert.match(plain(r.advice.text), /another device goes on .* press the backup button/); assert.equal(said(await w.ca.vote('8')), 'not-sent changed-elsewhere again'); assert.ok((await w.a.setUpBackup()).ok); assert.equal(said(await w.ca.vote('9')), 'ok'); w.a.stop(); f.stop();
});
test('back and forth: whichever device chooses goes on, the other one is stopped and can choose as well; nothing is lost on the way', async () => {
  const { a, b, ca, cb } = await apart(); await a.setUpBackup(); assert.equal(show(await a.setUpBackup()), 'true backup-older'); assert.equal(said(await ca.vote('5')), 'ok'); await wait(60);
  assert.equal(said(await cb.vote('6')), 'not-sent changed-elsewhere again'); let r = await b.setUpBackup(); assert.equal(show(r), 'false backup-parted'); r = await b.setUpBackup({ showCode: async () => {}, ask: async () => '2' }); assert.equal(show(r), 'true restored'); assert.deepEqual((await log(b)).map((x) => x[0]).join(''), 'AAA'); assert.equal(said(await cb.vote('7')), 'ok'); await wait(60);
  assert.equal(said(await ca.vote('8')), 'not-sent changed-elsewhere again'); assert.equal(show(await a.setUpBackup()), 'true restored', 'one history again: nothing to choose'); assert.equal(said(await ca.vote('9')), 'ok'); assert.deepEqual((await log(a)).map((x) => x[0]).join(''), 'AAABA'); a.stop(); b.stop();
});
test('a request of this device is under way itself: nothing is chosen over it, the sentence says to wait, and then the choice comes', async () => {
  const { io, a, b, ca, code } = await apart(), f = await b.makeBackup(); assert.ok(f.ok); await a.setUpBackup(); assert.ok((await a.setUpBackup()).ok); // (A goes on)
  edit(io, (x) => { x.landOnSubmit = false; }); void ca.vote('5'); let tx = ''; await until('on its way', () => { tx = Object.keys(io.read().mempool)[0] ?? ''; return tx !== ''; });
  const r = await a.restoreBackup(f.file, code); assert.equal(show(r), 'false previous-call-open'); assert.match(plain(r.advice.text), /restore it again once that is done/); edit(io, (x) => { x.landed[tx] = 12; x.mempool = {}; x.landOnSubmit = true; }); await until('it is saved', async () => (await log(a)).length === 3);
  await until('it is over', async () => (await a.guard.pending()).entries.length === 0); assert.equal(show(await a.restoreBackup(f.file, code)), 'false backup-parted'); assert.equal(show(await a.restoreBackup(f.file, code)), 'true restored'); assert.deepEqual(await log(a), ['A1', 'B3']); a.stop(); b.stop();
});
test('closing the question changes nothing, and the next press asks again; what the other device does meanwhile is not taken for what the person saw', async () => {
  const { a, b, cb, ca } = await apart(), asked: string[] = []; let r = await a.setUpBackup({ showCode: async () => {}, ask: async (q) => { asked.push(q); return null; } }); assert.equal(show(r), 'false backup-parted'); assert.equal(asked.length, 1); assert.deepEqual(await log(a), ['A1', 'A2']); assert.equal(said(await ca.vote('5')), 'not-sent changed-elsewhere again');
  r = await a.setUpBackup({ showCode: async () => {}, ask: async (q) => { asked.push(q); if (asked.length === 2) { assert.equal(said(await cb.vote('6')), 'ok'); await wait(60); } return '2'; } }); assert.equal(show(r), 'true restored'); assert.deepEqual((await log(a)).map((x) => x[0]).join(''), 'ABB', 'the newest of the other device'); a.stop(); b.stop();
});
test('two contracts, and only one of them is apart: the other one comes in at once, and the answer says so', async () => {
  for (const ask of [true, false]) {
    let n = 0; const hooks = (d: string): Hooks => ({ nextState: (cur: any) => ({ ...cur, votes: cur.votes + 1, by: `${cur.by ?? ''}${d}${++n}` }) });
    const io = memoryWorld(), p = new Person(io), paper = new Paper(), dA = new Device(io), a = await p.open(dA, { hooks: hooks('A'), more: { timing: T, autoFile: paper.file(dA.life) } }), code = await p.ready(a); const c0 = await fresh(a), c1 = await fresh(a, SPEC2); assert.equal(said(await c0.vote('1')), 'ok'); assert.equal(said(await c1.vote('1')), 'ok');
    assert.ok((await a.setUpBackup({ with: 'window' })).ok); const b = await p.open(new Device(io), { hooks: hooks('B'), more: { timing: T } }); await b.restoreBackup(null, code); assert.equal(said(await c0.vote('2')), 'ok'); assert.ok((await b.restoreBackup(null, code)).ok); { const cb = await join(b); assert.equal(said(await after(() => cb.vote('3'))), 'ok'); } assert.equal(said(await (await join(b, SPEC2)).vote('4')), 'ok'); await wait(60); const mine = await state(a);
    let r: any; if (ask) r = await a.setUpBackup({ showCode: async () => {}, ask: async () => '1' }); else { r = await a.setUpBackup(); assert.equal(show(r), 'false backup-parted'); assert.match(r.advice.text, /did not have is restored/); r = await a.setUpBackup(); }
    assert.equal(show(r), 'true backup-older'); assert.match(r.advice.text, /goes on with its own data now.*did not have is restored/); assert.deepEqual(await state(a), mine); assert.equal((await state(a, SPEC2)).votes, 2); a.stop(); b.stop();
  }
});
for (const here of [false, true]) test(`the other device's data was removed there (this device ${here ? 'went on' : 'did not'}): both answers work, and the old value is kept aside`, async () => {
  for (const pick of ['1', '2'] as const) {
    const w = await begin(here, 'nothing'), mine = await log(w.a), b = await w.p.open(new Device(w.io), { more: { timing: T } }); assert.ok((await b.restoreBackup(null, w.code)).ok); await b.vault.forContract(SPEC.contractAddress).remove(SPEC.privateStateId!); { const s = await b.setUpBackup({ showCode: async () => {} }); assert.ok(s.ok, show(s)); } b.stop(); // (as the recipe "erase" does: a removal alone is no reason for a new envelope)
    const r = await w.a.setUpBackup({ showCode: async () => {}, ask: async () => pick }); assert.ok(r.ok, `${show(r)} ${r.advice.text}`); const now = await state(w.a); if (pick === '1') { assert.deepEqual(now.log, mine); assert.equal(said(await w.ca.vote('9')), 'ok'); } else { assert.equal(now, null); assert.ok((await aside(w.a)).includes(mine.join())); } w.a.stop();
  }
});

test('a request that was stopped because the store lost its answer does not come back with this device\'s own backup as one that is under way', async () => {
  for (const button of ['takeOver', 'setUp'] as const) {
    const w = await begin(false, 'nothing'), a = w.a; await a.setUpBackup({ with: 'store' }); assert.equal(said(await w.ca.vote('1')), 'ok'); await wait(60); w.p.shelf.mode = 'lost answers'; assert.equal(said(await w.ca.vote('2')), 'not-sent backup-first again'); w.p.shelf.mode = 'up';
    const r = button === 'takeOver' ? await a.takeOver() : await a.setUpBackup({ with: 'store' }); assert.ok(r.ok); assert.doesNotMatch(r.advice.text, /under way/, r.advice.text); assert.deepEqual((await a.guard.pending()).entries, []); assert.equal(said(await w.ca.vote('3')), 'ok'); a.stop();
  }
});
test('the other device writes once more while this one follows the answer: the answer stands, and nothing is asked anew', async () => {
  const { p, a, b, ca } = await apart(); b.stop(); const box = p.shelf.data, [id, last] = [...box][0], before = p.shelf.puts.filter((w) => w.by === p.shelf.puts.at(-1)!.by && w.ok).at(-2)!; assert.ok(before.text !== last.text); box.set(id, { text: before.text, version: 'before' }); // (its request is still open in that one)
  assert.equal(show(await a.setUpBackup()), 'false backup-parted'); let once = true; p.shelf.during = () => { if (once) { once = false; box.set(id, last); } }; const r = await a.setUpBackup(); assert.equal(show(r), 'true backup-older', r.advice.text); assert.ok(!once); assert.deepEqual(await log(a), ['A1', 'A2']);
  assert.equal(said(await ca.vote('9')), 'ok'); a.stop();
});

test('one device settled a request the other one had sent, and went on: the first one follows it, and nothing is called apart', async () => {
  let n = 0; const hooks = (d: string): Hooks => ({ nextState: (cur: any) => ({ ...cur, votes: cur.votes + 1, log: [...(cur.log ?? []), d + (++n)] }) }), slow = { ...T, tidyMs: 600_000 }; // (every envelope there still has the request it was written for)
  const io = memoryWorld(), p = new Person(io), a = await p.open(new Device(io), { hooks: hooks('A'), more: { timing: slow } }), code = await p.ready(a); assert.ok((await a.joinAsNew(SPEC, { votes: 0, log: [] } as any)).ok); assert.equal(said(await (await join(a)).vote('1')), 'ok');
  const b = await p.open(new Device(io), { hooks: hooks('B'), more: { timing: slow } }); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal(said(await (await join(b)).vote('2')), 'ok');
  assert.equal(show(await a.takeOver()), 'true restored'); assert.equal(said(await (await join(a)).vote('3')), 'ok'); assert.deepEqual(await log(a), ['A1', 'B2', 'A3']);
  const r = await b.takeOver(); assert.equal(show(r), 'true restored', r.advice.text); assert.equal(said(await (await join(b)).vote('4')), 'ok'); assert.deepEqual(await log(b), ['A1', 'B2', 'A3', 'B4']); a.stop(); b.stop();
});

for (const landed of [true, false]) test(`two contracts: the answer is given while a request holds the other one, ${landed ? 'which has landed: it is settled first, and all is done in one press' : 'and the chain does not answer: nothing is changed yet, and the next press does it'}`, async () => {
  let n = 0; const hooks = (d: string): Hooks => ({ nextState: (cur: any) => ({ ...cur, votes: cur.votes + 1, log: [...(cur.log ?? []), d + (++n)] }) }), slow = { ...T, tidyMs: 600_000, waitMs: 100 };
  const io = memoryWorld(), p = new Person(io), paper = new Paper(), dA = new Device(io), a = await p.open(dA, { hooks: hooks('A'), more: { timing: slow, autoFile: paper.file(dA.life) } }), code = await p.ready(a); for (const x of [SPEC, SPEC2]) assert.ok((await a.joinAsNew(x, { votes: 0, log: [] } as any)).ok); const ca = await join(a); assert.equal(said(await ca.vote('1')), 'ok'); assert.ok((await a.setUpBackup({ with: 'window' })).ok);
  const b = await p.open(new Device(io), { hooks: hooks('B'), more: { timing: slow } }); await b.restoreBackup(null, code); assert.equal(said(await ca.vote('2')), 'ok'); assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b), cb2 = await join(b, SPEC2); assert.equal(said(await after(() => cb.vote('3'))), 'ok');
  edit(io, (x) => { x.landOnSubmit = false; }); void cb2.vote('4'); let tx = ''; await until('it is on its way', () => { tx = Object.keys(io.read().mempool)[0] ?? ''; return tx !== ''; });
  assert.equal(show(await a.takeOver()), 'false backup-parted'); assert.equal((await a.guard.pending()).entries.length, 1); const land = () => edit(io, (x) => { x.landed[tx] = 12; x.mempool = {}; x.landOnSubmit = true; }); land(); await until('b is done with it', async () => (await b.guard.pending()).entries.length === 0); assert.equal(said(await cb2.vote('5')), 'ok'); const real = a.guard.reconcile; if (!landed) (a.guard as any).reconcile = async () => []; // (this device cannot see it yet)
  let r = await a.takeOver(); if (!landed) { assert.equal(show(r), 'false previous-call-open'); assert.deepEqual(await log(a), ['A1', 'A2'], 'and nothing of the answer is done by half'); (a.guard as any).reconcile = real; r = await a.takeOver(); }
  assert.equal(show(r), 'true restored', r.advice.text); assert.deepEqual(await log(a), ['A1', 'B3']); assert.equal((await log(a)).length, 2); a.stop(); b.stop();
});

const only = process.argv[2]; let bad = 0, n = 0;
for (const [name, fn] of tests) { if (only && !name.includes(only)) continue; n++; const t = performance.now(); try { await fn(); console.log(`ok ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { bad++; console.log(`RED ${name}\n    ${String((e as Error)?.message ?? e).split('\n').filter(Boolean).slice(0, 6).join(' | ').slice(0, 500)}\n    ${String((e as Error)?.stack).split('\n').find((l) => l.includes('sides.unit')) ?? ''}`); } }
if (bad) { console.log(`${bad} of ${n} red`); process.exit(1); }
process.exit(0);
