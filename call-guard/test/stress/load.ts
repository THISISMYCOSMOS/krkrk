// Volume and endurance on the start path (docs/STRESS.md), in one process under the virtual clock: what grows with use must stay right, and what one press costs must not grow with how
// often somebody pressed before. The costs are real (processor time of this process), the waits are not. The people and what must hold are those of chaos.ts.
//   node --expose-gc test/stress/load.ts [--only calls,open,state,tabs,folder] [--calls 2000]
import '../virtual-clock.ts';
import { here } from './per-tab.ts'; // (before the product)
import type { Teller as Told, Who } from './story.ts';
const { Teller, FEATURES } = await import('./story.ts'), { now, wait } = await import('./world.ts');

const args = process.argv.slice(2), val = (n: string) => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1]; }, only = val('--only')?.split(','), CALLS = Number(val('--calls') ?? 2_000);
let bad = 0; const check = (ok: boolean, what: string) => { console.log(`  ${ok ? 'ok   ' : 'WRONG'} ${what}`); if (!ok) bad++; };
process.on('unhandledRejection', (e: any) => { if (!here.getStore()?.tab?.dead) check(false, `a rejection that nobody took: ${e?.stack}`); });
const cpu = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; }, gc = () => { (globalThis as any).gc?.(); (globalThis as any).gc?.(); return process.memoryUsage().heapUsed / 2 ** 20; };
const middle = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)], mb = (n: number) => `${(n / 2 ** 20).toFixed(2)} MB`;
const start = async (who: Partial<Who> = {}): Promise<Told> => { const t = new Teller({ seed: 0, people: [{ place: 'store', devices: 1, tabs: 1, ...who }], warm: true, events: [] }), box = t.w.people[0].boxes[0], tab = t.tab(box.n, 0); await t.joined(tab, 0); await t.joined(tab, 1); await t.ready(tab); await wait(1_500); return t; };
let n = 0; const wish = (t: Told, f: (typeof FEATURES)[number], at = 0) => t.wish({ t: 0, d: 0, b: 0, k: 'press', w: `n${++n}`, f, at });
/** Pressed as the sentences say, until it is done. */
async function done(t: Told, b: number, x: any, most = 40): Promise<any> { for (let i = 0; i < most && !x.told && !x.closed && !t.w.bad.length; i++) { const tab = t.tab(0, b), r = await t.press(tab, x).catch((e: any) => { if (!e?.advice) throw e; }); if (x.told) return r; (t as any).ending = true; await t.follow(tab, x, r); await wait(r?.ok === false && r.status !== 'not-sent' ? 5_000 : 700 + 130 * b); } }
/** What this device holds, in entries and bytes: the store, the journals. */
async function held(t: Told) { const box = t.w.people[0].boxes[0]; let rows = 0, bytes = 0; for await (const [k, v] of box.rows.iterator() as any) { rows++; bytes += k.length + v.length; } let entries = 0; for (const m of box.memory) entries += (await m.list()).entries.length; return { rows, bytes, entries, shelf: [...t.w.people[0].shelf.data.values()].reduce((s, x) => s + x.text.length, 0) }; }
async function end(t: Told) { t.ended = true; t.w.healed = true; t.w.faults = []; await t.finish(); await Promise.all(t.envelopes); for (const x of t.w.tabs) x.kill(); check(!t.w.bad.length, `the ledger is the private state, and the backup brings it back${t.w.bad.length ? `: ${t.w.bad.slice(0, 3).join(' | ').slice(0, 600)}` : ''}`); }

const PARTS: Record<string, () => Promise<void>> = {
  /** Thousands of calls in one profile. */
  async calls() {
    const t = await start(), costs: number[] = [], heap: number[] = [], sizes: Awaited<ReturnType<typeof held>>[] = [], step = Math.max(50, Math.floor(CALLS / 8)); t.w.log.push = () => 0; const past = t.w.people[0].shelf.past, look = t.w.envelope; if (past) (past as any).push = () => 0; let k = 0; t.w.envelope = (tab, x) => { if (k++ % 100 === 0) look(tab, x); }; // (what the test itself keeps and opens is not what is measured)
    for (let i = 1; i <= CALLS && !t.w.bad.length; i++) {
      const x = wish(t, i % 10 === 9 ? 'plain' : i % 25 === 24 ? 'pay' : 'call', i % 2), t0 = cpu(); await done(t, 0, x); costs.push(cpu() - t0); if (!x.told) { check(false, `call ${i} is not done: ${x.said}`); break; }
      if (i % step === 0) { t.w.presses.length = 0; heap.push(gc()); sizes.push(await held(t)); const s = sizes.at(-1)!; console.log(`  after ${String(i).padStart(5)}: ${middle(costs.slice(-step)).toFixed(1)} ms of work a press, heap ${heap.at(-1)!.toFixed(0)} MB, store ${s.rows} rows ${mb(s.bytes)}, journals ${s.entries} entries, backup ${mb(s.shelf)}`); }
    }
    const a = middle(costs.slice(0, step)), z = middle(costs.slice(-step)); const paid = Math.floor(CALLS / 50); check(z < a * 2 + 5 * paid, `a press costs ${z.toFixed(1)} ms at the end, ${a.toFixed(1)} at the beginning; ${paid} payments were made, and the record of each costs every later press about ${((z - a) / paid).toFixed(1)} ms (FOUND F11)`); check(sizes.at(-1)!.entries <= 4, `the journals hold ${sizes.at(-1)!.entries} entries, not one for every call`);
    check(sizes.at(-1)!.rows < sizes[0].rows * 2 + CALLS / 25 * 4, `the store has ${sizes.at(-1)!.rows} rows (it had ${sizes[0].rows}; one record for each payment is meant)`); await end(t);
  },
  /** Two hundred payments of which nobody knows what became of them. */
  async open() {
    const t = await start(), w = t.w, N = 200; w.seen.add('idx-many'); /* (the start asks for one record after the other, so with this many it says that the network does not answer: FOUND F10) */ w.faults.push({ f: 'pool-drop', d: -1, b: -1, from: 0, until: Infinity, left: 1e9 }, { f: 'relay-lost', d: -1, b: -1, from: 0, until: Infinity, left: 1e9 }); const xs = Array.from({ length: N }, () => wish(t, 'pay')), tab = t.tab(0, 0), costs: number[] = [];
    for (const x of xs) { const t0 = cpu(); await t.press(tab, x).catch(() => {}); costs.push(cpu() - t0); } const s = await held(t); console.log(`  ${xs.filter((x) => x.said.at(-1) === 'checking').length} of ${N} are open; journals ${s.entries} entries, store ${mb(s.bytes)}, backup ${mb(s.shelf)}; a press cost ${middle(costs.slice(0, 20)).toFixed(0)} ms at first and ${middle(costs.slice(-20)).toFixed(0)} ms at the end`);
    check(s.entries >= N * 0.95, `${s.entries} of them are in the journal`); check(middle(costs.slice(-20)) < 3_000, 'a press beside 200 open ones costs less than 3 s of work');
    let t0 = cpu(), t1 = now(); tab.kill(); const again = t.tab(0, 0); check(await t.opened(again), `the page opens with ${N} open records: ${((now() - t1) / 1000).toFixed(1)} s, ${((cpu() - t0) / 1000).toFixed(1)} s of work, ${again.s?.recovered.length} rows`);
    const c = wish(t, 'call'); w.faults = []; t0 = cpu(); await done(t, 0, c); check(!!c.told, `a call beside them goes through (${((cpu() - t0) / 1000).toFixed(1)} s of work)`); for (const x of xs) await done(t, 0, x, 12); check(xs.every((x) => x.told), `${xs.filter((x) => x.told).length} of ${N} are paid after all`); check((await held(t)).entries <= 4, 'and the journal is empty again'); await end(t);
  },
  /** A private state of up to 20 MB. */
  async state() {
    for (const size of [1, 5, 20]) {
      const t = await start(), tab = t.tab(0, 0), v = tab.s!.vault.forContract(t.at(t.w.people[0], 0) as any); const had: any = await here.run({ tab }, () => v.get('me')); await here.run({ tab }, () => v.set('me', { ...had, note: 'n'.repeat(size * 2 ** 20) })); await wait(5_000);
      const x = wish(t, 'call'), y = wish(t, 'call'), t0 = cpu(), t1 = now(); await done(t, 0, x); const first = cpu() - t0; await done(t, 0, y); const s = await held(t); check(!!x.told && !!y.told, `${size} MB: two calls are done; ${(first / 1000).toFixed(1)} s of work for one, ${((now() - t1) / 1000).toFixed(0)} s for both by the clock; heap ${gc().toFixed(0)} MB; store ${mb(s.bytes)}, backup ${mb(s.shelf)}${x.told ? '' : ` (${x.said})`}`); await end(t);
    }
  },
  /** Sixteen tabs press at the same moment, each something else. */
  async tabs() { const t = await start({ tabs: 16 }), xs = Array.from({ length: 16 }, (_, i) => wish(t, i % 4 === 3 ? 'plain' : i % 5 === 4 ? 'pay' : 'call', i % 2)), t0 = cpu(), t1 = now(); await Promise.all(xs.map((x, b) => done(t, b, x, 200))); check(xs.every((x) => x.told), `${xs.filter((x) => x.told).length} of 16 are done after ${((now() - t1) / 1000).toFixed(0)} s and ${xs.reduce((s, x) => s + x.presses, 0)} presses, ${((cpu() - t0) / 1000).toFixed(1)} s of work`); check(xs.every((x) => t.count(x).every((c) => c === 1)), 'each of them once'); await end(t); },
  /** A folder in which five hundred devices left their backups. */
  async folder() {
    const t = await start({ place: 'folder' }), box = t.w.people[0].boxes[0], x0 = wish(t, 'call'); await done(t, 0, x0); const [[name, text]] = [...box.paper.files], cost = async () => { const x = wish(t, 'call'), t0 = cpu(), t1 = now(); await done(t, 0, x); return { ok: !!x.told, work: cpu() - t0, ms: now() - t1 }; }, before = await cost();
    for (let i = 0; i < 500; i++) box.paper.files.set(i % 2 ? name.replace(/[0-9a-f]{8}\.cgbackup$/, `${i.toString(16).padStart(8, '0')}.cgbackup`) : `old-${i}-${name}`, text); const a = await cost(), b = await cost(); check(a.ok && b.ok, `a call with 500 more backups in the folder: ${(a.work / 1000).toFixed(1)} s of work the first time, ${(b.work / 1000).toFixed(1)} s after that (${(before.work / 1000).toFixed(2)} s before), ${(b.ms / 1000).toFixed(0)} s by the clock`);
    check(b.work < 10_000, 'less than 10 s of work'); await end(t);
  },
};
for (const [k, f] of Object.entries(PARTS)) if (!only || only.includes(k)) { const t0 = process.hrtime.bigint(); console.log(`${k}:`); await f(); console.log(`  (${(Number(process.hrtime.bigint() - t0) / 1e9).toFixed(0)} s)`); }
console.log(bad ? `load: ${bad} wrong` : 'load: all as it should be'); process.exit(bad ? 1 : 0);
