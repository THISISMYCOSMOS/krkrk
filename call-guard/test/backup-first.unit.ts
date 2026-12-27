// backup: 'first' (I161-I166, docs/product/BACKUP-REVIEW.md): no request on a contract with private state goes to the wallet before the envelope that holds it is where the
// person chose, over the fake world of start.fixture.ts and the real vault, guard and portable. One row for each line of the review's tables M4 (the store does not answer) and
// M9 (who comes from an older version), the rule for two devices, and the process killed before every single write.
//   node test/backup-first.unit.ts       (rc5: test/rc5.ts)
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import type { autoFile } from '../start/autofile.ts';
import { NEXT_KEY } from '../start/authority.ts';
import { startCallGuard, StartError, type StartOptions } from '../start/index.ts';
import { openBox } from '../portable/index.ts';
import { storeId } from '../start/place.ts';
import { rc5 } from './rc5.ts';
import { Contracts, nameOf } from './authority.fixture.ts';
import { ADDR, PW, fakeChain, fakeFind, fakeProviders, fakeSdk, type Hooks } from './start.fixture.ts';
import { PSID as OWNER, SPEC as DEPLOY, memoryWorld, pageLiveness, sent, landed, block, type More } from './deploy.fixture.ts';
import { Device, MARK, Paper, Person, QUICK, SPEC, SPEC2, after, edit, fresh, join, plain, said, state, until, wait, type Page } from './backup-first.fixture.ts';

const ok = (m: string) => console.log(`ok ${m}`);
const world = () => { const io = memoryWorld(), p = new Person(io); return { io, p, d: new Device(io) }; };
const CODE = /^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){6}$/;

{ // M2
  const io = memoryWorld(), start = (o: Partial<StartOptions>) => startCallGuard({ providers: fakeProviders(io), name: 'x', indexerUri: 'http://x', ...o } as StartOptions);
  for (const [lang, say] of [['ko', "backup: 'first'에는 onBackupNeeded가 필요해요. 예전처럼 쓰려면 backup: 'remind'를 적으세요."], ['en', /onBackupNeeded.*'remind'/]] as const) for (const backup of [undefined, 'first'] as const) {
    const e: any = await start({ lang, ...(backup ? { backup } : {}) }).catch((x) => x); assert.ok(e instanceof StartError, String(e)); assert.equal(e.advice.code, 'app-config'); if (typeof say === 'string') assert.equal(e.advice.text, say); else assert.match(e.advice.text, say);
  }
  await assert.rejects(start({ backup: 'later' as any }), /'first' or 'remind'/); await assert.rejects(start({ backupStore: { get: async () => null } as any, onBackupNeeded: () => {} }), /backupStore/);
  ok("M2: 'first' is the default and needs onBackupNeeded: StartError app-config with the sentence that names both ways out; a wrong option is a plain Error");
}
{ // I160: one derivation per account, not one per file or per request; the key kept is no secret text and cannot be read out
  const { p, d } = world(), s = await p.open(d); await p.ready(s); const call = await fresh(s); assert.equal(said(await call.vote('1')), 'ok'); await p.allHeld();
  const sub = globalThis.crypto.subtle as any, was = { deriveKey: sub.deriveKey, deriveBits: sub.deriveBits }; let n = 0;
  for (const k of ['deriveKey', 'deriveBits'] as const) Object.defineProperty(sub, k, { configurable: true, value: (alg: any, ...rest: unknown[]) => { if (alg?.name === 'PBKDF2') n++; return was[k](alg, ...rest); } });
  const puts = p.shelf.puts.length, codes = [...p.codes]; p.codes.clear(); /* the fixture's own look into the envelope derives one */ for (const x of ['2', '3', '4']) assert.equal(said(await call.vote(x)), 'ok'); assert.ok((await s.makeBackup()).ok); assert.ok(p.shelf.puts.length >= puts + 3); assert.equal(n, 0, 'three requests and a file'); s.stop(); codes.forEach((c) => p.codes.add(c)); p.went.length = 0;
  for (const k of ['deriveKey', 'deriveBits'] as const) Object.defineProperty(sub, k, { configurable: true, value: was[k] });
  const t = await p.open(d), again = await fresh(t); assert.equal(said(await again.vote('5')), 'ok'); await p.allHeld(); assert.equal(d.life.steps.filter((x) => x === 'key').length, 1, 'the next page load takes the kept one'); t.stop();
  const kept = p.keys.get(d)!; assert.equal(kept.key.extractable, false); assert.ok(![...p.codes].some((c) => JSON.stringify(kept).includes(c.slice(0, 9))));
  // a session that was stopped reads no more: Level's key cache is one for the whole process, and two sessions would push each other's key out at every read
  const w = world(), old = await w.p.open(w.d, { store: false }); await w.p.ready(old); await fresh(old); for (const x of ['d1', 'd2', 'd3', 'd4', 'd5', 'd6']) assert.ok((await old.joinAsNew({ ...SPEC, contractAddress: x.repeat(32) }, { votes: 0 })).ok); await wait(100);
  const f = await old.makeBackup(); assert.ok(f.ok); let after = 0; const real = sub.decrypt; Object.defineProperty(sub, 'decrypt', { configurable: true, value: (...x: unknown[]) => { after++; return real.apply(sub, x); } });
  old.stop(); await wait(200); Object.defineProperty(sub, 'decrypt', { configurable: true, value: real }); assert.ok(after <= 60, /* the listing that was under way; 123 when it goes on */ `${after} reads after stop()`);
  ok('I160: one key derivation per account: none for three requests and a file, none after a reload; the kept key cannot be exported; a stopped session ends its reading');
}
{ // M1, M7: the way through
  const { io, p, d } = world(), s = await p.open(d), call = await fresh(s);
  const r = await call.vote('yes'); assert.equal(said(r), 'not-sent backup-first again'); assert.equal(sent(io).length, 0); assert.equal(d.life.steps.filter((x) => x.startsWith('calls')).length, 0, 'nothing was built or journaled'); plain(r.advice.text);
  assert.equal(s.needs.length, 0, 'after the press has ended'); await wait(2); assert.equal(s.needs.length, 1); assert.equal(s.needs[0].advice.text, r.advice.text); r.setUp(); assert.equal(s.needs.length, 2, 'setUp opens it again');
  assert.equal(p.shelf.asked, 0);
  const b = await s.setUpBackup(); assert.ok(b.ok); if (!b.ok) throw 0; assert.deepEqual([b.how, b.confirmed, b.file], ['store', false, undefined]); assert.match(b.code, CODE); assert.match(b.advice.text, /never enter it on another site.*this code alone is enough/); p.codes.add(b.code);
  assert.ok(p.shelf.puts.length); assert.equal((await call.vote('yes')).advice.text, (await call.vote('yes')).advice.text); assert.equal(said(await call.vote('yes')), 'not-sent backup-first again', 'the code was not asked back yet'); assert.match((await call.vote('yes')).advice.text, /wrote the recovery code down/);
  // the question: groups 1 to 6, never the same twice in a row; the characters of the file name and the last group do not count
  const groups = new Set<number>(); let last = 0; for (let i = 0; i < 80; i++) { const q = s.codeQuestion(); assert.notEqual(q.group, last); last = q.group; groups.add(q.group); plain(q.text); } assert.deepEqual([...groups].sort(), [1, 2, 3, 4, 5, 6]);
  const q = s.codeQuestion(), parts = b.code.split('-'), file = await s.makeBackup(); assert.ok(file.ok); if (!file.ok) throw 0; const label = file.file.name.split('-')[2];
  const lab = await s.confirmCode(label); assert.ok(!lab.ok); assert.equal(lab.advice.code, 'backup-code-wrong'); assert.match(lab.advice.text, /characters in the file name/); assert.equal((lab as any).code, undefined);
  const wrongs = [parts[6], parts[q.group % 6]].filter((x) => x !== parts[q.group - 1]); const w = await s.confirmCode(wrongs[0]); assert.ok(!w.ok && !w.code); assert.match(w.advice.text, new RegExp(['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][q.group - 1]));
  const third = await s.confirmCode('0'); assert.ok(!third.ok); assert.equal((third as any).code, b.code, 'three times wrong: shown again');
  assert.ok(!(await s.confirmCode('')).ok); const typed = parts[q.group - 1].toLowerCase().replaceAll('0', 'o').replaceAll('1', 'l'); const yes = await s.confirmCode(` ${typed} `); assert.ok(yes.ok, yes.advice.text); assert.equal(yes.advice.code, 'backup-ready');
  assert.equal(said(await call.vote('yes')), 'ok'); assert.equal(await p.allHeld(), 1); assert.equal((await state(s)).votes, 1); assert.equal(said(await call.vote('yes')), 'ok'); assert.equal(await p.allHeld(), 2);
  assert.deepEqual(s.gates.at(-1), { kind: 'backup-gate', step: 'opened', held: s.gates.filter((g) => g.step === 'held').length }); assert.ok(s.gates.length >= 3);
  const again = await s.setUpBackup(); assert.ok(again.ok && again.confirmed && again.code === b.code, 'once per account'); await until('no notice', () => s.notices.at(-1) === null); s.stop();
  // the whole code counts as well
  const x = world(), t = await x.p.open(x.d), c = await t.setUpBackup(); assert.ok(c.ok && (await t.confirmCode(c.code)).ok); x.p.codes.add((c as any).code); const v = await fresh(t); assert.equal(said(await v.vote('a')), 'ok', 'ready before there was any state'); assert.equal(await x.p.allHeld(), 1); t.stop();
  // what the store got: nothing in the clear, no code, no contract, no id anybody could read a code from
  for (const { id, text } of [...p.shelf.puts, ...x.p.shelf.puts]) { assert.match(id, /^[0-9a-hjkmnp-tv-z]{52}$/); for (const no of [MARK, SPEC.contractAddress, SPEC.privateStateId!, 'c0c0c0', ...parts.slice(1).map((x, i) => parts[i] + x), 'unit-dapp', 'writer', 'votes']) assert.ok(!text.includes(no) && !id.toUpperCase().includes(no), `the store sees ${no}`); }
  assert.equal(p.shelf.puts[0].id, await storeId('unit-dapp', 'undeployed', b.code)); assert.notEqual(await storeId('unit-dapp', 'preprod', b.code), p.shelf.puts[0].id);
  ok('M1, M7: a first request is turned away before anything is built; set up, code shown, asked for one of its first six groups, then the envelope with the request is in the store before the wallet has it; the store sees neither code nor content');
}
for (const store of [true, false]) { // the same with the app's screen: shown, hidden, then asked
  const { p, d } = world(), s = await p.open(d, { store }), call = await fresh(s), seen: string[] = []; let on = false, code = ''; const files: File[] = [], answers: ((g: number) => string | null)[] = [];
  const screen = { saveFile: (f: File) => { seen.push('file'); files.push(f); }, showCode: async (c: string, text: string) => { seen.push('show'); assert.match(c, CODE); assert.ok(!code || c === code); code = c; plain(text); on = true; await wait(1); on = false; },
    ask: async (text: string) => { assert.equal(on, false, 'never asked while the code is on the screen'); plain(text); seen.push('ask'); const g = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].findIndex((w) => text.includes(` ${w} `)) + 1; asked.push(g); return answers.shift()!(g); } }, asked: number[] = [];
  const right = (g: number) => code.split('-')[g - 1], begin = store ? ['show'] : ['file', 'show'];
  answers.push(() => null); const shut = await s.setUpBackup(screen); assert.ok(shut.ok); if (!shut.ok) throw 0; assert.deepEqual([shut.confirmed, shut.advice.code], [false, 'backup-code-unconfirmed']); assert.deepEqual(seen.splice(0), [...begin, 'ask']);
  assert.equal(said(await call.vote('a')), 'not-sent backup-first again', 'closed: not ready');
  answers.push(() => '0', () => 'zzzz', right); const two = await s.setUpBackup(screen); assert.ok(two.ok && two.confirmed); assert.equal(two.advice.code, 'backup-ready'); assert.deepEqual(seen.splice(0).filter((x) => x !== 'file'), ['show', 'ask', 'ask', 'ask']); assert.equal(new Set(asked.slice(1)).size, 1, 'the same part until it is right');
  p.codes.add(code); assert.equal(files.length > 0, !store); assert.equal(said(await call.vote('a')), 'ok'); if (store) assert.equal(await p.allHeld(), 1); s.stop();
  const w = world(), t = await w.p.open(w.d, { store }); code = ''; asked.length = 0; answers.push(() => '', () => '', () => '', right); const three = await t.setUpBackup(screen); assert.ok(three.ok && three.confirmed); assert.deepEqual(seen.splice(0).filter((x) => x !== 'file'), ['show', 'ask', 'ask', 'ask', 'show', 'ask'], 'three times wrong: the code once more');
  const n = seen.length; const done = await t.setUpBackup(screen); assert.ok(done.ok && done.confirmed); assert.deepEqual(seen.slice(n).filter((x) => x !== 'file'), [], 'ready: nothing to show or ask'); t.stop();
  const u = world(), v = await u.p.open(u.d, { store }); code = ''; answers.push(right); const [e, f] = await Promise.all([v.setUpBackup(screen), v.setUpBackup(screen)]); assert.equal(e, f, 'pressed twice: one screen'); v.stop();
}
ok('M7 with { showCode, ask, saveFile }: shown, hidden, asked; the same part after a wrong answer, the code again after three; closed is not ready; a file is saved only where the app has no store');

// ---------------------------------------------------------------- M4
const down = ['silent', 'error', 'junk'] as const;
for (const mode of down) { // (a)
  const { p, d } = world(), s = await p.open(d, { more: QUICK }), call = await fresh(s); p.shelf.mode = mode;
  const b = await s.setUpBackup(); assert.ok(!b.ok); assert.equal(b.advice.code, 'backup-store-unreachable', mode); assert.match(plain(b.advice.text), /try again, or save a backup file/); assert.ok(!('file' in b));
  assert.equal(said(await call.vote('a')), 'not-sent backup-first again', 'not ready, and nothing took its place'); p.shelf.mode = 'up'; p.shelf.data.clear(); await p.ready(s); assert.equal(said(await call.vote('a')), 'ok'); await p.allHeld(); s.stop();
}
ok('M4 (a) setUpBackup() with a store that is silent, fails, or answers nonsense: not ready, says so, no other place is taken by itself; once it answers, the same button does it');
for (const mode of down) for (const opts of [{}, { strict: false }]) { // (b)
  const { io, p, d } = world(), s = await p.open(d, { more: QUICK, opts }); await p.ready(s); await fresh(s); await until('written', () => s.notices.at(-1) === null && p.shelf.puts.length > 0); p.shelf.mode = mode;
  // a contract of its own that is in no envelope yet
  const other = await fresh(s, SPEC2), t = performance.now(), r = await other.vote('a'), ms = performance.now() - t; assert.equal(said(r), 'not-sent backup-first again', mode); assert.match(plain(r.advice.text), /could not be saved first.*choose another way/); assert.equal(typeof r.setUp, 'function', 'the button that leads on when waiting does not help (I248)');
  if (mode === 'silent') assert.ok(ms >= 495, `${ms}`); assert.equal(sent(io).length, 0); assert.deepEqual((await s.guard.pending()).entries.length, 0, 'and nothing stays open');
  const dep = await s.deploy(DEPLOY); assert.equal(said(dep), 'not-sent backup-first again', `deploy, ${mode}`); assert.equal(sent(io).length, 0); assert.equal((await s.deployGuard!.pending()).entries.length, 0);
  p.shelf.mode = 'up'; assert.equal(said(await other.vote('a')), 'ok'); assert.ok((await s.deploy(DEPLOY)).ok); assert.equal(await p.allHeld(), 2); s.stop();
}
ok('M4 (b) also with strict: false: the first envelope of a contract, a deployment: not written within fileMs -> not sent, sendAgain, nothing left open; pressed again with the store back -> written, then sent');
for (const mode of down) { // (c), (d)
  for (const strict of [false, true, undefined]) {
    const { io, p, d } = world(), s = await p.open(d, { more: QUICK, opts: strict === undefined ? {} : { strict } }); await p.ready(s); const call = await fresh(s); assert.equal(said(await call.vote('a')), 'ok'); await until('quiet', () => s.notices.at(-1) === null);
    p.shelf.mode = mode; const n = sent(io).length, t = performance.now(), r = await call.vote('b'), ms = performance.now() - t;
    if (strict !== false) { assert.equal(said(r), 'not-sent backup-first again'); assert.equal(sent(io).length, n); p.shelf.mode = 'up'; assert.equal(said(await call.vote('b')), 'ok'); s.stop(); continue; }
    assert.equal(said(r), 'ok behind'); if (mode === 'silent') assert.ok(ms >= 55 && ms < 1_500, `${ms}`); assert.equal(sent(io).length, n + 1);
    await until('the notice', () => s.notices.at(-1) === 'backup-behind'); assert.match(plain(s.texts.at(-1)!), /not in the backup yet/);
    p.shelf.mode = 'up'; await until('caught up by itself', () => s.notices.at(-1) === null, 4_000); assert.equal(said(await call.vote('c')), 'ok', 'and the next one is not behind'); s.stop();
    const b = new Device(io), x = await p.open(b); assert.ok((await x.restoreBackup(null, [...p.codes][0])).ok); assert.equal((await state(x)).votes, 3); x.stop();
  }
}
ok("M4 (c) strict: false, later requests: laterMs, then sent with backup: 'behind', the notice stays until the store has it, which is tried by itself; (d) without it, and with strict: true: never sent without");
{ // (e)
  const { io, p, d } = world(), s = await p.open(d); const code = await p.ready(s), call = await fresh(s); assert.equal(said(await call.vote('a')), 'ok'); s.stop();
  const b = new Device(io), x = await p.open(b, { more: QUICK }); const texts = new Set<string>(), before = b.life.steps.filter((q) => q === 'store').length;
  for (const mode of down) { p.shelf.mode = mode; const r = await x.restoreBackup(null, code); assert.ok(!r.ok); assert.equal(r.advice.code, 'backup-store-unreachable'); assert.match(plain(r.advice.text), /nothing was changed/); texts.add(r.advice.text); }
  p.shelf.mode = 'up'; const other = world(), t = await other.p.open(other.d), foreign = await other.p.ready(t); t.stop();
  const none = await x.restoreBackup(null, foreign); assert.equal(none.advice.code, 'backup-not-found'); texts.add(plain(none.advice.text)); assert.equal(texts.size, 2);
  assert.equal((await x.restoreBackup(null, 'ABCD')).advice.code, 'backup-code-typo');
  const there = p.shelf.text, id = [...p.shelf.data.keys()][0], put = (text: string, at = id) => p.shelf.data.set(at, { text, version: 'x' });
  for (const bad of ['', '{}', there.slice(0, -9), there.replace(/"box":"(.{40})./, (_, a) => `"box":"${a}${there.includes(`${a}A`) ? 'B' : 'A'}`)]) { put(bad); const r = await x.restoreBackup(null, code); assert.ok(!r.ok); assert.equal(r.advice.code, 'backup-unreadable', bad.slice(0, 20)); plain(r.advice.text); }
  assert.equal(b.life.steps.filter((q) => q === 'store').length, before, 'nothing was written on this device'); put(there);
  // an envelope from a file of the same code, put there by somebody: right key, wrong place
  const y = await p.open(d), f = await y.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; y.stop(); put(await f.file.text()); assert.equal((await x.restoreBackup(null, code)).advice.code, 'backup-unreadable', 'an envelope that was not written for this place'); put(there);
  const r = await x.restoreBackup(null, code); assert.ok(r.ok, r.advice.text); assert.equal(r.advice.code, 'restored'); assert.equal((await state(x)).votes, 1); assert.equal(said(await (await join(x)).vote('b')), 'ok', 'restored: confirmed and ready'); await p.allHeld(); x.stop();
  ok('M4 (e) restoreBackup(null, code): not reached, nothing under this code, a damaged or foreign envelope: each its own sentence and nothing changed; then the code alone brings it back, and requests go on at once');
}

{ // I169: a request whose end was told leaves the envelope: another device does not tell of it again, and the same press goes there at once
  const { io, p, d } = world(), s = await p.open(d, { more: QUICK }), code = await p.ready(s), call = await fresh(s), inside = async () => { const { payload } = await openBox(p.shelf.text, code); return [...payload.journal, ...(payload.deployments ?? [])].length; };
  assert.equal(said(await call.vote('a')), 'ok'); await until('without the request', async () => await inside() === 0); await until('quiet', () => s.notices.at(-1) === null); const puts = p.shelf.puts.length; await wait(60); assert.equal(p.shelf.puts.length, puts, 'and is not written again and again');
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal(b.recovered.length, 0); assert.equal(said(await (await join(b)).vote('a')), 'ok', 'the very same request, and nothing is held'); assert.equal((await state(b)).votes, 2);
  // a deployment likewise
  assert.ok((await b.deploy(DEPLOY)).ok); await until('without the deployment', async () => await inside() === 0); const c = await p.open(new Device(io)); assert.ok((await c.restoreBackup(null, code)).ok); assert.ok((await c.deploy(DEPLOY)).ok, 'the next one is not held'); await p.allHeld(); s.stop(); b.stop(); c.stop();
  // the device is lost right before that write: the request is in it as open, is told there and held once (I50)
  const w = world(), t = await w.p.open(w.d), its = await w.p.ready(t), v = await fresh(t); let there = ''; assert.equal(said(await v.vote('a')), 'ok'); there = w.p.shelf.puts.at(-1)!.text; for (const x of w.p.shelf.puts) { const { payload } = await openBox(x.text, its); if (payload.journal.length) there = x.text; } t.stop();
  w.p.shelf.data.set([...w.p.shelf.data.keys()][0], { text: there, version: 'cut' }); const e = await w.p.open(new Device(w.io)); assert.ok((await e.restoreBackup(null, its)).ok); const ce = await join(e); assert.match(said(await ce.vote('a')), /^already-done/); assert.equal(said(await ce.vote('a')), 'ok'); assert.equal((await state(e)).votes, 2); e.stop();
  // the store does not answer just then: nothing is missing there, so nobody is told; it is written later
  const q = world(), z = await q.p.open(q.d, { more: QUICK }); await q.p.ready(z); const cz = await fresh(z); const empty = async () => (await openBox(q.p.shelf.text, [...q.p.codes][0])).payload.journal.length === 0; assert.equal(said(await cz.vote('a')), 'ok'); await until('quiet', empty); q.p.shelf.during = () => { q.p.shelf.during = () => { throw new Error('503'); }; }; const told = z.notices.length; assert.equal(said(await cz.vote('a')), 'ok'); await wait(150);
  assert.deepEqual(z.notices.slice(told).filter((n) => n !== null), []); q.p.shelf.during = undefined; assert.equal(await empty(), false); await until('later', empty); z.stop();
  // (strict) the envelope came too late: the request was not sent, but it is in there; it goes out of it as well
  const g = world(), slow: Hooks = {}, y = await g.p.open(g.d, { more: QUICK, hooks: slow, opts: { strict: true } }); await g.p.ready(y); const cy = await fresh(y); slow.asked = () => { g.p.shelf.slowMs = 700; }; assert.equal(said(await cy.vote('a')), 'not-sent backup-first again'); const kept = async () => (g.p.shelf.text ? (await openBox(g.p.shelf.text, [...g.p.codes][0])).payload.journal.length : 0);
  await until('it arrives', async () => await kept() === 1); g.p.shelf.slowMs = 0; slow.asked = undefined; await until('without the one that never went', async () => await kept() === 0); assert.equal(sent(g.io).length, 0); assert.equal(said(await cy.vote('a')), 'ok'); await g.p.allHeld(); y.stop();
  ok('I169: once a request ended and its person knows, the envelope is written again without it: on another device nothing is told twice and the same press goes at once; not written just then: no notice, tried again; a request that was not sent because its envelope came too late leaves it too');
}

// ---------------------------------------------------------------- M6: two devices
{
  const { io, p, d } = world(); const a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); const cb = await join(b); assert.equal(said(await cb.vote('2')), 'ok');
  const n = sent(io).length, r = await ca.vote('3'); assert.equal(said(r), 'not-sent changed-elsewhere again', 'A finds out before anything goes'); assert.match(plain(r.advice.text), /Another device goes on/); assert.ok(r.setUp); assert.equal(sent(io).length, n);
  const built = d.life.steps.filter((x) => x.startsWith('calls')).length, r2 = await ca.vote('3'); assert.equal(said(r2), 'not-sent changed-elsewhere again'); assert.equal(d.life.steps.filter((x) => x.startsWith('calls')).length, built, 'known by now: nothing is built or proved for it'); assert.equal(sent(io).length, n); await until('A says so', () => a.notices.at(-1) === 'changed-elsewhere');
  assert.equal((await a.deploy(DEPLOY) as any).advice.code, 'changed-elsewhere'); a.stop();
  const a2 = await p.open(d); await until('at the start too', () => a2.notices.at(-1) === 'changed-elsewhere'); const ca2 = await join(a2); assert.equal(said(await ca2.vote('3')), 'not-sent changed-elsewhere again'); assert.equal(sent(io).length, n);
  const back = await a2.takeOver(); assert.ok(back.ok, back.advice.text); assert.deepEqual(await state(a2), await state(b)); assert.equal(said(await (await join(a2)).vote('3')), 'ok'); assert.equal((await state(a2)).votes, 3);
  assert.equal(said(await cb.vote('4')), 'not-sent changed-elsewhere again', 'now B is the old one'); await p.allHeld(); a2.stop(); b.stop();
}
{ // the old one is offline and does not know: not even a later request goes; strict: false: it does ('behind')
  for (const strict of [false, true, undefined]) {
    const { io, p, d } = world(), a = await p.open(d, { more: QUICK, opts: strict === undefined ? {} : { strict } }), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
    await until('A is quiet', async () => (await openBox(p.shelf.text, code)).payload.journal.length === 0); // else its write without the told request (I169) finds B's envelope, and A knows
    const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); const env = p.shelf.text; p.shelf.mode = 'silent'; const n = sent(io).length;
    assert.equal(said(await ca.vote('2')), strict !== false ? 'not-sent backup-first again' : 'ok behind'); assert.equal(sent(io).length, n + (strict !== false ? 0 : 1)); p.shelf.mode = 'up';
    await until('it finds out', () => a.notices.at(-1) === 'changed-elsewhere', 4_000); assert.equal(p.shelf.text, env, "B's envelope is not written over"); a.stop(); b.stop();
  }
}
for (const own of [false, true]) { // I167: the first device was cut off in a request; the new one settled it. The first goes on without the store (2 more; strict: false), then takes over
  const { io, p, d } = world(), a = await p.open(d, { more: QUICK, opts: { strict: false } }), code = await p.ready(a), ca = await fresh(a); let open = ''; assert.equal(said(await ca.vote('x')), 'ok');
  for (const x of p.shelf.puts) if ((await openBox(x.text, code)).payload.journal.length) open = x.text; await until('quiet', async () => (await openBox(p.shelf.text, code)).payload.journal.length === 0);
  if (!own) p.shelf.data.set([...p.shelf.data.keys()][0], { text: open, version: 'cut' }); // own: the envelope without it, and the new device then makes a request that leads to the very value the first one's next request leads to
  const b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); assert.equal((await state(b)).votes, 1); if (own) { assert.equal(said(await (await join(b)).vote('x')), 'ok'); await until('quiet', async () => (await openBox(p.shelf.text, code)).payload.journal.length === 0); } b.stop();
  p.shelf.mode = 'silent'; assert.equal(said(await ca.vote('x')), 'ok behind'); assert.equal(said(await ca.vote('x')), 'ok behind'); p.shelf.mode = 'up'; await until('it finds out', () => a.notices.at(-1) === 'changed-elsewhere', 4_000);
  const back = await a.takeOver(); assert.equal((await state(a)).votes, 3, 'nothing of the first device is lost');
  if (own) { assert.ok(!back.ok); assert.equal(back.advice.code, 'backup-parted', 'two requests, one value: that is not one request'); a.stop(); continue; }
  assert.ok(back.ok, `${back.advice.code}: ${back.advice.text}`); assert.equal(said(await ca.vote('x')), 'ok'); await p.allHeld().catch(() => {}); a.stop();
  const c = await p.open(new Device(io)); assert.ok((await c.restoreBackup(null, code)).ok); assert.equal((await state(c)).votes, 4); c.stop();
}
{ // the store gives back or lost something
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok'); const id = [...p.shelf.data.keys()][0], old = p.shelf.data.get(id)!;
  assert.equal(said(await ca.vote('2')), 'ok'); p.shelf.data.set(id, { ...old, version: 'old' }); assert.equal(said(await ca.vote('3')), 'ok', 'an older envelope of its own came back: written over'); await p.allHeld();
  p.shelf.data.clear(); const many = sent(io).length, lost = await ca.vote('4'); assert.equal(said(lost), 'not-sent backup-first again', 'gone: another device may have gone on with it'); assert.match(plain(lost.advice.text), /There is no backup of this device in the app's store/); assert.ok(lost.setUp); assert.equal(sent(io).length, many);
  assert.ok((await a.setUpBackup()).ok, 'it was told: one press'); assert.equal(said(await ca.vote('4')), 'ok', 'written again'); await p.allHeld(); await until('A is quiet', async () => (await openBox(p.shelf.text, code)).payload.journal.length === 0); await wait(50); a.stop();
  p.shelf.data.set(id, { ...old, version: 'old' }); const a1 = await p.open(d); await until('an older one is seen at the start, and written over with no request', () => p.shelf.data.get(id)!.version !== 'old'); await until('and nothing stays said', () => a1.notices.at(-1) === null || !a1.notices.length); a1.stop();
  p.shelf.data.set(id, { text: 'rubbish', version: 'r' }); const a2 = await p.open(d); assert.equal(said(await (await join(a2)).vote('5')), 'ok', 'what this code does not open was written by nobody of this account'); await p.allHeld();
  const later = JSON.stringify({ format: 'call-guard-backup', v: 3, x: 1 }); p.shelf.data.set(id, { text: later, version: 'n' }); a2.stop(); const a3 = await p.open(d); assert.equal(said(await (await join(a3)).vote('6')), 'not-sent changed-elsewhere again', "a later version's is left alone"); assert.equal(p.shelf.text, later); a3.stop();
  p.shelf.data.set(id, { ...old, version: 'old' }); const c = await p.open(new Device(io)); const r = await c.restoreBackup(null, code); assert.ok(r.ok, 'a new device cannot know that it is an old one (docs: freshness is the store\'s word)'); c.stop();
  // the answer to a write got lost: it is found to be this device's own
  const w = world(), s = await w.p.open(w.d); await w.p.ready(s); const v = await fresh(s); w.p.shelf.mode = 'lost answers'; assert.equal(said(await v.vote('a')), 'not-sent backup-first again'); w.p.shelf.mode = 'up'; assert.equal(said(await v.vote('a')), 'ok'); await w.p.allHeld(); s.stop();
}
{ // two devices write in the same moment: one of them is told
  const { io, p, d } = world(), a = await p.open(d), code = await p.ready(a), ca = await fresh(a); assert.equal(said(await ca.vote('1')), 'ok');
  const b = await p.open(new Device(io)); let other: Promise<unknown> | undefined; p.shelf.during = () => { p.shelf.during = undefined; other = b.restoreBackup(null, code); p.shelf.slowMs = 0; };
  const id = [...p.shelf.data.keys()][0], n = sent(io).length; p.shelf.during = undefined;
  // B restores and writes between A's look and A's put
  const x = p.shelf.data.get(id)!; assert.ok((await b.restoreBackup(null, code)).ok); assert.notEqual(p.shelf.data.get(id)!.version, x.version); const r = await ca.vote('2'); assert.equal(said(r), 'not-sent changed-elsewhere again'); assert.equal(sent(io).length, n); void other; a.stop(); b.stop();
}
ok('M6: whoever restored last goes on; the other device is told before its next request, at its start too, sends nothing, and takes over with one button; offline it sends nothing (strict: false: goes behind) and never writes over the other; an older or lost envelope of its own is written again');

// ---------------------------------------------------------------- the file window, a file by hand, a phone
{
  const { io, p, d } = world(), paper = new Paper(), s = await p.open(d, { paper }), call = await fresh(s); paper.closed = true; const no = await s.setUpBackup(); assert.ok(!no.ok); assert.equal(no.advice.code, 'backup-first'); assert.match(plain(no.advice.text), /No place/); paper.closed = false;
  const [one, two] = await Promise.all([s.setUpBackup(), s.setUpBackup()]); assert.ok(one.ok && two.ok); assert.equal(paper.picked, 2, 'pressed twice: one window'); const code = await p.ready(s); assert.equal(paper.picked, 2, 'the same file');
  assert.equal(said(await call.vote('a')), 'ok'); assert.equal(await p.allHeld(), 1); assert.equal(said(await (await fresh(s, SPEC2)).vote('a')), 'ok'); assert.ok((await s.deploy(DEPLOY)).ok); assert.equal(await p.allHeld(), 3); s.stop();
  const b = await p.open(new Device(io), { store: false }); assert.ok((await b.restoreBackup(paper.text, code)).ok); assert.equal((await state(b)).votes, 1); assert.equal(said(await (await join(b)).vote('b')), 'ok', 'restored from the file: that file holds it'); b.stop();
  // the permission ends with the last tab: the press asks for it; "no": nothing goes, and the sentence says what to press; strict: false: a later request goes, not the first of a contract
  paper.permission = 'prompt'; const n = paper.asked; let t = await p.open(d, { paper }), ct = await join(t); assert.equal(said(await ct.vote('c')), 'ok'); assert.equal(paper.asked, n + 1); await p.allHeld().catch(() => {}); paper.permission = 'prompt'; paper.onAsk = 'denied';
  const many = sent(io).length, held = await ct.vote('d'); assert.equal(said(held), 'not-sent backup-first again'); assert.match(plain(held.advice.text), /press the backup button and allow it/); assert.ok(held.setUp); assert.equal(sent(io).length, many); paper.permission = 'granted'; assert.equal(said(await ct.vote('d')), 'ok'); await p.allHeld().catch(() => {}); t.stop();
  paper.permission = 'prompt'; t = await p.open(d, { paper, opts: { strict: false } }); ct = await join(t); const r = await ct.vote('d2'); assert.equal(said(r), 'ok behind'); await until('paused', () => t.notices.at(-1) === 'auto-backup-paused'); assert.equal(said(await (await fresh(t, { ...SPEC, contractAddress: 'd4'.repeat(32) })).vote('e')), 'not-sent backup-first again'); t.stop();
  ok('the file window: chosen in setUpBackup(), then as with a store; the press asks for a permission that ended, and "no" stops the request; with strict: false only what is in no backup at all');
}
{ // by hand
  const { io, p, d } = world(), s = await p.open(d, { store: false }), call = await fresh(s); const b = await s.setUpBackup(); assert.ok(b.ok); if (!b.ok) throw 0; assert.equal(b.how, 'file'); assert.ok(b.file); p.codes.add(b.code); assert.equal(said(await call.vote('a')), 'not-sent backup-first again'); assert.ok((await s.confirmCode(b.code)).ok);
  assert.equal(said(await call.vote('a')), 'ok'); await until('stale', () => s.notices.at(-1) === 'backup-stale'); assert.match(s.texts.at(-1)!, /Changes since that file: 1\./); assert.equal(said(await call.vote('b')), 'ok', 'S3: not stopped again for a file that is behind'); await until('two', () => /that file: 2\./.test(s.texts.at(-1)!));
  const other = await fresh(s, SPEC2); const r = await other.vote('a'); assert.equal(said(r), 'not-sent backup-first again'); assert.match(plain(r.advice.text), /data of this contract is in no backup file/);
  const f = await s.setUpBackup(); assert.ok(f.ok && f.confirmed && f.file); await wait(5); assert.equal(said(await other.vote('a')), 'ok');
  // a deployment makes its state in the press: it goes once the file that holds it is saved (I205), and the contract is in a file by then
  const dep = await s.deploy(DEPLOY); assert.ok(dep.ok); if (!dep.ok) throw 0; assert.equal(p.files.length, 1); const on = dep.contract.callTx as any; assert.equal(said(await on.vote('x')), 'ok'); const m = await s.makeBackup(); assert.ok(m.ok); await wait(5); s.stop();
  const x = await p.open(new Device(io), { store: false }); assert.ok((await x.restoreBackup((m as any).file, b.code)).ok); assert.equal((await state(x)).votes, 2); { const cx = await join(x); assert.equal(said(await after(() => cx.vote('c'))), 'ok'); } x.stop();
  // a restore with another code does not make this device's own code a known one
  const y = world(), t = await y.p.open(y.d, { store: false }), ty = await t.setUpBackup(); assert.ok(ty.ok); assert.ok((await t.restoreBackup((m as any).file, b.code)).ok); assert.equal(said(await (await join(t)).vote('d')), 'not-sent backup-first again'); t.stop();
  // nothing stored yet: ready with the code alone, and the file comes with the data
  const z = world(), u = await z.p.open(z.d, { store: false }), uz = await u.setUpBackup(); assert.ok(uz.ok && !uz.file); const c = await u.confirmCode((uz as any).code); assert.ok(c.ok); assert.match(c.advice.text, /Once there is data/); assert.equal(said(await (await fresh(u)).vote('a')), 'not-sent backup-first again'); assert.equal(sent(z.io).length, 0);
  assert.ok((await u.deploy(DEPLOY)).ok, 'nothing was there to save, and now there is'); assert.equal(z.p.files.length, 1); u.stop();
  const strict = world(), v = await strict.p.open(strict.d, { store: false, opts: { strict: true } }), cv = await fresh(v); await strict.p.ready(v); await wait(5); assert.equal(said(await cv.vote('a')), 'ok'); assert.equal(said(await cv.vote('b')), 'ok'); assert.equal(strict.p.files.length, 2, 'strict: a new file before each request'); assert.equal(await strict.p.allHeld(), 2); v.stop();
  ok('a file by hand: the code, and one file that holds something of the contract; later changes are counted in the notice; a deployment goes with the file that holds it');
}
{ // S1
  const { p, d } = world(); const got: File[] = []; let answer: 'shared' | 'closed' | 'no' = 'closed'; const s = await p.open(d, { store: false, more: { share: { phone: true, send: async (f) => { got.push(f); return answer; } } } }), call = await fresh(s);
  const no = await s.setUpBackup(); assert.ok(!no.ok); assert.match(plain(no.advice.text), /not sent anywhere/); assert.equal(said(await call.vote('a')), 'not-sent backup-first again'); answer = 'shared'; const y = await s.setUpBackup(); assert.ok(y.ok); assert.equal((y as any).how, 'share'); assert.equal(got.length, 2); await s.confirmCode((y as any).code); assert.equal(said(await call.vote('a')), 'ok');
  answer = 'no'; const z = await s.setUpBackup(); assert.ok(z.ok); assert.equal((z as any).how, 'file', 'a phone that cannot share: the app saves the file'); const w = await s.setUpBackup({ with: 'file' }); assert.ok(w.ok && w.file); assert.equal(got.length, 3); s.stop();
  ok("S1: a phone's share sheet before a download; closed without sending is no backup");
}
{ // the last way out, and S2
  const { p, d } = world(), s = await p.open(d, { more: QUICK }), call = await fresh(s); p.shelf.mode = 'error'; assert.equal(said(await call.vote('a')), 'not-sent backup-first again'); const a = await s.continueWithout(); assert.equal(a.code, 'backup-without'); assert.equal(said(await call.vote('a')), 'ok'); await until('said', () => s.notices.at(-1) === 'backup-without'); assert.equal(s.gates.at(-1)!.step, 'without'); s.stop();
  const t = await p.open(d); await until('at the next start too', () => t.notices.at(-1) === 'backup-without'); assert.equal(said(await (await join(t)).vote('b')), 'ok'); p.shelf.mode = 'up'; const code = await p.ready(t); await until('over', () => t.notices.at(-1) === null); p.went.length = 0; assert.equal(said(await (await join(t)).vote('c')), 'ok'); assert.equal(await p.allHeld(), 1);
  p.shelf.mode = 'error'; assert.equal((await t.forgetBackup()).code, 'backup-store-unreachable'); assert.equal(p.shelf.data.size, 1); p.shelf.mode = 'up'; assert.equal((await t.forgetBackup()).code, 'backup-forgotten'); assert.equal(p.shelf.data.size, 0); assert.equal((await t.restoreBackup(null, code)).advice.code, 'backup-not-found');
  assert.equal(said(await (await join(t)).vote('d')), 'not-sent backup-first again', 'its place is gone with it'); assert.equal(p.shelf.data.size, 0, 'and nothing was put there again'); await p.ready(t); assert.equal(said(await (await join(t)).vote('d')), 'ok'); await p.allHeld(); t.stop();
  ok('continueWithout(): requests go, and every start says so until there is a backup; S2 forgetBackup(): deleted, or "not deleted" when the store does not answer');
}
{ // I162: a new signing key, in the envelope before it goes
  const { io, p, d } = world(), chain = new Contracts(io), more: More = { ...QUICK, authority: chain.tools() }; let there = ''; const hooks: Hooks = {}; const s = await p.open(d, { more, hooks }); await p.ready(s); const c = await s.deploy(DEPLOY); assert.ok(c.ok); if (!c.ok) throw 0; await p.allHeld(); p.went.length = 0;
  const a = c.contractAddress, key = () => s.vault.getSigningKey(a as any) as Promise<any>, first = await key(); chain.at.set(a, { key: nameOf(first), counter: 0n }); const press = () => s.replaceAuthority({ contractAddress: a, compiledContract: DEPLOY.compiledContract }), n = sent(io).length;
  const nexts = async () => { let n = 0; for (const e of (await s.vault.list()).entries) if (e.privateStateId.startsWith(NEXT_KEY) && await s.vault.forContract(e.contractAddress).get(e.privateStateId) !== null) n++; return n; };
  for (const mode of down) { p.shelf.mode = mode; const r = await press(); assert.equal(said(r), 'not-sent backup-first again', mode); assert.equal(await nexts(), 0, 'the key that never went is not kept'); assert.deepEqual(await key(), first); } assert.equal(sent(io).length, n); p.shelf.mode = 'up';
  const mark = p.shelf.puts.length; const w = d.life.on; d.life.on = (what) => { if (what === 'hand over') there = p.shelf.text; }; assert.equal(said(await press()), 'ok'); d.life.on = w; assert.ok(p.shelf.puts.length > mark); const now = await key(); assert.notDeepEqual(now, first);
  const x = await p.open(new Device(io), { store: false, more }); assert.ok((await x.restoreBackup(there, [...p.codes][0])).ok); await until('the new key, from the envelope of that moment', async () => nameOf(await x.vault.getSigningKey(a as any)) === nameOf(now)); x.stop();
  const q = world(), chain2 = new Contracts(q.io), t = await q.p.open(q.d, { more: { authority: chain2.tools() } }); assert.equal(said(await t.replaceAuthority({ contractAddress: a, compiledContract: {} })), 'not-sent backup-first again', 'and it waits for the set-up as a request does'); t.stop(); s.stop();
  ok('I162: replaceAuthority(): the new key is in the envelope before it goes, a device lost at that moment gets it back; not written -> not sent, and the key drawn is dropped');
}

// ---------------------------------------------------------------- M9: who comes from 0.1.1-rc5 (its own code, from git)
{
  const { startCallGuard: startRc5 } = await rc5<{ startCallGuard: typeof startCallGuard }>('start/index.ts'), auto5 = await rc5<{ autoFile: typeof autoFile }>('start/autofile.ts');
  /** rc5's page on this device. */
  const old = async (io: ReturnType<typeof memoryWorld>, d: Device, paper?: Paper, hooks: Hooks = {}) => startRc5({ providers: fakeProviders(io, hooks), name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' }, { journal: d.journal, deployJournal: d.deploys, liveness: pageLiveness(d.locks), locks: d.locks, levelFactory: () => d.level, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks) as any, find: fakeFind(),
    ...(paper ? { autoFile: paper.file(d.life, auto5.autoFile) } : {}), timing: { waitMs: 1_500, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 } });
  { // a file with everything
    const { io, p, d } = world(), o = await old(io, d), c = await fresh(o); assert.ok((await c.vote('a')).ok); const f = await o.makeBackup(); assert.ok(f.ok); if (!f.ok) throw 0; p.codes.add(f.code); await wait(10); o.stop();
    const s = await p.open(d, { store: false }); await until('asked by the notice only', () => s.notices.at(-1) === 'backup-code-unconfirmed'); plain(s.texts.at(-1)!); assert.equal(said(await (await join(s)).vote('b')), 'ok'); assert.equal(s.needs.length, 0);
    const b = await s.setUpBackup(); assert.ok(b.ok && !b.confirmed && b.code === f.code, 'the same code'); const q = s.codeQuestion(); assert.ok((await s.confirmCode(f.code.split('-')[q.group - 1])).ok); await until('over', () => s.notices.at(-1) === null); s.stop();
    // the same person, and the app has a store from this version on: still not stopped, and the button moves the backup there
    const e = world(), oo = await old(e.io, e.d), cc = await fresh(oo); assert.ok((await cc.vote('a')).ok); const g = await oo.makeBackup(); assert.ok(g.ok); await wait(10); oo.stop();
    const t = await e.p.open(e.d); assert.equal(said(await (await join(t)).vote('b')), 'ok'); assert.equal(e.p.shelf.data.size, 0); e.p.went.length = 0; await e.p.ready(t); assert.equal(e.p.shelf.data.size, 1); assert.equal(said(await (await join(t)).vote('c')), 'ok'); assert.equal(await e.p.allHeld(), 1); t.stop();
  }
  ok('M9 a file with everything, made by rc5: requests go on; the code is asked for by the notice; with a store the button moves the backup there');
  for (const [onAsk, opts] of [['granted', {}], ['denied', {}], ['denied', { strict: false }]] as const) { // the automatic file: on, then paused
    const { io, p, d } = world(), paper = new Paper(), o = await old(io, d, paper), c = await fresh(o); const k = await o.keepBackup(); assert.ok(k.ok); if (!k.ok) throw 0; p.codes.add(k.code); assert.ok((await c.vote('a')).ok); await wait(60); o.stop();
    if (onAsk === 'granted') { const s = await p.open(d, { paper }); await until('the notice', () => s.notices.at(-1) === 'backup-code-unconfirmed'); assert.equal(said(await (await join(s)).vote('b')), 'ok'); assert.equal(await p.allHeld(), 1); assert.equal(s.needs.length, 0); assert.equal(paper.asked, 0); s.stop(); p.went.length = 0; }
    paper.permission = 'prompt'; paper.onAsk = onAsk; const t = await p.open(d, { paper, opts }); await until('paused', () => t.notices.at(-1) === 'auto-backup-paused'); const r = await (await join(t)).vote('c'); assert.equal(paper.asked, 1, 'asked with that press');
    assert.equal(said(r), onAsk === 'granted' ? 'ok' : 'strict' in opts ? 'ok behind' : 'not-sent backup-first again'); if (onAsk === 'granted') assert.equal(await p.allHeld(), 1); else await until('it stays said', () => t.notices.at(-1) === 'auto-backup-paused'); t.stop();
  }
  ok('M9 the automatic file of rc5: on -> requests go, in the file first; paused -> the press asks for the permission; refused -> nothing goes (strict: false: it does) and the notice stays');
  { // a state and never a backup
    const { io, p, d } = world(), o = await old(io, d), c = await fresh(o); assert.ok((await c.vote('a')).ok); o.stop(); const n = sent(io).length;
    const s = await p.open(d), v = await join(s); assert.equal(said(await v.vote('b')), 'not-sent backup-first again'); assert.equal(sent(io).length, n); await p.ready(s); assert.equal(said(await v.vote('b')), 'ok'); assert.equal(await p.allHeld(), 1); s.stop();
    // a file, and then a contract that is in none: the same
    const e = world(), oo = await old(e.io, e.d); await fresh(oo); assert.ok((await oo.makeBackup()).ok); await wait(10); await fresh(oo, SPEC2); oo.stop(); const t = await e.p.open(e.d, { store: false }); assert.equal(said(await (await join(t, SPEC2)).vote('b')), 'not-sent backup-first again'); assert.equal(said(await (await join(t)).vote('b')), 'not-sent backup-first again', 'a file that lacks a contract is no backup of this device'); t.stop();
  }
  ok('M9 a state and no backup (or a contract that is in none): stopped at the next request');
  { // open requests: settled, held, sent on again, cancelled, as before
    const { io, p, d } = world(), o = await old(io, d), c = await fresh(o); edit(io, (w) => { w.landOnSubmit = false; }); const r = await c.vote('a'); assert.ok(!r.ok); o.stop(); assert.equal(sent(io).length, 1);
    const s = await p.open(d), v = await join(s); const again = await v.vote('a'); assert.equal(again.advice.code, 'previous-call-open', said(again)); assert.equal(s.needs.length, 0, 'the open request is not stopped for the backup'); block(io); edit(io, (w) => { w.landOnSubmit = true; });
    const x = await v.vote('a'); assert.notEqual(x.advice?.code, 'backup-first', said(x)); assert.equal((await state(s)).votes, 1); assert.equal(sent(io).length, 1, 'found, not sent twice'); for (const y of s.recovered) await y.acknowledge?.(); await s.recover().then((rs) => Promise.all(rs.map((y) => y.acknowledge?.())));
    assert.equal(said(await v.vote('b')), 'not-sent backup-first again', 'the next new one is'); s.stop();
    // handed over and lost on the way, its bytes kept: the same transaction is sent on, with no backup; and a refused one of the wallet is told as before
    const e = world(), hooks: Hooks = { bytes: true }, oo = await old(e.io, e.d, undefined, hooks), cc = await fresh(oo); edit(e.io, (w) => { w.landOnSubmit = false; }); await cc.vote('a'); oo.stop(); const [tx] = sent(e.io); assert.ok(tx); edit(e.io, (w) => { w.mempool = {}; w.landOnSubmit = true; });
    const t = await e.p.open(e.d, { hooks: { bytes: true } }), w = await (await join(t)).vote('a'); assert.deepEqual(landed(e.io), [tx], `sent on: ${said(w)}`); assert.equal(said(w), 'already-done saved', 'and the press hears that it landed'); assert.equal((await state(t)).votes, 1); assert.equal(said(await (await join(t)).vote('b')), 'not-sent backup-first again'); t.stop();
  }
  ok('M9 an open request: found, told, sent on as before; only a new one is stopped');
}

// ---------------------------------------------------------------- killed before every write
for (const way of ['store', 'file window'] as const) for (const scene of ['request', 'deployment'] as const) {
  let cuts = 0, handed = 0, back = 0, on = 0;
  for (let at = 0; ; at++) {
    const { io, p, d } = world(), paper = way === 'store' ? undefined : new Paper(); let code = '', dev = d, address = scene === 'request' ? ADDR : '';
    const spec = () => ({ contractAddress: address, privateStateId: scene === 'request' ? SPEC.privateStateId! : OWNER, compiledContract: {} });
    /** What the person does, from wherever the last page stopped. */
    const live = async (s: Page) => {
      const b = await s.setUpBackup(); if (!b.ok) return; code = b.code; p.codes.add(code); if (!b.confirmed && !(await s.confirmCode(code)).ok) return;
      let call: any; if (scene === 'request') { const j = await s.join(SPEC), k = j.ok ? j : j.advice.code === 'state-missing' ? await s.joinAsNew(SPEC, { votes: 0, secret: MARK }) : j; if (!k.ok) return; call = k.contract.callTx; }
      else { const known = (await s.vault.list()).entries.find((e) => e.privateStateId === OWNER); if (known) { address = known.contractAddress; const j = await s.join(spec()); if (!j.ok) return; call = j.contract.callTx; } else { const r = await s.deploy(DEPLOY); if (!r.ok) return; address = r.contractAddress; call = r.contract.callTx; } }
      for (let i = 0; i < 2; i++) await call.vote('x');
    };
    const steps0 = d.life.steps.length; d.life.at = at; const open = p.open(d, paper ? { paper } : {}); await open.then(live).catch(() => {}); const died = d.life.dead; await wait(1); await open.then((s) => s.stop(), () => {});
    if (!died) { assert.ok(d.life.steps.length > 20 && steps0 === 0); assert.equal(said({ ok: sent(io).length >= 2 }), 'ok'); break; }
    cuts++; handed += await p.allHeld(); const there = paper ? paper.text : p.shelf.text, went = sent(io).length;
    // the device is gone: another one, with the code (and the file)
    if (went) { // (on a copy of the world, for the same device goes on below)
      const io2 = memoryWorld(), p2 = new Person(io2); io2.write(structuredClone(io.read())); p2.shelf.data = new Map(p.shelf.data); p2.shelf.n = p.shelf.n; p2.codes = p.codes;
      const x = await p2.open(new Device(io2), paper ? { paper: Object.assign(new Paper(), { text: there }) } : {}); const r = paper ? await x.restoreBackup(there, code) : await x.restoreBackup(null, code); assert.ok(r.ok, `cut ${at} (${d.life.steps.at(-1)}): ${r.advice.code}`); await x.recover();
      const e = (await x.vault.list()).entries.find((y) => y.contractAddress === (address || y.contractAddress) && !y.privateStateId.startsWith(NEXT_KEY)); assert.ok(e, `cut ${at}: nothing came back`); const st = await x.vault.forContract(e!.contractAddress).get(e!.privateStateId) as any;
      assert.equal(st.votes ?? 0, landed(io2).length - (scene === 'request' ? 0 : 1), `cut ${at} (${d.life.steps.at(-1)}): the state of another device`); back++; x.stop();
    }
    // or the same device, opened again
    {
      dev = await d.died(); p.keys.set(dev, p.keys.get(d) ?? null); p.went.length = 0; const s = await p.open(dev, paper ? { paper } : {}); await s.recover(); await live(s); await live(s); await p.allHeld();
      assert.ok(!s.notices.includes('changed-elsewhere'), `cut ${at}: its own envelope taken for another device's`); assert.ok(sent(io).length >= 2, `cut ${at} (${d.life.steps.at(-1)}): it goes on`); if (address) assert.equal((await state(s, spec())).votes ?? 0, landed(io).length - (scene === 'request' ? 0 : 1)); s.stop(); on++;
    }
  }
  ok(`${way}, first ${scene}: killed before each of ${cuts} writes: ${handed} hand-overs, every one in the envelope that was there; ${back} of ${back} brought back on a new device with the ${way === 'store' ? 'code alone' : 'file and the code'}; the same device goes on ${on} of ${cuts} times`);
}
process.exit(0);
