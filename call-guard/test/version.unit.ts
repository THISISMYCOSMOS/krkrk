// I234: the shape of the private data changes with a version of the app: join(spec, { version, migrate }). The data of a device that was not here for a while,
// a tab with the old code that is still open, a backup from before or after the change, a second device, a deployment, a cut, and an old store that is moved in.
// The last test walks through all of it at random. A store, a journal and a backup of a format that this version does not know: test/format.unit.ts.
//   node test/version.unit.ts [part of a name]        SEED=<n> ROUNDS=<n> for the walk
import './virtual-level.ts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { JoinResult, StartSession } from '../start/index.ts';
import { bare, edit, fakeProviders } from './start.fixture.ts';
import { minutesLeft } from '../start/sides.ts';
import { PW, pageLiveness } from './deploy.fixture.ts';
import { openBox } from '../portable/index.ts';
import { sealPayload } from '../portable/inner.ts';
import { DEPLOY, Fault, PayDevice, SPEC, World, block, codeOf, expire, rawVault, rejected, sentence, textCode, until, wait, type Page } from './situations.fixture.ts';
import { after } from './backup-first.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const A = SPEC.contractAddress, ID = SPEC.privateStateId!;
/** The app's versions: 0 gave no number and has no `n`; each later one writes its own into the state, and cannot work with another. */
const N = (s: any): number => s?.n ?? 0;
class Shape extends Error {}
const migrate = (to: number, seen?: string[]) => (s: any, from: number) => { seen?.push(`${from}>${to}`); if (N(s) !== from) throw new Shape(`the state is of ${N(s)}, and call-guard said ${from}`); return { ...s, n: to, [`v${to}`]: `from ${from}` }; };
const opts = (v: number, seen?: string[]) => (v ? { version: v, migrate: migrate(v, seen) } : {});
/** A page of version v: its circuit takes a state of its own version only. */
const works = (p: Page, v: number) => { p.f.nextState = (cur: any) => { if (N(cur) !== v) throw new Shape(`the code of version ${v} was given a state of ${N(cur)}`); return { ...cur, votes: cur.votes + 1 }; }; return p; };
const join = async (p: Page, v: number, seen?: string[]): Promise<JoinResult> => { works(p, v); const j = await p.s.join(SPEC, opts(v, seen) as any); if (j.ok) p.c = j.contract; return j; };
const said = (j: JoinResult) => (j.ok ? 'ok' : `${j.advice.code} ${textCode(bare(j.advice.text).replace(/\d\d:\d\d/, '{at}').replace(/\d+/, '{min}')) ?? ''}`.trim());
const okay = async (p: Page, v: number, seen?: string[]) => { const j = await join(p, v, seen); assert.ok(j.ok, `${said(j)} ${(j as any).error} ${(j as any).error?.cause}`); return j.contract; };
const stored = async (p: Page): Promise<any> => rawVault(p.s.vault).forContract(A).get(ID), number = async (p: Page) => (await rawVault(p.s.vault).meta(A, ID))?.shape ?? 0;
/** The number says what the state is. */
const fits = async (p: Page) => { const s = await stored(p); assert.equal(await number(p), N(s), 'the number is not the one of the stored state'); return s; };
const press = async (p: Page, x: unknown = 1n): Promise<any> => p.c!.callTx.reveal(x);
/** A device whose person has a backup and has pressed `votes` times with version v. */
async function used(v: number, votes = 1, w = new World()) {
  const p = works(await w.page(), v); w.code = await w.p.ready(p.s); const j = await p.s.joinAsNew(SPEC, { votes: 0, secret: 's', ...(v ? { n: v } : {}) }, v ? { version: v } : {}); assert.ok(j.ok); p.c = j.contract;
  for (let i = 0; i < votes; i++) assert.ok((await press(p, BigInt(100 + i))).ok); await fits(p); return { w, p };
}
const leave = (p: Page) => { p.s.stop(); p.closed = true; };
/** What an old page may do to it: nothing. */
const same = async (p: Page, f: () => Promise<unknown>) => { const was = JSON.stringify(await rawVault(p.s.vault).meta(A, ID)); await f(); assert.equal(JSON.stringify(await rawVault(p.s.vault).meta(A, ID)), was, 'the old page wrote'); };
const OLD = 'app-outdated pageOld';
test('the next version of the app opens it: the data is changed once, and the page after it finds it so', async () => {
  const { w, p } = await used(0, 2), seen: string[] = []; leave(p); const q = await w.page(p.d); await okay(q, 2, seen); assert.deepEqual(await fits(q), { votes: 2, secret: 's', n: 2, v2: 'from 0' }); assert.ok((await press(q)).ok); assert.equal((await fits(q)).votes, 3); leave(q);
  const r = await w.page(p.d); await okay(r, 2, seen); assert.deepEqual(seen, ['0>2']); leave(r); const t = await w.page(p.d); await okay(t, 5, seen); assert.deepEqual(seen, ['0>2', '2>5']); assert.ok((await press(t, 2n)).ok); assert.equal((await fits(t)).n, 5); w.stop();
});
test('the first state has the number of the version that made it: given, or the one join() was called with before', async () => {
  const w = new World(), p = works(await w.page(), 3); w.code = await w.p.ready(p.s); const none = await join(p, 3); assert.equal(said(none), 'state-missing state-missing'); const j = await p.s.joinAsNew(SPEC, { votes: 0, secret: 's', n: 3 }); assert.ok(j.ok); assert.equal((await fits(p)).n, 3); p.c = j.contract; assert.ok((await press(p)).ok);
  // it is there: joinAsNew() goes on with it, brought to this version
  leave(p); const q = works(await w.page(p.d), 4), k = await q.s.joinAsNew(SPEC, { never: true }, opts(4)); assert.ok(k.ok); assert.deepEqual([(await fits(q)).n, (await stored(q)).votes], [4, 1]); w.stop();
});
test('a tab with the old code is open: it sends nothing and writes nothing, whatever is pressed there, and says to load it again', async () => {
  for (const v of [0, 2]) {
    const { w, p: old } = await used(v), q = await w.page(old.d); await okay(q, v + 1); const n = w.all().length, c = old.c!, mine = old.s.vault.forContract(A as any), had = await mine.get(ID) as any; w.p.shelf.puts.length = 0;
    await same(q, async () => {
      for (const [name, f] of Object.entries<() => Promise<any>>({ call: () => press(old), again: () => press(old), named: () => c.callTxWith({ requestId: 'x' }).reveal(1n), patched: () => c.callTxWith({ patchState: (s) => ({ ...s, x: 1 }) }).reveal(1n), batch: () => c.batch([{ circuit: 'reveal', args: [1n] }, { circuit: 'claimItem', args: [1n] }]), steps: () => c.steps('s', { a: (x) => x.callTx.reveal(1n) }) })) {
        const r = await f(); assert.equal(r.ok, false, name); assert.deepEqual([r.status, r.sendAgain, r.advice.code, textCode(r.advice.text)], ['not-sent', false, 'app-outdated', 'pageOld'], name); sentence(r.advice);
      }
      assert.equal(said(await old.s.join(SPEC, opts(v) as any)), OLD); assert.equal(said(await old.s.join(SPEC)), OLD); assert.equal(said(await old.s.joinAsNew(SPEC, { votes: 0 })), OLD); assert.equal(await old.s.undoChange(SPEC), false);
      for (const f of [() => mine.set(ID, { ...had, x: 1 }), () => mine.remove(ID), () => mine.clear(), () => old.s.vault.clearAll(), () => old.s.vault.update(A, ID, (x: any) => ({ ...x, x: 1 }))]) await assert.rejects(f(), (e: any) => e.name === 'VaultOutdatedError');
    });
    assert.equal(w.all().length, n, 'nothing went'); assert.equal((await old.s.guard.pending()).entries.length, 0); assert.ok((await press(q, 2n)).ok, 'the new page goes on'); assert.equal((await fits(q)).votes, 2); w.stop();
  }
});
test('the old tab is in the middle of a request: the new page waits for it, and changes the data after it is settled', async () => {
  const { w, p: old } = await used(0); w.later(); const one = press(old), seen: string[] = []; await until('it is out', () => w.all().length === 2); const q = await w.page(old.d, { timing: { contractWaitMs: 2_000 } }), j = join(q, 2, seen); await wait(120); assert.deepEqual(seen, []); assert.equal(await number(q), 0);
  block(w.io); w.later(false); const r = await j; assert.equal(said(r), 'ok', String((r as any).error)); assert.deepEqual(await fits(q), { votes: 2, secret: 's', n: 2, v2: 'from 0' }); await one; assert.equal((await press(old, 3n)).advice.code, 'app-outdated'); w.stop();
});
test('I800 a press that was cancelled while its build was slow: the build that goes on is given nothing any more, not the state of the version that came after it, and nothing is written or sent', async () => {
  for (const kind of ['call', 'patched', 'batch', 'step']) {
    const { w, p: first } = await used(0); leave(first); const f = new Fault(), sdk: any = w.env(first.d, f, w.hooksOf(first.d, f)).sdk, rows: any[] = []; let free!: () => void, slow: Promise<void> | undefined, ended: Promise<unknown> | undefined;
    // (midnight-js asks the indexer for the contract first and reads the private state after that)
    const old = works(await w.page(first.d, { f, opts: { onChange: (r: any[]) => rows.push(...r) }, timing: { stallMs: 20 }, env: { sdk: { ...sdk, createUnprovenCallTx: (p: any, o: any) => { const r = (async () => { if (slow) await slow; return sdk.createUnprovenCallTx(p, o); })(); if (slow) ended = r.then(() => 'made', (e) => e); return r; } } } }), 0);
    await okay(old, 0); slow = new Promise<void>((r) => { free = r; }); const n = w.all().length, c = old.c!;
    const one = ({ call: () => press(old), patched: () => c.callTxWith({ patchState: (s) => ({ ...s, x: 1 }) }).reveal(1n), batch: () => c.batch([{ circuit: 'reveal', args: [1n] }, { circuit: 'claimItem', args: [1n] }]), step: () => c.steps('s', { a: (x) => x.callTx.reveal(1n) }) } as Record<string, () => Promise<any>>)[kind]();
    await until('it builds, and a button that stops it', () => !!ended && rows.some((r) => r.cancel)); await rows.findLast((r) => r.cancel).cancel(); const r = await one; assert.deepEqual([r.ok, r.advice.code], [false, 'cancelled'], kind);
    const q = await w.page(first.d); await okay(q, 1); assert.ok((await press(q, 9n)).ok); const now = await fits(q), all = w.all().length; assert.equal(now.n, 1); free(); slow = undefined;
    const e: any = await ended; assert.notEqual(e, 'made', kind); assert.ok(!(e instanceof Shape), `${kind}: ${e.message}`); await wait(20); assert.deepEqual(await fits(q), now); assert.equal(w.all().length, all); assert.equal(all, n + 1); assert.deepEqual((await old.s.guard.pending()).entries.filter((x) => x.landed === undefined), []); assert.ok((await press(q, 10n)).ok); w.stop();
  }
});
test('I800 patchState or migrate() of a page with older code that ends only after a later version came: what it gives is stored nowhere', async () => {
  { const { w, p: first } = await used(0); leave(first); const rows: any[] = [], old = works(await w.page(first.d, { opts: { onChange: (r: any[]) => rows.push(...r) }, timing: { stallMs: 20 } }), 0); await okay(old, 0); let free!: (x: any) => void, had: any; const one = old.c!.callTxWith({ patchState: ((s: any) => { had = s; return new Promise((r) => { free = r; }); }) as any }).reveal(1n) as Promise<any>;
    await until('a button', () => !!had && rows.some((r) => r.cancel)); await rows.findLast((r) => r.cancel).cancel(); assert.equal((await one).advice.code, 'cancelled'); const q = await w.page(first.d); await okay(q, 1); const now = await fits(q); free({ ...had, x: 1 }); await wait(20); assert.deepEqual(await fits(q), now); w.stop(); }
  { const { w, p: first } = await used(0); leave(first); const rows: any[] = [], old = works(await w.page(first.d, { opts: { onChange: (r: any[]) => rows.push(...r) }, timing: { stallMs: 20 } }), 1); let free!: () => void, asked = 0;
    const j = old.s.join(SPEC, { version: 1, migrate: async (s: any) => { asked++; await new Promise<void>((r) => { free = r; }); return { ...s, n: 1 }; } } as any); await until('migrate() runs', () => asked === 1); const q = await w.page(first.d), no = await join(q, 2); assert.ok(no.ok, 'the lock of the first one is let go when migrate() has not answered for 30 s'); assert.equal(said(await j), 'app-bug migrateFailed'); const now = await fits(q); assert.equal(now.n, 2); free(); await wait(20); assert.deepEqual(await fits(q), now); w.stop(); }
});
test('a request that was cut off, or refused, can still land: nothing is changed until that is over, and the person reads why', async () => {
  for (const refused of [false, true]) {
    const { w, p } = await used(0); w.later(); if (refused) p.f.submit = () => { throw rejected(); }; const r = await press(p); assert.ok(!r.ok); const seen: string[] = []; leave(p);
    const q = await w.page(p.d, { timing: { contractWaitMs: 60 } }), j = await join(q, 2, seen); assert.equal(said(j), 'previous-call-open versionWaits'); sentence((j as any).advice); assert.match((j as any).advice.text, /about 1[12] minutes at most, until \d\d:\d\d/); assert.deepEqual([seen, await number(q)], [[], 0]);
    if (!refused) { block(w.io); await okay(q, 2, seen); assert.equal((await fits(q)).votes, 2); } else { expire(w.io); await okay(q, 2, seen); assert.equal((await fits(q)).votes, 1); } assert.deepEqual(seen, ['0>2']); w.stop();
  }
});
test('I554: the request of another tab stands at the proof server or at the wallet: nothing was sent, so no time is promised, and it is said where it ends; so for a deployment', async () => {
  for (const at of ['prove', 'window'] as const) {
    const { w, p } = await used(0); w.stallMs = 20; const n = w.all().length, hits = w.hits; p.f[at] = w.never('no answer'); void press(p); await until('it stands there', () => w.hits > hits); const q = await w.page(p.d, { timing: { contractWaitMs: 60 } });
    for (let i = 0; i < 2; i++) { const j = await join(q, 2); assert.equal(said(j), 'previous-call-open versionHeld', at); sentence((j as any).advice); assert.doesNotMatch((j as any).advice.text, /minutes/); await wait(30); }
    await until('a cancel there', () => p.s.rows.some((r) => r.cancel)); await p.s.rows.findLast((r) => r.cancel)!.cancel!(); p.f.calm(); await until('it goes on', async () => (await join(q, 2)).ok); assert.equal(w.all().length, n); w.stop();
  }
  const w = new World(); w.stallMs = 20; const a = await w.page(); w.code = await w.p.ready(a.s); a.f.prove = w.never('no answer'); void a.s.deploy({ ...DEPLOY, privateStateId: 'owner1' }); await until('asked', () => w.hits > 0);
  const b = await w.page(a.d), row = [...b.s.recovered, ...await b.s.recover()].find((r) => r.deployment)!; assert.equal(textCode(row.advice.text), 'deployElsewhere', row.advice.text); sentence(row.advice); const more: any = await b.s.deploy({ ...DEPLOY, privateStateId: 'owner1' }); assert.equal(textCode(more.advice.text), 'deployRunning', more.advice.text); w.stop();
});
test('I462 how many minutes at most is read off the request that is waited for, by the chain\'s clock: a device whose clock was ahead, and the same sentence later', async () => {
  const { w, p } = await used(0), b: any = await p.s.makeBackup(); assert.ok(b.ok, b.advice.text); w.later(); edit(w.io, (x) => { x.chainTime += 20 * 60_000; }); assert.ok(!(await press(p)).ok); edit(w.io, (x) => { x.chainTime -= 20 * 60_000; }); leave(p);
  const told = async (go: (q: Page) => Promise<any>) => { const q = await w.page(p.d, { timing: { contractWaitMs: 60 } }), r = await go(q); assert.ok(!r.ok); leave(q); const [, min, at] = /about (\d+) minutes at most.*until (\d\d:\d\d)/.exec(r.advice.text) ?? [], end = new Date(Date.now() + Number(min) * 60_000); assert.ok(min, r.advice.text); assert.ok(Math.abs((Number(at.slice(0, 2)) * 60 + Number(at.slice(3)) - end.getHours() * 60 - end.getMinutes() + 2160) % 1440 - 720) <= 1, r.advice.text); return Number(min); };
  const version = () => told((q) => join(q, 2)), one = await version(); assert.ok(one >= 30 && one <= 32, `${one} minutes: its time is 30 minutes and the margin away`);
  edit(w.io, (x) => { x.chainTime += 13 * 60_000; }); assert.equal(await version(), one - 13); assert.equal(await told((q) => q.s.restoreBackup(b.file, b.code)), one - 13, 'the backup says the same'); edit(w.io, (x) => { x.chainTime += 13 * 60_000; }); assert.equal(await version(), one - 26);
  assert.equal(await minutesLeft({ observe: () => new Promise(() => {}) } as any, [{ txIds: ['a'], ttl: new Date(Date.now() + 60_000).toISOString() }], { marginMs: 0, usual: 12 }), 12, 'the chain does not say: never less than the most it can be');
  assert.equal(await minutesLeft({} as any, [{}], { marginMs: 0, usual: 12 }), 12, 'nothing of it has an end yet'); expire(w.io); const q = await w.page(p.d); await okay(q, 2); w.stop();
});
test('two new tabs at once, and the app writes meanwhile: changed once, from what is stored', async () => {
  const { w, p } = await used(0); leave(p); const seen: string[] = [], [a, b] = await Promise.all([w.page(p.d), w.page(p.d)]); await Promise.all([okay(a, 2, seen), okay(b, 2, seen)]); assert.deepEqual(seen, ['0>2']); assert.ok((await press(a)).ok); assert.ok((await press(b, 2n)).ok); assert.equal((await fits(a)).votes, 3);
  leave(a); leave(b); const c = works(await w.page(p.d), 3); let n = 0; const j = await c.s.join(SPEC, { version: 3, migrate: async (s, from) => { if (!n++) await rawVault(c.s.vault).update(A, ID, (x: any) => ({ ...x, added: 'meanwhile' })); assert.equal((await c.s.vault.forContract(A as any).get(ID) as any).votes, 3); return { ...migrate(3)(s, from) }; } }); // (it may look into the store, too)
  assert.ok(j.ok, String((j as any).error)); assert.deepEqual([n, (await fits(c)).added], [2, 'meanwhile']); w.stop();
});
test('migrate() that throws, gives nothing or gives what cannot be kept: nothing is stored, and it is the app\'s error', async () => {
  const { w, p } = await used(0); leave(p); const q = works(await w.page(p.d), 2);
  for (const m of [() => { throw new Error('boom'); }, () => undefined, () => null, async () => ({ f: () => 1 }), (s: any) => { s.votes = 99; throw new Error('and it wrote into what it was given'); }]) { const j = await q.s.join(SPEC, { version: 2, migrate: m as any }); assert.equal(said(j), 'app-bug migrateFailed'); sentence((j as any).advice); assert.deepEqual(await fits(q), { votes: 1, secret: 's' }); }
  const k = await q.s.joinAsNew(SPEC, {}, { version: 3 }); assert.equal(said(k), 'app-bug migrateFailed', 'the last one given, that throws'); await okay(q, 2); w.stop();
  for (const [o, re] of [[{ version: 0, migrate() {} }, /from 1 on/], [{ version: 1.5, migrate() {} }, /whole number/], [{ version: 1 }, /migrate must be a function/], [{ migrate() {} }, /version must be/]] as const) await assert.rejects(q.s.join(SPEC, o as any), re);
  await assert.rejects(q.s.join({ contractAddress: A, compiledContract: {} }, opts(1) as any), /this contract has none/); await assert.rejects(q.s.deploy({ ...DEPLOY, version: -1 } as any), /from 1 on/);
});
test('the change can be taken back, and is made again', async () => {
  const { w, p } = await used(0); leave(p); const q = await w.page(p.d); await okay(q, 2); assert.equal(await q.s.undoChange(SPEC), true); assert.deepEqual(await fits(q), { votes: 1, secret: 's' });
  await assert.rejects(q.s.vault.update(A, ID, (x: any) => x), /join\(\) again/); const r = await press(q); assert.ok(r.ok, 'a press brings it to this version, too'); assert.deepEqual(await fits(q), { votes: 2, secret: 's', n: 2, v2: 'from 0' }); w.stop();
});
test('a backup from before the change on a new device, and on this one: brought to the version of the page, at join() or at the next press', async () => {
  const { w, p } = await used(0); const file = await p.s.makeBackup(); assert.ok(file.ok); leave(p);
  const q = works(await w.page(new PayDevice(w.bank), { store: false }), 2); assert.ok((await q.s.restoreBackup(file.file, w.code)).ok); assert.equal(await number(q), 0); await okay(q, 2); assert.equal((await fits(q)).votes, 1);
  // a page that is attached, and gets newer data of the old version from a file: pressed on without join()
  const x = await used(2), old = works(await x.w.page(new PayDevice(x.w.bank), { store: false }), 2); const f0 = await x.p.s.makeBackup(); assert.ok(f0.ok); assert.ok((await old.s.restoreBackup(f0.file, x.w.code)).ok); await okay(old, 2); leave(x.p);
  const n = await x.w.page(x.p.d, { store: false }); await okay(n, 3); const f1 = await n.s.makeBackup(); assert.ok(f1.ok, (f1 as any).advice?.code); assert.ok((await old.s.restoreBackup(f1.file, x.w.code)).ok); assert.equal(await number(old), 3); assert.equal((await press(old)).advice.code, 'app-outdated'); assert.equal(said(await join(old, 2)), OLD); await okay(old, 3); assert.ok((await after(() => press(old))).ok); assert.equal((await fits(old)).votes, 2); w.stop(); x.w.stop();
});
test('two devices bring the same data to the new version, each by itself: that is one step, not two histories', async () => {
  const { w, p } = await used(0), file = await p.s.makeBackup(); assert.ok(file.ok); leave(p); const b = await w.page(new PayDevice(w.bank), { store: false }); assert.ok((await b.s.restoreBackup(file.file, w.code)).ok); await okay(b, 2); const a = await w.page(p.d, { store: false }); await okay(a, 2);
  const f = await b.s.makeBackup(); assert.ok(f.ok); const r = await a.s.restoreBackup(f.file, w.code); assert.equal(r.advice.code, 'backup-same', r.advice.text); assert.ok((await after(() => press(b))).ok); const g = await b.s.makeBackup(); assert.ok(g.ok); const s = await a.s.restoreBackup(g.file, w.code); assert.equal(s.advice.code, 'restored'); assert.equal((await fits(a)).votes, 2); w.stop();
});
test('a page that dies at any write of the change: the next one has the old state or the new one, with its number, and goes on', async () => {
  let cuts = 0;
  for (let k = 1; k < 40; k++) {
    const { w, p } = await used(0); leave(p); const q = works(await w.page(p.d), 2); let left = k; const { life } = q.d; life.on = () => { if (--left === 0) { life.dead = true; life.on = undefined; throw new Error('killed'); } };
    const j = await Promise.race([q.s.join(SPEC, opts(2) as any).catch(() => null), until('dead', () => life.dead, 10_000).then(() => null)]); life.on = undefined; if (!life.dead) { assert.ok(j?.ok); w.stop(); break; } cuts++;
    const seen: string[] = [], r = await w.again(q), had = await fits(r); await okay(r, 2, seen); assert.deepEqual(seen, N(had) ? [] : ['0>2']); assert.deepEqual(await fits(r), { votes: 1, secret: 's', n: 2, v2: 'from 0' }); assert.ok((await press(r)).ok); w.stop();
  }
  assert.ok(cuts >= 4, `${cuts} cuts`);
});
test('a power cut takes the store back to before the change: the second copy has the state and its number', async () => {
  const { w, p } = await used(0); leave(p); const level = await w.disk(p.d), q = await w.page(p.d); await okay(q, 2); const r = await w.again(q, { level }), seen: string[] = []; await okay(r, 2, seen); assert.deepEqual(seen, []); assert.equal((await fits(r)).n, 2); w.stop();
});
test('a deployment: the first state has the number, also when another page or another device brings it to its end', async () => {
  for (const other of [false, true]) {
    const w = new World(), p = await w.page(), code = await w.p.ready(p.s), spec = { ...DEPLOY, privateStateId: 'own', version: 2 } as any; w.later(); const r: any = await p.s.deploy(spec); assert.ok(!r.ok); leave(p); block(w.io); w.later(false); const { address } = w.deploys[0];
    const q = await w.page(other ? new PayDevice(w.bank) : p.d); if (other) { w.disks.set(q.d, new Map()); assert.ok((await q.s.restoreBackup(null, code)).ok); } const at = { ...SPEC, contractAddress: address, privateStateId: 'own' }, m = await rawVault(q.s.vault).meta(address, 'own'); assert.equal(m?.shape, 2);
    assert.equal(said(await q.s.join(at)), OLD); assert.equal(said(await q.s.join(at, { version: 2, migrate: () => { throw new Error('not asked'); } })), 'ok'); w.stop();
  }
  const w = new World(), p = await w.page(undefined, { opts: { backup: 'remind' } }), d = await p.s.deploy({ ...DEPLOY, version: 2 } as any); assert.ok(d.ok); works(p, 0); p.f.nextState = (x: any) => x; assert.ok((await d.contract.callTx.reveal(1n)).ok, 'the page that made it works with it'); w.stop();
});
test('work in steps that the old version began goes on in the new one, and nothing goes twice', async () => {
  const { w, p } = await used(0), work = { a: (c: any) => c.callTx.reveal(11n), b: (c: any) => c.callTx.claimItem(12n) }; const seen: string[] = []; let n = 0; p.f.submit = () => { if (++n === 2) w.later(); }; const r: any = await p.c!.steps('settle', work); assert.deepEqual([r.ok, r.step], [false, 2]); leave(p);
  block(w.io); w.later(false); const q = await w.page(p.d); await okay(q, 2, seen); const s: any = await q.c!.steps('settle', work); assert.ok(s.ok, codeOf(s)); assert.deepEqual([w.landed('reveal(11)').length, w.landed('claimItem(12)').length, seen, (await fits(q)).votes], [1, 1, ['0>2'], 3]); w.stop();
});
test('on Node: the service is started with the next version of its code; the old one stops there', async () => {
  const { CODE, openNode, SPEC: AT, handed } = await import('./node.fixture.ts'), root = await mkdtemp(path.join(tmpdir(), 'cg-version-')), at = { world: path.join(root, 'world'), dir: path.join(root, 'data'), hooks: { nextState: (cur: any) => ({ ...cur, votes: cur.votes + 1 }) } as any }, seen: string[] = []; await mkdir(at.world, { recursive: true });
  const a = await openNode(at, { recoveryCode: CODE, backup: 'remind' }), j = await a.joinAsNew(AT, { votes: 0, secret: 's' }); assert.ok(j.ok); assert.ok((await j.contract.callTx.reveal(1n)).ok); a.stop();
  const b = await openNode(at, { recoveryCode: CODE, backup: 'remind' }), k = await b.join(AT, opts(2, seen) as any); assert.ok(k.ok, String((k as any).error)); assert.ok((await k.contract.callTx.reveal(2n)).ok); assert.deepEqual([seen, await b.vault.forContract(AT.contractAddress as any).get(AT.privateStateId!)], [['0>2'], { votes: 2, secret: 's', n: 2, v2: 'from 0' }]); b.stop();
  const c = await openNode(at, { recoveryCode: CODE, backup: 'remind' }), l = await c.join(AT); assert.equal(said(l), OLD); c.stop(); assert.equal(handed(at.world).length, 2);
  await rm(root, { recursive: true, force: true });
});
test('at random: pages of four versions on two devices, cuts, backups, restores, the change taken back, and calls that land late', async () => {
  const seed0 = Number(process.env.SEED ?? randomBytes(3).readUIntBE(0, 3)), rounds = Number(process.env.ROUNDS ?? 12), n: Record<string, number> = {}, count = (k: string) => { n[k] = (n[k] ?? 0) + 1; };
  for (let k = 0; k < rounds; k++) {
    let x = Math.imul(seed0 + k, 2654435761) >>> 0; const rnd = (m: number) => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return Math.floor((x / 2 ** 32) * m); }, pick = <T>(l: T[]) => l[rnd(l.length)], log: string[] = [];
    try {
      const { w, p } = await used(0), o = { store: false, opts: { backup: 'remind' }, timing: { contractWaitMs: 20 } }, other = works(await w.page(new PayDevice(w.bank), o), 0), live = [[{ p, v: 0 }], [{ p: other, v: 0 }]]; let file: File | undefined, top = 0;
      const first = await p.s.makeBackup(); assert.ok(first.ok); assert.ok((await other.s.restoreBackup(first.file, w.code)).ok); await join(other, 0); // (both have the data)
      const open = async (l: { p: Page; v: number }[]) => { const v = pick([top, top + 1, top + 1, Math.max(0, top - 1), 0]), q = works(await w.page(l.at(-1)!.p.d, o), v); l.push({ p: q, v }); top = Math.max(top, v); await joins(q, v); };
      /** Devices whose app wrote into its data while a request was under way: when that one lands, only the person can say which of the two counts, and OK ends it. */ const wrote = new Set<object>();
      const joins = async (q: Page, v: number): Promise<unknown> => { const was = await number(q), has = (await stored(q)) !== null, j = await join(q, v), who = live.find((l) => l.some((z) => z.p === q))!; log.push(`  v${v} on ${has ? was : 'nothing'}: ${said(j)}`); if (!has) return assert.equal(j.ok, false); if (was > v) { assert.equal(said(j), OLD); count('a page that is too old'); } else if (j.ok) { assert.equal(await number(q), v); if (was !== v) count(`${v - was} up`); } else if (wrote.has(who) && said(j) === 'landed-but-changed versionPerson') { sentence(j.advice); assert.ok(j.acknowledge, 'nothing to press'); await j.acknowledge(); wrote.delete(who); count('a request the person had to decide'); return joins(q, v); } else assert.equal(said(j), 'previous-call-open versionWaits'); };
      for (let i = 0; i < 16; i++) {
        const i0 = rnd(2), l = live[i0], what = pick(['open', 'open', 'press', 'press', 'join', 'write', 'late', 'lands', 'close', 'patch', 'cut', 'backup', 'restore', 'undo']); let y = pick(l.filter((z) => !z.p.closed)); log.push(`${what} ${i0 + 1} ${y ? `v${y.v}` : ''}`);
        if (what === 'open' || !y) { await open(l); y = l.at(-1)!; }
        else if (what === 'join') await joins(y.p, y.v);
        else if (what === 'late') w.later(); else if (what === 'lands') { block(w.io); w.later(false); } else if (what === 'close') { if (l.filter((z) => !z.p.closed).length > 1) leave(y.p); }
        else if (what === 'cut') { for (const z of l) if (!z.p.closed && z !== y) leave(z.p); const q = await w.again(y.p, o); l.splice(0, l.length, y = { p: works(q, y.v), v: y.v }); await joins(q, y.v); count('a cut'); }
        else if (what === 'backup') { const r = await y.p.s.makeBackup(); if (r.ok) { file = r.file; w.code = r.code; log.push(`  of ${await number(y.p)}`); } }
        else if (what === 'restore') { if (!file) continue; let r: any = await y.p.s.restoreBackup(file, w.code); if (r.choose) r = await r.choose(pick(['backup', 'device'])); log.push(`  ${r.advice.code}`); if (r.ok) count('a restore'); }
        else if (what === 'undo') { const was = await number(y.p), done = await y.p.s.undoChange(SPEC); if (was > y.v) assert.equal(done, false); if (done && await number(y.p) !== was) count('a change taken back'); }
        else if (what === 'write') { const was = await number(y.p), has = (await stored(y.p)) !== null, done = await y.p.s.vault.update(A, ID, (s: any) => { assert.equal(N(s), y!.v, 'the app was given a state of another version'); return { ...s, w: i }; }, { mustExist: true }).then(() => true, (e) => { if (e instanceof assert.AssertionError) throw e; return false; }); assert.equal(done, has && was === y.v); if (done && (await y.p.s.guard.pending()).entries.length) wrote.add(l); }
        else if (y.p.c) { const was = await number(y.p), sent = w.all().length, r = what === 'patch' ? await y.p.c.callTxWith({ patchState: (s) => { assert.equal(N(s), y!.v, 'patchState was given a state of another version'); return { ...s, patched: i }; } }).reveal(BigInt(1000 + i)) : await press(y.p, BigInt(1000 + i)); log.push(`  ${codeOf(r)}`); assert.ok(!(r.error?.cause instanceof Shape) && !(r.error instanceof Shape), 'the circuit was given a state of another version'); if (was > y.v) { assert.equal(w.all().length, sent, 'an old page sent'); count('a press on an old page'); } }
        const s = await fits(y.p); if (s) assert.equal(s.secret, 's'); log.push(`    now ${await number(y.p)}`);
      }
      w.stop();
      if (process.env.SHOW) console.log(log.join('\n'));
    } catch (e) { console.log(`SEED=${seed0 + k} ROUNDS=1\n${log.join('\n')}`); throw e; }
  }
  console.log(`   ${rounds} walks (SEED=${seed0}): ${Object.entries(n).map(([a, b]) => `${a} ${b}`).join(', ')}`);
});

for (const [name, f] of tests) { const t = performance.now(); try { await f(); console.log(`ok I234 ${name} (${Math.round(performance.now() - t)} ms)`); } catch (e) { console.log(`FAIL ${name}`); console.log(e); process.exitCode = 1; } }
