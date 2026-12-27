// For test/situations*.unit.ts: one cell at work on the start path: a world, a row, a page, and what is checked of every answer it gives.
import { hiccup, slow } from './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Device, Life } from './deploy.fixture.ts';
import { pace } from './backup-first.fixture.ts';
import { World, block, codeOf, edit, sentence, until, wait, type Act, type Fault, type Page, type Rows } from './situations.fixture.ts';
import type { Cell } from './situations.run.ts';

/** SLOW=<ms>[~<ms>@<n>[#seed]]: the same scenes on a slow device with the time limits the package has: every step of WebCrypto and of the disk takes so long, and one in n stands still for so long besides; a person's moment is a thousand times longer. */
if (process.env.SLOW) { const [, ms, l, n, seed] = /^([\d.]+)(?:~([\d.]+)@(\d+))?(?:#(\d+))?$/.exec(process.env.SLOW)!; slow({ ms: +ms, stallMs: +(l ?? 0), oneIn: +(n ?? 0), seed: +(seed ?? 1) }); Device.asShipped = true; pace.times = 1_000; }
/** The limits the pages have then, instead of what a scene asks for. */
export const SHIPPED = process.env.SLOW ? { waitMs: 120_000, accountMs: 10_000 } : undefined;
if (process.env.STALL || process.env.SLOW) Life.cost = hiccup;
export class X {
  w = new World(); a: Act; cell: Cell; p!: Page; constructor(a: Act, cell: Cell) { this.a = a; this.cell = cell; }
  told: string[] = []; /** What the answers that said ok gave back. */ values: unknown[] = []; say = (s: string) => { this.told.push(s); this.cell.say(s); }; get f() { return this.p.f; }
  /** A page of a person who has set the backup up, attached. */
  async start(f?: Fault) { this.p = await this.w.page(undefined, { timing: this.a.timing, ...(f ? { f } : {}) }); this.w.code = await this.w.p.ready(this.p.s); await this.a.prep(this.w, this.p, true); await wait(10); }
  sum = (n = 1) => this.a.count(this.w, n).reduce((s, c) => s + c, 0);
  /** One press, and whether its answer is true. */
  async press(p = this.p, n = 1, o: { alone?: boolean; quiet?: boolean } = {}): Promise<any> {
    const { w, a } = this, before = new Set(w.all()), r = await a.press(w, p, n); if (!o.quiet) this.say(codeOf(r)); this.check(r, n, o.alone === false ? undefined : before); if (r.ok) { this.values.push(r.result?.result); if (o.alone !== false) await a.kept(w, p); /* (what is pressed beside it may be in a block and not over: end() looks) */ } return r;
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
      block(this.w.io); (p.heard ??= []).push(...await p.s.recover()); await wait(5);
    }
    assert.fail('eight presses, each as the sentence said, and it is not done');
  }
  async end(p = this.p, ...ns: number[]) { for (const n of ns.length ? ns : [1]) { const c = this.a.count(this.w, n); assert.ok(c.every((x) => x === 1), `in effect ${c} times at the end (request ${n})`); } await this.a.kept(this.w, p); }
  /** The page dies at the hand-over this row is struck at: before it, right after it (it lands while the page is closed), or in a block with nobody told. */
  async cut(at: 'before' | 'after' | 'landed', n = 1) {
    const { w, a, p } = this, { life } = p.d; let seen = 0; const die = () => { w.hit(`cut ${at}`); life.dead = true; life.on = undefined; throw new Error('killed'); };
    life.on = (what) => { if (what === 'hand over' && ++seen === a.nth) { if (at === 'before') die(); if (at === 'after') w.later(); } else if (what === 'answered' && seen === a.nth) die(); };
    void a.press(w, p, n).catch(() => {}); await until('it was cut', () => life.dead); await wait(5); w.later(false); if (at === 'after') block(w.io);
  }
  /** Opened again. */
  async again(o: { level?: Rows; attach?: boolean; f?: Fault } = {}) {
    this.p = await this.w.again(this.p, { ...o, timing: this.a.timing }); const rs = this.p.s.recovered; for (const r of rs) sentence(r.advice); this.say(`(opened: ${rs.map((r) => r.advice.code).join(', ') || 'nothing'})`);
    for (const r of rs) if (r.advice.code === 'saved') assert.ok(this.sum(1) + this.sum(2) >= 1, 'said saved, and nothing is there'); if (o.attach !== false) await this.a.prep(this.w, this.p, false); return this.p;
  }
  /** The wallet, the disk and the net are well again. */
  calm(p = this.p) { p.f.calm(); p.d.life.on = undefined; this.w.lies = undefined; this.w.readFails = 0; this.w.p.shelf.mode = 'up'; edit(this.w.io, (x) => { x.offline = false; x.landOnSubmit = true; }); }
  /** The way to stop that onChange gives while nothing was handed over. */
  async cancel(p = this.p) { let row: any; await until('a way to stop', () => !!(row = p.s.rows.findLast((r) => r.cancel))); sentence(row.advice); this.say(`(row: ${row.advice.code})`); await row.cancel(); }
}
