// I721: a page opened while a request of last time is still being checked. START keeps the send button off from the first moment (`cg.recovered` says so), and whatever keeps it off is followed
// by an onChange that no longer does: for every kind of request, one that gets onto the chain and one that never does.      node test/reopened.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import type { Recovery } from '../start/index.ts';
import { ACTS, DOCS, World, block, doc, edit, expire, online, until, wait, type Act } from './situations.fixture.ts';
import { X } from './situations.x.ts';

const only = process.argv.slice(2).join(' '); let n = 0;
const part = async (name: string, f: () => Promise<void>) => { if (only && !name.includes(only)) return; await f(); n++; console.log(`ok ${name}`); };
const cell = () => ({ say() {}, also() {}, limit() {}, hits: 0 }) as any, checking = (rs: readonly Recovery[]) => rs.some((r) => r.advice.kind === 'auto');
/** Handed over, on no block yet, and the page is gone. */
async function left(a: Act): Promise<X> {
  const x = new X(a, cell()); await x.start(); const { life } = x.p.d; let seen = 0; life.on = (what) => { if (what === 'hand over' && ++seen === a.nth) x.w.later(); else if (what === 'answered' && seen === a.nth) { life.dead = true; life.on = undefined; throw new Error('killed'); } };
  void a.press(x.w, x.p, 1).catch(() => {}); await until('it was cut', () => life.dead); await wait(5); assert.equal(Object.keys(x.w.io.read().mempool).length, 1); return x;
}
const ENDS: [string, (w: World) => void][] = [['gets into a block', (w) => { w.later(false); block(w.io); }], ['never does', (w) => { w.later(false); edit(w.io, (x) => { x.mempool = {}; }); expire(w.io); }]];
for (const [how, end] of ENDS) {
  for (const a of ACTS) await part(`I721 ${a.row} on its way when the page is opened again, and it ${how}: what says "wait" is followed by an onChange without it`, async () => {
    const x = await left(a), calls: Recovery[][] = []; x.p = await x.w.again(x.p, { timing: { watchMinMs: 5, ...a.timing }, opts: { onChange: (rs: Recovery[]) => { calls.push(rs); } } } as any);
    const first = checking(x.p.s.recovered); if (process.env.SHOW) console.log(a.row, x.p.s.recovered.map((r) => `${r.advice.kind} ${r.advice.code}`)); await wait(50); if (process.env.SHOW) console.log(calls.map((c) => c.map((r) => `${r.outcome} ${r.reason} ${r.advice.code}`))); for (const c of calls) assert.equal(checking(c), first, 'onChange and `recovered` say the same');
    end(x.w); online(); if (first) await until('the button is back', () => calls.length > 0 && !checking(calls.at(-1)!), 120_000); await wait(50); assert.ok(!calls.length || !checking(calls.at(-1)!)); x.w.stop();
  });
  await part(`I721 docs/START.md on such a page, and it ${how}: the button is off, and comes back`, async () => {
    const x = await left(DOCS); x.p = await x.w.again(x.p, { timing: { watchMinMs: 5 } }); await DOCS.prep(x.w, x.p, false); const d = doc(x.p); assert.ok(d.joined()); assert.ok(d.button.disabled, 'on, beside "do not make it again"');
    end(x.w); online(); await until('the button is back', () => !d.button.disabled, 120_000); x.w.stop();
  });
}
console.log(`reopened unit: ${n} ok`); process.exit(0);
