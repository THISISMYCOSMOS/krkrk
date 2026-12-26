// The drop condition of `room.steps` (docs/product/NEXT-FEATURES.md 5), measured before anything was built and kept: three calls in a
// row, the page killed at each of nine points, opened again when what was handed over is in a block, and the same button pressed until
// all three are done (at most MAX presses). How many presses, and does anything land twice? Ways to press:
//   again     the three calls from the start, stop at the first that is not ok                    (what an app does today)
//   go on     the same, and 'already-done' counts as done
//   ledger    before each call the app asks the chain whether it is done (possible only where the contract shows it)
//   steps     room.steps(name, { ... })
// Contracts: one that takes each call once and in order (guarded), one that takes whatever comes (open).
//   node test/steps.probe.ts [--ways again,go on] [--log test/logs/steps-probe.txt]
import './fast-kdf.ts';
import { writeFileSync } from 'node:fs';
import { Auction, Device, POINTS, STEPS, cutAt, each, lands, memoryWorld, openOn, room } from './steps.fixture.ts';

const args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; }, MAX = 5;
type Way = 'again' | 'go on' | 'ledger' | 'steps';
const press = async (way: Way, c: any, a: Auction): Promise<string> => {
  if (way === 'steps') { const r = await c.steps('settle:1', each((s) => (x: any) => x.callTx[s](1))); return r.ok ? 'done' : `${r.advice.code} at ${r.step}`; }
  for (const [i, s] of STEPS.entries()) { if (way === 'ledger' && a.done()[i]) continue; const r = await c.callTx[s](1); if (!r.ok && !(way !== 'again' && r.status === 'already-done')) return `${r.advice.code} at ${i + 1}`; }
  return 'done';
};
const out: string[] = [], say = (s: string) => { out.push(s); console.log(s); }, bad: Record<string, string> = {};
for (const guarded of [true, false]) for (const way of (opt('--ways')?.split(',') ?? ['again', 'go on', 'ledger', 'steps']) as Way[]) {
  const label = `${guarded ? 'guarded' : 'open'}, ${way}`; let most = 0, stuck = 0, twice = 0; say(label);
  for (const point of POINTS) {
    const io = memoryWorld(), a = new Auction(io, guarded); let d = new Device(io), cg = await openOn(d, a), c: any = await room(cg, true); await cutAt(d, a, point, () => press(way, c, a)); cg.stop(); lands(io);
    d = await d.died(); cg = await openOn(d, a); c = await room(cg); const told = cg.recovered.map((r) => r.advice.code), said: string[] = [];
    for (let n = 0; n < MAX && said.at(-1) !== 'done'; n++) said.push(await press(way, c, a)); cg.stop();
    const done = said.at(-1) === 'done', times = a.times(); if (!done) stuck++; else most = Math.max(most, said.length); if (times.some((x) => x > 1)) twice++;
    say(`  ${point.name.padEnd(44)} opened: ${told.join() || 'nothing'}; ${done ? `${said.length} press(es)` : `NOT DONE after ${MAX} presses`}; landed ${times.join(' ')}${times.some((x) => x > 1) ? ' TWICE' : ''}   [${said.join(' > ')}]`);
  }
  bad[label] = `most presses ${most || '-'}, never done ${stuck}, landed twice ${twice}`; say(`  = ${bad[label]}`);
}
say('of nine cuts each:'); for (const [k, v] of Object.entries(bad)) say(`  ${k.padEnd(16)} ${v}`);
const file = opt('--log'); if (file) writeFileSync(file, `${out.join('\n')}\n`);
