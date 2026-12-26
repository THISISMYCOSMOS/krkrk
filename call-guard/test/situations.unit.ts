// The situation table of docs/COMPLETION-CRITERIA-V7.md, criterion 13, for the start path: every request a person can press (test/situations.fixture.ts ACTS) in
// every situation something went wrong in so far. One line per cell: `ok [b.<row>.<column>] hits=<how often the situation really occurred> says=<what the person
// was told, in order>`, or `RED [...]` with what is wrong. The rows that are no request (backup, restore...) are in test/situations.more.unit.ts, Node's in
// test/situations.node.unit.ts. What every cell checks, besides its own: nothing took effect twice; what took effect is on the device; "not sent" sent nothing, "done"
// is in a block; every answer carries one sentence; following the sentences ends with the request in effect once.
//   node test/situations.unit.ts [part of an id...]        TRACE=1: the stack of what is red
import assert from 'node:assert/strict';
import { ACTS, DEPLOY, DOCS, GENESIS, HOUR, OTHER, PayDevice, SPEC, World, api, block, codeOf, edit, expire, noDust, rejected, sentence, statuses, until, wait, type Act, type Page, type Rows } from './situations.fixture.ts';
import { cells, type Cell } from './situations.run.ts';
import { held, PW, pageLiveness, sdkOf } from './deploy.fixture.ts';
import { fakeProviders } from './start.fixture.ts';
import { node196 } from './transfer.fixture.ts';
import { VaultUnreadOverwriteError } from '../vault/index.ts';

export class X {
  w = new World(); a: Act; cell: Cell; p!: Page; constructor(a: Act, cell: Cell) { this.a = a; this.cell = cell; }
  say = (s: string) => this.cell.say(s); get f() { return this.p.f; }
  /** A page of a person who has set the backup up, attached. */
  async start() { this.p = await this.w.page(undefined, { timing: this.a.timing }); this.w.code = await this.w.p.ready(this.p.s); await this.a.prep(this.w, this.p, true); await wait(10); }
  sum = (n = 1) => this.a.count(this.w, n).reduce((s, c) => s + c, 0);
  /** One press, and whether its answer is true. */
  async press(p = this.p, n = 1, o: { alone?: boolean; quiet?: boolean } = {}): Promise<any> {
    const { w, a } = this, before = new Set(w.all()), r = await a.press(w, p, n); if (!o.quiet) this.say(codeOf(r)); this.check(r, n, o.alone === false ? undefined : before); if (r.ok) await a.kept(w, p); return r;
  }
  check(r: any, n = 1, before?: Set<string>) {
    const { w, a } = this, count = a.count(w, n), code = codeOf(r); if (!r.ok) sentence(r.advice); else if (r.advice) sentence(r.advice);
    assert.ok(count.every((c) => c <= 1), `in effect ${count} times (after "${code}")`);
    if (r.ok || (r.status === 'already-done' && r.advice.code !== 'done-elsewhere')) assert.ok(count.every((c, i) => c === 1 || (r.step !== undefined && i >= r.step)), `"${code}", and the chain has it ${count} times`);
    if (before && r.status === 'not-sent') { const own = r.step === undefined ? a.labels(n) : [a.labels(n)[r.step - 1]], more = w.all().filter((id) => !before.has(id) && own.includes(w.made.get(id)!)); assert.equal(more.length, 0, `"${code}", and it went`); }
  }
  /** What a person does who reads: presses again when told so, else waits for what is under way. It has to end, with the request in effect once. */
  async follow(p = this.p, n = 1) {
    for (let i = 0; i < 8; i++) {
await this.a.ready?.(this.w, p); const read = this.a.told?.(this.w, p, n); if (read) { this.say(`(told: ${read})`); return this.end(p, n); } // read, so nobody presses again
      const r = await this.press(p, n); if (r.ok || (r.status === 'already-done' && !r.sendAgain)) return this.end(p, n);
      if (r.sendAgain) { if (r.status === 'refused' || r.advice.code === 'node-refused') await wait(8); continue; }
      if (this.sum(n) === this.a.labels(n).length && r.advice.kind === 'show') return this.end(p, n);
      block(this.w.io); await p.s.recover(); await wait(5);
    }
    assert.fail('eight presses, each as the sentence said, and it is not done');
  }
  async end(p = this.p, ...ns: number[]) { for (const n of ns.length ? ns : [1]) { const c = this.a.count(this.w, n); assert.ok(c.every((x) => x === 1), `in effect ${c} times at the end (request ${n})`); } await this.a.kept(this.w, p); }
  /** The page dies at the hand-over this row is struck at: before it, right after it (it lands while the page is closed), or in a block with nobody told. */
  async cut(at: 'before' | 'after' | 'landed', n = 1) {
    const { w, a, p } = this, { life } = p.d; let seen = 0; const die = () => { w.hit(`cut ${at}`); life.dead = true; life.on = undefined; throw new Error('killed'); };
    life.on = (what) => { if (what === 'hand over' && ++seen === a.nth) { if (at === 'before') die(); if (at === 'after') w.later(); } else if (what === 'answered' && seen === a.nth) die(); };
    void a.press(w, p, n).catch(() => {}); await until('it was cut', () => life.dead, 10_000); await wait(5); w.later(false); if (at === 'after') block(w.io);
  }
  /** Opened again. */
  async again(o: { level?: Rows; attach?: boolean } = {}) {
    this.p = await this.w.again(this.p, { ...o, timing: this.a.timing }); const rs = this.p.s.recovered; for (const r of rs) sentence(r.advice); this.say(`(opened: ${rs.map((r) => r.advice.code).join(', ') || 'nothing'})`);
    for (const r of rs) if (r.advice.code === 'saved') assert.ok(this.sum(1) + this.sum(2) >= 1, 'said saved, and nothing is there'); if (o.attach !== false) await this.a.prep(this.w, this.p, false); return this.p;
  }
  /** The wallet, the disk and the net are well again. */
  calm(p = this.p) { p.f.calm(); p.d.life.on = undefined; this.w.lies = undefined; this.w.readFails = 0; this.w.p.shelf.mode = 'up'; edit(this.w.io, (x) => { x.offline = false; x.landOnSubmit = true; }); }
  /** The way to stop that onChange gives while nothing was handed over. */
  async cancel(p = this.p) { let row: any; await until('a way to stop', () => !!(row = p.s.rows.findLast((r) => r.cancel))); sentence(row.advice); this.say(`(row: ${row.advice.code})`); await row.cancel(); }
}

const refuse = (x: X, e: () => Error, what: string) => () => { x.w.hit(what); throw e(); };
/** Every situation, on any request. */
export const SITUATIONS: Record<string, (x: X) => Promise<void>> = {
  async 'cut-before'(x) { await x.start(); await x.cut('before'); assert.equal(x.sum(), x.a.nth - 1); await x.again(); await x.follow(); },
  async 'cut-after'(x) { await x.start(); await x.cut('after'); await x.again(); await x.follow(); },
  async 'cut-landed'(x) { await x.start(); await x.cut('landed'); await x.again(); await x.follow(); },
  async power(x) { // what the browser said it had written is gone from the Level store (it is written without 'strict'); the journal and the second place are not
    await x.start(); let disk = await x.w.disk(x.p.d); assert.ok((await x.press()).ok); await wait(20); x.w.hit('the store went back'); await x.again({ level: disk }); if (x.a.row === 'pay') { const r = await x.press(); assert.equal(r.status, 'already-done', codeOf(r)); } await x.end();
    const q = await x.press(x.p, 2); if (!q.ok) { const o = await x.p.s.takeOver(); x.say(`(taken over: ${o.advice.code})`); await x.a.prep(x.w, x.p, false); await x.follow(x.p, 2); await x.end(x.p, 1, 2); assert.notEqual(q.advice.code, 'changed-elsewhere', 'after a power cut the next request is stopped with "another device goes on with this data": there is no other device'); }
    return; disk = await x.w.disk(x.p.d); await x.cut('landed', 2); x.w.hit('the store went back, in the middle'); await x.again({ level: disk }); await x.follow(x.p, 2); await x.end(x.p, 1, 2);
  },
  async 'w-refuse'(x) {
    await x.start(); x.f.window = { then: (_a: any, b: any) => { x.w.hit('refused in the window'); return Promise.reject(rejected()).then(_a, b); } } as any; assert.ok(!(await x.press()).ok); x.calm();
    x.f.submit = refuse(x, rejected, 'refused at the hand-over'); assert.ok(!(await x.press()).ok); assert.equal(x.sum(), 0); x.calm(); await x.follow();
  },
  async 'w-silent'(x) { // the window never answers: a way to stop. Then the hand-over does not: the chain is asked
    x.w.stallMs = 20; await x.start(); x.f.window = x.w.never('no answer in the window'); const p = x.press(); await x.cancel(); assert.ok(!(await p).ok); x.calm(); assert.equal(x.sum(), 0);
    x.f.answer = x.w.never('no answer to the hand-over'); x.w.later(); const t = performance.now(), r = await x.press(); assert.ok(!r.ok); assert.ok(performance.now() - t < x.w.waitMs + 3_000, 'it ends'); x.calm(); block(x.w.io); await x.follow();
  },
  async 'w-gone'(x) {
    await x.start(); x.f.status = { status: 'disconnected' }; x.w.hit('disconnected before'); const first = await x.press(); if (!first.ok) assert.equal(x.sum(), 0); x.calm(); if (first.ok) return x.end();
    x.f.relayed = refuse(x, () => api('Disconnected', 'the connection was lost'), 'lost right after it relayed'); x.w.later(); const r = await x.press(); assert.ok(!r.ok); assert.notEqual(r.status, 'not-sent'); x.calm(); block(x.w.io); await x.follow();
  },
  async 'w-lied-late'(x) { // pressed again after the 30 seconds, and the first one gets into a block after that (LIMITS 24)
    await x.start(); x.w.later(); x.f.relayed = refuse(x, rejected, 'relayed, and said refused'); const r = await x.press(); assert.ok(!r.ok); x.f.relayed = undefined; x.w.later(false); await wait(40); let q: any; for (let i = 0; i < 6; i++) { q = await x.a.press(x.w, x.p); x.cell.also(codeOf(q)); if (!q.sendAgain) break; }
    block(x.w.io); x.w.hit('in a block after all'); const rows = await x.p.s.recover(); await wait(10); rows.push(...x.p.s.rows); const c = x.a.count(x.w, 1); if (c.every((n) => n === 1)) { x.say('(once)'); return x.end(); }
    const told = rows.filter((y) => ['double-landing', 'landed-but-changed'].includes(y.advice.code) || y.reason === 'refused-landed'); x.say(`(in effect ${c} times: ${told.map((y) => y.advice.code).join() || 'nothing said'})`); assert.ok(told.length, `in effect ${c} times, and nobody is told`); for (const y of told) sentence(y.advice); assert.ok(told.some((y) => y.advice.code !== 'landed-but-changed'), 'in effect twice, and the sentence says that the value of this device "was changed elsewhere": not that it was done twice'); x.cell.limit('24');
  },
  async 'w-lied'(x) {
    x.w.settleMs = 2_000; await x.start(); x.w.later(); x.f.relayed = refuse(x, rejected, 'relayed, and said refused'); const r = await x.press(); assert.ok(!r.ok); x.f.relayed = undefined; x.w.later(false); await x.follow(); block(x.w.io); await x.p.s.recover(); await x.end();
  },
  async 'c-node'(x) { await x.start(); x.f.submit = refuse(x, node196, 'refused by the node'); const r = await x.press(); assert.ok(!r.ok); assert.equal(x.sum(), 0); x.calm(); await x.follow(); },
  async 'c-part'(x) {
    await x.start(); let id = ''; x.f.submit = (tx) => { if (!id) { id = tx; statuses.set(tx, 'FailEntirely'); x.w.hit('in a block, failed'); } }; const r = await x.press(); assert.ok(!r.ok, codeOf(r)); assert.equal(x.sum(), 0); x.calm(); if (r.sendAgain && x.a.row !== 'pay') await x.follow(); else { expire(x.w.io, 2 * HOUR); await x.p.s.recover(); await wait(5); x.say('(its time is over)'); await x.follow(); }
    let half = ''; x.f.submit = (tx) => { if (!half) { half = tx; statuses.set(tx, 'FailFallible'); x.w.hit('in a block, a part of it failed'); } }; const q = await x.press(x.p, 2); x.calm(); assert.ok(!q.ok, codeOf(q)); if (x.a.row === 'key') { await x.follow(x.p, 2); return x.end(x.p, 1, 2); } /* the contract itself shows that its key is the old one */ assert.equal(q.sendAgain, false, 'nobody may send it again by themselves'); sentence(q.advice); await x.a.kept(x.w, x.p);
    const more = await x.press(x.p, 2); assert.notEqual(more.sendAgain, true); assert.equal(more.advice.kind, 'show', `it says who can help, and not "wait": ${codeOf(more)}`);
  },
  async 'c-index'(x) {
    await x.start(); x.f.relayed = () => { edit(x.w.io, (w) => { w.offline = true; }); x.w.hit('gone after the hand-over'); }; const r = await x.press(); assert.ok(!r.ok); const down = await x.press(); assert.ok(!down.ok); x.calm(); // it is there, and nobody could be asked
    // one that is behind (it does not show the block yet), and one that answers nonsense
    let n = 0; x.w.lies = async (_ids, real) => { x.w.hit('a wrong answer'); if (n++ % 2) return { nonsense: true }; const a = await real(); return { ...a, found: null }; }; const q = await x.press(); if (!q.ok && x.a.row !== 'pay' /* the same bytes, whatever happens (I184) */) assert.notEqual(q.sendAgain, true, `${codeOf(q)}: it is on the chain`); x.calm(); if (q.ok) await x.end(); else await x.follow();
  },
  async 'c-other'(x) {
    await x.start(); await x.cut('after'); const was = x.w.io.read(); x.w.io.write({ ...was, landed: {}, mempool: {}, genesis: 'ff'.repeat(32) }); x.w.hit('a chain made anew'); await x.again({ attach: false }).catch((e) => { x.say(`(start: ${e.advice?.code ?? e.message})`); }); const n = x.w.all().length;
    try { await x.a.prep(x.w, x.p, false); const r = await x.press(); assert.ok(!r.ok, 'a request went to another chain with the data of this one'); } catch (e: any) { if (!e.said) throw e; x.say(`(join: ${e.said})`); } assert.equal(x.w.all().length, n, 'nothing went to the other chain');
    x.w.io.write(was); await x.again(); await x.follow();
  },
  async 'p-same'(x) { await x.start(); const rs = await Promise.all([1, 2, 3].map(() => x.press(x.p, 1, { alone: false, quiet: true }))); x.w.hit('pressed three times at once'); for (const c of [...new Set(rs.map(codeOf))].sort()) x.say(c); assert.equal(rs.filter((r) => r.ok).length, 1); await x.end(); },
  async 'p-diff'(x) { // at once, and while one is under way
    await x.start(); const rs = await Promise.all([1, 2].map((n) => x.press(x.p, n, { alone: false, quiet: true }))); x.w.hit('two at once'); for (const c of [...new Set(rs.map(codeOf))].sort()) x.say(c); for (const n of [1, 2]) if (!rs[n - 1].ok) await x.follow(x.p, n); await x.end(x.p, 1, 2);
  },
  async 'p-tab'(x) { await x.start(); const t = await x.w.page(x.p.d, { timing: x.a.timing }); await x.a.prep(x.w, t, false); const rs = await Promise.all([x.p, t].map((p) => x.press(p, 1, { alone: false, quiet: true }))); x.w.hit('two tabs at once'); for (const c of [...new Set(rs.map(codeOf))].sort()) x.say(c); await x.end(); for (const [i, r] of rs.entries()) if (!r.ok) assert.ok(r.advice.kind === 'auto' || r.status === 'waiting' || r.status === 'already-done' || r.sendAgain, `tab ${i}: ${codeOf(r)}`); await x.a.kept(x.w, t); },
  async 'p-device'(x) { // it went from here, the page died, and the person goes on elsewhere with the code; then comes back
    await x.start(); await x.cut('after'); const b = await x.w.page(new PayDevice(x.w.bank), { timing: x.a.timing }); x.w.disks.set(b.d, new Map()); const back = await b.s.restoreBackup(null, x.w.code); x.w.hit('another device'); x.say(`(there: ${back.advice.code})`); if (x.a.holds) assert.ok(back.ok, back.advice.text); await x.a.prep(x.w, b, false); await x.follow(b);
    await x.again({ attach: false }); await x.a.prep(x.w, x.p, false); const r = await x.press(); assert.ok(x.sum() === x.a.labels(1).length, `in effect ${x.a.count(x.w, 1)}`); if (!r.ok && r.advice.code === 'changed-elsewhere') { const o = await x.p.s.takeOver(); x.say(`(taken over: ${o.advice.code})`); assert.ok(o.ok, o.advice.text); await x.a.prep(x.w, x.p, false); await x.a.kept(x.w, x.p); }
  },
  async 'p-account'(x) { // the person switches the wallet to another account: before the press, and while the wallet is asked
    await x.start(); const mine = x.f.account; x.f.account = 'c1'.repeat(32); x.w.hit('another account now'); const r = await x.press(); assert.ok(!r.ok, `${codeOf(r)}: a request of one account went out through another one`); x.f.account = mine;
    x.f.window = { then: (a: any, b: any) => { x.w.hit('switched in the window'); x.f.account = 'c1'.repeat(32); return Promise.resolve().then(a, b); } } as any; const q = await x.press(); assert.ok(!q.ok, `${codeOf(q)}, switched while the wallet was asked: it went out through the other account`); x.calm(); x.f.account = mine; await x.follow();
  },
  async 's-fail'(x) { // each write of a press fails, once or from there on; and each read
    const c = x.cell; for (const mode of ['once', 'from', 'read'] as const) for (let k = 1; k < 60; k++) {
      const y = new X(x.a, c); await y.start(); let i = 0; const { life } = y.p.d; let struck = 0;
      if (mode === 'read') { const level: any = y.p.d.level, get = level._get; let j = 0; level._get = async (...a: unknown[]) => { if (++j === k) { struck++; throw new Error('the disk cannot be read'); } return get(...a); }; }
      else life.on = (what) => { if (/hand over|answered|wallet asked|store put|^key$/.test(what)) return; if (++i === k || (mode === 'from' && i > k)) { struck++; throw Object.assign(new Error('the disk is full'), { name: 'QuotaExceededError' }); } };
      const r = await y.press(y.p, 1, { quiet: true }).catch((e) => { throw new Error(`${mode} ${k}: ${e.message}`, { cause: e }); }); if (!struck) { y.w.stop(); break; } x.w.hits += struck; x.w.why[mode] = (x.w.why[mode] ?? 0) + struck; c.also(codeOf(r)); y.calm(); if (mode === 'read') delete (y.p.d.level as any)._get;
      try { let left = r; if (left.sendAgain) { left = await y.press(y.p, 1, { quiet: true }); c.also(codeOf(left)); } if (!left.ok && left.status !== 'already-done') { y.p = await y.w.again(y.p); await y.a.prep(y.w, y.p, false); y.say = c.also; await y.follow(); } await y.end(); } catch (e: any) { throw new Error(`${mode} ${k} (first said: ${codeOf(r)}): ${e.message}`, { cause: e }); } finally { y.w.stop(); }
    }
  },
  async 's-wiped'(x) {
    await x.start(); await x.cut('after'); x.p.s.stop(); x.p.closed = true; const d = new PayDevice(x.w.bank); x.w.d = d; x.p = await x.w.page(d, { timing: x.a.timing }); x.w.hit('nothing is left on this device'); x.say(`(opened: ${x.p.s.recovered.map((r) => r.advice.code).join() || 'nothing'})`);
    let told = false; try { await x.a.prep(x.w, x.p, false); } catch (e: any) { if (!e.said) throw e; told = true; x.say(`(join: ${e.said})`); assert.equal(e.said, 'state-missing'); } if (!told) { const r = await x.press(); if (!r.ok && r.advice.code === 'backup-first') told = true; else if (r.ok) return x.end(); }
    const b = await x.p.s.restoreBackup(null, x.w.code); x.say(`(restored: ${b.advice.code})`); if (x.a.holds) assert.ok(b.ok, b.advice.text); await x.a.prep(x.w, x.p, false); await x.follow();
  },
  async 's-old'(x) { // the code of 0.1.1-rc5 made what is on this device, and died with a request under way
    const { rc5 } = await import('./rc5.ts'), old = await rc5<typeof import('../start/index.ts')>('start/index.ts'), { w } = x, d = w.d, f = new (await import('./situations.fixture.ts')).Fault(), hooks = w.hooksOf(d, f), providers = fakeProviders(w.io, hooks), submit = providers.midnightProvider.submitTx; let dead = false;
    providers.midnightProvider.submitTx = async (tx: any) => { d.life.handing = tx.id; const id = await submit(tx); if (dead) { d.life.dead = true; throw new Error('killed'); } return id; }; const env = w.env(d, f, hooks) as any;
    const s = await old.startCallGuard({ providers, name: 'unit-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' }, { journal: d.journal, deployJournal: d.deploys, liveness: pageLiveness(d.locks), locks: d.locks, levelFactory: () => d.level, password: () => PW, ...env, timing: { waitMs: 300, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 } });
    const j: any = await s.joinAsNew({ ...SPEC, privateStateId: x.a.id }, { votes: 0, secret: 's' }); assert.ok(j.ok); assert.ok((await j.contract.callTx.vote(9n)).ok); if (x.a.row === 'key') assert.ok((await s.joinAsNew({ ...SPEC, contractAddress: OTHER }, { votes: 0, secret: 's' })).ok);
    dead = true; const o = x.a.row === 'plain' ? await s.join({ contractAddress: 'cc'.repeat(32), compiledContract: SPEC.compiledContract }) as any : j; const open = x.a.row === 'deploy' ? s.deploy({ ...DEPLOY, privateStateId: 'owner1' }) : o.contract.callTx[x.a.open](1n); void open; await until('it is on the chain', () => w.all().length === 2); await wait(10); s.stop();
    const next = await d.died(), left = [...(await next.journal.list()).entries, ...(await next.deploys.list()).entries]; assert.ok(left.length >= 1); w.hits += left.length; w.why['entries rc5 left'] = left.length; w.disks.set(next, w.disks.get(d)!); w.d = next;
    x.p = await w.page(next, { timing: x.a.timing }); x.say(`(opened: ${x.p.s.recovered.map((r) => r.advice.code).join(', ') || 'nothing'})`); w.code = await w.p.ready(x.p.s); await x.a.prep(w, x.p, false); if (x.a.row === 'steps') { const r = await x.press(); if (r.ok || !r.sendAgain) { const c = x.a.count(w, 1); assert.deepEqual(c.slice(1), r.ok ? [1, 1] : [0, 0]); } } await x.follow();
  },
  async 'v-silent'(x) { x.w.stallMs = 20; await x.start(); x.f.prove = x.w.never('no proof'); const p = x.press(); await x.cancel(); const r = await p; assert.ok(!r.ok && r.sendAgain, codeOf(r)); x.calm(); assert.equal(x.sum(), 0); await x.follow(); },
  async 'v-dust'(x) { // none at all, which the wallet can say before the proof; and too little, which it says when it is asked to pay
    await x.start(); x.f.dust = { balance: 0n, cap: 0n }; x.w.hit('no DUST at all'); const r = await x.press(); if (r.ok) return x.end(); assert.equal(r.advice.code, 'not-enough-funds'); x.calm();
    x.f.window = { then: (a: any, b: any) => { x.w.hit('too little'); return Promise.reject(noDust()).then(a, b); } } as any; const q = await x.press(); assert.equal(q.advice?.code, 'not-enough-funds', codeOf(q)); assert.equal(x.sum(), 0); x.calm(); await x.follow();
  },
  async 't-late'(x) { // stopped by the person; the same is pressed again and goes; and now the old answer comes
    x.w.stallMs = 20; await x.start(); let answer!: () => void; x.f.window = x.w.counted('asked, no answer yet', new Promise<void>((r) => { answer = r; })); const p = x.press(); await x.cancel(); const r = await p; assert.ok(!r.ok && r.sendAgain, codeOf(r)); x.calm(); await x.follow(); const n = x.w.all().length; answer(); x.w.hit('the old answer came'); await wait(40); assert.equal(x.w.all().length, n, 'nothing more went'); await x.p.s.recover(); await x.end();
  },
  async 't-both'(x) { // everything else that can run beside it, at once
    await x.start(); const r = x.press(x.p, 1, { alone: false }), more = await Promise.all([r, x.p.s.recover(), x.p.s.makeBackup(), x.p.s.setUpBackup(), x.p.s.recover()]); x.w.hit('beside two recoveries, a backup file and the backup screen'); const f = more[2]; x.say(`(file: ${f.advice.code})`); sentence(f.advice); if (!more[0].ok) await x.follow(); await x.end();
    await x.start(); // another page of the same device, idle until now: one more of each kind at the same moment
  },
  async 't-frozen'(x) { // the page stands still between the hand-over and the answer, longer than the request can live; another tab goes on
    x.w.waitMs = 60; await x.start(); const t = await x.w.page(x.p.d, { timing: x.a.timing }); await x.a.prep(x.w, t, false); let wake!: () => void, frozen = false; const { life } = x.p.d;
    x.f.answer = x.w.counted('stands still', new Promise<void>((r) => { wake = r; })); x.w.later(); const slow = x.press(x.p, 1, { alone: false, quiet: true }); await until('it was handed over', () => x.w.all().length > 0); frozen = true; void frozen; void life;
    const r = await x.press(t, 1, { alone: false }); assert.ok(!r.ok, codeOf(r)); block(x.w.io); edit(x.w.io, (w) => { w.chainTime += 3 * HOUR; }); await t.s.recover(); wake(); x.w.hit('and wakes'); const s = await slow; x.say(codeOf(s)); x.calm(); if (x.a.row === 'steps') { await x.follow(t); return; }
    if (!s.ok) { await x.p.s.recover(); await wait(5); } await x.end(t);
  },
  async 't-over'(x) { // it never shows up: how long a press takes, what it promises, and that it ends
    x.w.waitMs = 100; await x.start(); x.f.relayed = () => x.w.hit('nobody ever puts it in a block'); x.w.later(); const t = performance.now(), r = await x.press(), took = performance.now() - t; assert.ok(!r.ok); assert.ok(took < 100 + 1_500, `a press took ${Math.round(took)} ms, waitMs is 100`); x.calm();
    x.w.later(); expire(x.w.io, 2 * HOUR); x.w.later(false); const rs = await x.p.s.recover(); await wait(5); const ended = [...rs, ...x.p.s.rows].filter((y) => y.advice.kind === 'show').at(-1); x.say(`(its time is over: ${ended?.advice.code ?? 'nothing said'})`); await x.follow();
  },
  async 'a-types'(x) { // the app hands over a Map, a Set, a Date where this row takes a value of the app
    for (const [what, v] of [['a Map', new Map([[1, 2]])], ['a Set', new Set([1])], ['a Date', new Date(0)]] as const) {
      const y = new X(x.a, x.cell); y.w.waitMs = 200; await y.start(); x.w.hit(what); const { p, w } = y; let r: any;
      if (['call', 'batch', 'steps', 'docs'].includes(x.a.row)) { p.f.nextState = (c) => ({ ...c, votes: c.votes + 1, extra: v }); r = await y.press(); assert.ok(!r.ok, `${what} in the new state: ${codeOf(r)}`); assert.equal(w.all().length, 0, 'nothing went'); p.f.nextState = undefined; }
      if (x.a.row === 'deploy') { r = await p.s.deploy({ ...DEPLOY, privateStateId: 'owner1', initialPrivateState: { extra: v } } as any); x.say(codeOf(r)); assert.ok(!r.ok); sentence(r.advice); assert.equal(w.all().length, 0); }
      if (x.a.row === 'plain') { p.f.returns = { value: v }; const q: any = await p.plain!.callTx.vote(v); x.say(`(as an argument: ${codeOf(q)})`); assert.ok(q.ok, codeOf(q)); p.f.returns = undefined; }
      if (x.a.row === 'pay') { r = await p.s.transfer({ paymentId: 'order-1', outputs: [{ kind: 'unshielded', type: '0'.repeat(64), value: v as any, recipient: 'x' }] }).catch((e) => { x.say(`(throws at once: ${e.name})`); return null; }); assert.ok(!r?.ok); assert.equal(p.d.asked, 0); }
      if (x.a.row === 'key') { r = await p.s.replaceAuthority({ contractAddress: SPEC.contractAddress, compiledContract: SPEC.compiledContract, signingKey: v } as any).catch((e) => { x.say(`(throws at once: ${e.name})`); return null; }); if (r) { x.say(codeOf(r)); assert.ok(!r.ok); } assert.equal(w.all().length, 0); }
      await y.follow(); y.w.stop();
    }
  },
  async 'a-over'(x) { // the app writes a new value over a state it has not read (a "start fresh" of its own), before the press and while one is under way
    await x.start(); const { p, w, a } = x, over = async (address: string, id: string, v: unknown) => { let e: any; try { await x.p.s.providers.privateStateProvider.forContract(address).set(id, v); } catch (y) { e = y; } return e; };
    const first = await x.press(); assert.ok(first.ok, codeOf(first)); if (a.row === 'deploy') { const m = w.deploys[0]; x.p = await x.again(); const e = await over(m.address, 'owner1', { count: 0 }); assert.ok(e instanceof VaultUnreadOverwriteError, `the app wrote over it: ${e}`); w.hit('refused'); await a.kept(w, x.p); return x.end(); }
    if (a.row === 'key') { const app2 = p.s.providers.privateStateProvider; await app2.setSigningKey(SPEC.contractAddress, { tag: 'schnorr', value: '00'.repeat(32) }).catch(() => {}); w.hit('another signing key'); await a.kept(w, p); return x.end(); }
    if (a.row === 'plain' || a.row === 'pay') { const e = await over(a.row === 'pay' ? 'ee'.repeat(32) : 'cc'.repeat(32), 'mine', { a: 1 }); w.hit('a value of the app beside it'); x.say(e ? `(${e.name})` : '(written beside it)'); return x.follow(p, 2); }
    let e = await over(SPEC.contractAddress, x.a.id, { votes: 0, secret: 'fresh' }); assert.ok(e instanceof VaultUnreadOverwriteError, `the app wrote over it: ${e}`); w.hit('refused before'); x.say('(the write is refused)');
    p.f.relayed = () => { void over(SPEC.contractAddress, x.a.id, { votes: 0, secret: 'fresh' }).then((y) => { e = y; w.hit('tried while one is under way'); }); }; const second = await x.press(p, 2); await wait(5); p.f.relayed = undefined; assert.ok(second.ok, codeOf(second)); assert.ok(e instanceof VaultUnreadOverwriteError); await x.end(p, 1, 2);
  },
};

if (process.argv[1]?.endsWith('situations.unit.ts')) await cells('b', [...ACTS, DOCS].flatMap((a) => Object.keys(SITUATIONS).map((col) => ({ row: a.row, col, run: async (cell: Cell) => { const x = new X(a, cell); cell.world = x.w; try { await SITUATIONS[col](x); } finally { x.w.stop(); } } }))));
void GENESIS; void held; void sdkOf;
