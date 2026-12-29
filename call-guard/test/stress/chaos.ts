// A stress test of the start path (docs/STRESS.md): people with several devices and tabs do everything the start path can do, one over another, while whatever is not ours fails at
// random, and tabs die at any await. After every story all is made well, the person does what the sentences say, and it is judged: the ledger is the private state, nothing took effect
// twice, nothing that was said was untrue, nobody is left without a way on.
//   node test/stress/chaos.ts [--stories 300] [--seed 1] [--minutes 5] [--workers 2] [--features call,pay] [--faults kill,idx-lag] [--table] [--no-shrink] [--until-red]
//   node test/stress/chaos.ts --seed 17 --aim '{"feature":"call"}' --verbose        that story alone, told event by event
//   node test/stress/chaos.ts --story '<json>' [--verbose]                          the story as it was printed
//   node test/stress/chaos.ts --found                                               the defects it found (found.json), told again: which of them are still there
import '../virtual-clock.ts';
import { here } from './per-tab.ts'; // (before the product)
import type { Ev, Result, Story, Teller as Told } from './story.ts';
import type { Aim } from './make.ts';
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const { Teller, FEATURES, DOES } = await import('./story.ts'), { make, NAMES } = await import('./make.ts');
const args = process.argv.slice(2), has = (n: string) => args.includes(n), val = (n: string) => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1]; }, num = (n: string, d: number) => Number(val(n) ?? d);
const SEED = num('--seed', 1), MINUTES = num('--minutes', 0), STORIES = val('--stories') === undefined ? (MINUTES ? Infinity : 300) : num('--stories', 300), WORKERS = num('--workers', 1), feats = (val('--features')?.split(',') ?? FEATURES) as readonly (typeof FEATURES)[number][], faults = val('--faults')?.split(',') ?? NAMES, SHAPES = [1, 2, 3, 4].flatMap((d) => [1, 2, 3, 4].map((t) => [d, t] as const));
const real = process.hrtime.bigint(), secs = () => Number(process.hrtime.bigint() - real) / 1e9;

let current: Told | undefined; const ours = (e: any) => /this process is dead|the harness/.test(String(e?.message));
process.on('unhandledRejection', (e: any) => { const t = here.getStore()?.tab; if (ours(e) || t?.dead) return; current?.w.wrong(`a rejection that nobody took: ${String(e?.stack ?? e).split('\n').slice(0, 4).join(' ')}`); });
process.on('uncaughtException', (e: any) => { const t = here.getStore()?.tab; if (ours(e) || t?.dead) return; current?.w.wrong(`an exception that nobody took: ${String(e?.stack ?? e).split('\n').slice(0, 4).join(' ')}`); });
process.on('warning', () => {});
/** A story that does not end in ten hours of its own time does not end. */
export async function tell(s: Story): Promise<Result> { const t = current = new Teller(s); let x: any; const r = await Promise.race([t.run(), new Promise<Result>((ok) => { x = setTimeout(() => { t.w.wrong(`the story does not end: ${t.w.log.slice(-6).join(' | ')}`); ok({ bad: t.w.bad, allowed: t.allowed, hits: t.w.hits, log: t.w.log, presses: t.w.presses.length, minutes: 600 }); }, 36_000_000); })]); clearTimeout(x); return r; }
/** Defects of the product that were found by this and are not mended yet: counted by name, so that a run shows what is new. --strict: red as any other. Whoever mends one takes it out here. */
const KNOWN: [string, RegExp][] = [
  ['F1 takeOver() without a readable code: "the recovery code has a typing mistake"', /^takeOver: "backup-code-typo"/],
  ['F2 restore from a file, "restore it once more" never switches', /^the backup does not come back on a new device: backup-parted$/],
  ['F3 steps: "already done" of one step, and the others are not', /^steps \S+ \(\d+\) said "\S+" \(already done\)/],
  ['F4 takeOver: a time that slides on, while a request waits for an OK', /was to be decided by a time that is over/],
  ['F5 restoreBackup() rejects without a sentence when the store cannot be read', /^restore threw without a sentence: UnknownError: Internal error: the read failed/],
  ['F7 "backup-first: not sent", and another device sent it on from the backup', /said "[a-z-]+" \(not sent\), and its transaction \S+ was handed over by another device$|holds it \(made on another device, which had given it up\)$|took effect .*\(one was "not sent", and another device sent it on\)$/],
  ['F8 a device whose clock is more than the TTL behind: "did not land, try again" for ever, and no word of the clock', /^a dead end: .*is not done: .*(did-not-land|authority-not-replaced|node-refused).*minutes behind\)$/],
  ['F12 setUpBackup() rejects without a sentence when a write fails', /^setUpBackup threw without a sentence: UnknownError: Internal error: the write failed/],
  ['F13 a file by hand that lacks the open requests of the other device counts as all that it had, and both send', /(no backup that was there holds it|, which the chain has) \(another device had been given a file by hand\)$/],
  ['F14 takeOver: "this device has everything that is in the backup", and a deployment made anew after a refusal is lost from it', /(is not there|took effect .*) \(its refused deployment was made anew on one device, and another one went on\)$/],
  ['F15 a press just before the answer, with a slow store: sent again', /took effect [\d,]+ times .*\(the second press began \d+ ms before the first was answered\)$/],
  ['F16 the backup button: "the record cannot be read, tell the team", and the journal could not be read for a moment', /^backup button: "unreadable", .*io-read:journal/],
  ['F17 startCallGuard() rejects without a sentence when a read of the store fails at that moment', /^start threw without a sentence: UnknownError: Internal error: the read failed/],
  ['F18 a press from before "it reached the chain, but the value here was changed" is sent again', /took effect [\d,]+ times \(.*landed-but-changed/],
  ['F19 patchState after a refused request that landed all the same: "changed elsewhere, tell the team", and it was this app', /: "landed-but-changed", and nothing of that kind happened \(.*(relay|submit|node|window)-/],
  ['F20 a request waits for its backup file, and the backup button waits for that request: 5 minutes', /^key .*: 30\d s without an answer or a way to stop it$/],
  ['F9 once(): "if you did it on another device, restore a backup made there", and it was this device', /said "done-elsewhere", and it was done on this device$/],
];
const known = (bad: string[]) => (has('--strict') || !bad.length ? undefined : KNOWN.find(([, x]) => x.test(bad[0]))?.[0]); // (what is wrong after it comes of it)
/** The kind of what is wrong: without names, numbers and times. */
export const kindOf = (b: string) => b.replace(/\b[0-9a-f]{6,}\b/g, '#').replace(/\bw\d+|old\d+/g, 'w').replace(/\(\d+\)/g, '').replace(/[\d.]+/g, 'n').slice(0, 90);
/** The same thing is still wrong with less in the story. */
async function shrink(s: Story, kind: string, budget = 160): Promise<Story> {
  let left = budget; const red = async (x: Story) => { if (left-- <= 0) return false; const r = await tell(x); return r.bad.some((b) => kindOf(b) === kind); };
  for (let size = Math.ceil(s.events.length / 2); size >= 1; size = size === 1 ? 0 : Math.ceil(size / 2)) for (let i = 0; i < s.events.length;) { const x = { ...s, events: [...s.events.slice(0, i), ...s.events.slice(i + size)] }; if (x.events.length && await red(x)) s = x; else i += size; }
  const less: ((x: Story) => Story)[] = [(x) => ({ ...x, warm: true }), (x) => ({ ...x, people: x.people.slice(0, 1) }), ...s.people.flatMap((_, i) => [...(['idb', 'old', 'strict', 'sync'] as const).map((k) => (x: Story): Story => ({ ...x, people: x.people.map((p, j) => { if (j !== i) return p; const { [k]: _k, ...rest } = p; return rest as typeof p; }) })), (x: Story): Story => ({ ...x, people: x.people.map((p, j) => (j === i ? { ...p, place: 'store' as const } : p)) })]),
    ...s.events.flatMap((_, i) => [(x: Story): Story => ({ ...x, events: x.events.map((e, j) => { if (j !== i) return e; const { twice: _t, wipe: _w, ...rest } = e as any; return rest as Ev; }) }), (x: Story): Story => ({ ...x, events: x.events.map((e, j) => (j === i && e.b > 0 ? { ...e, b: 0 } : e)) }), (x: Story): Story => ({ ...x, events: x.events.map((e, j) => (j === i ? { ...e, t: Math.round(e.t / 1000) * 1000 } : e)) })])];
  for (const f of less) { const x = f(s); if (JSON.stringify(x) !== JSON.stringify(s) && await red(x)) s = x; } return s;
}
interface Sum { stories: number; red: { line: string; kind: string; story: string; seed: number; aim: Aim }[]; allowed: Record<string, number>; cells: Record<string, number>; presses: number; minutes: number }
/** What a worker (or this process alone) does. */
async function work(first: number, step: number, o: { stories: number; until: number }): Promise<Sum> {
  const sum: Sum = { stories: 0, red: [], allowed: {}, cells: {}, presses: 0, minutes: 0 }, kinds = new Map<string, number>(), tried = new Map<string, number>(); let turn = first;
  /** The cell that was hit least; of those that were tried as often, any. */
  const aim = (n: number): Aim => { const score = (f: string, x: string, s: string) => (sum.cells[`${f}|${x}|${s}`] ?? 0) + (tried.get(`${f}|${x}|${s}`) ?? 0); let best: any, low = Infinity; for (let i = 0; i < 24; i++) { const h = (k: number) => { let z = Math.imul((n * 31 + i) ^ (k * 0x9e3779b1), 0x85ebca6b); z ^= z >>> 13; return (Math.imul(z, 0xc2b2ae35) >>> 0) / 2 ** 32; }, f = feats[Math.floor(h(1) * feats.length)], x = faults[Math.floor(h(2) * faults.length)], [d, t] = SHAPES[Math.floor(h(3) * SHAPES.length)], w = score(f, x, `${d}x${t}`); if (w < low) { low = w; best = { feature: f, fault: x, devices: d, tabs: t }; } } if (n % 4 === 0) best.does = DOES[Math.floor(n / 4) % DOES.length]; const k = `${best.feature}|${best.fault}|${best.devices}x${best.tabs}`; tried.set(k, (tried.get(k) ?? 0) + 1); return best; };
  for (; sum.stories < o.stories && secs() < o.until; turn += step) {
    const a = aim(turn), s = make(turn, a), r = await tell(s), shape = `${a.devices}x${a.tabs}`; sum.stories++; sum.presses += r.presses; sum.minutes += r.minutes; for (const [k, n] of Object.entries(r.allowed)) sum.allowed[k] = (sum.allowed[k] ?? 0) + n; for (const [k] of r.hits) { const c = `${k.replace(/:.*$/, '')}|${shape}`; sum.cells[c] = (sum.cells[c] ?? 0) + 1; }
    const old = known(r.bad); if (old) sum.allowed[old] = (sum.allowed[old] ?? 0) + 1; else if (r.bad.length) {
      const kind = kindOf(r.bad[0]), seen = kinds.get(kind) ?? 0; kinds.set(kind, seen + 1); let small = s; if (!has('--no-shrink') && seen < 2) small = await shrink(s, kind); const line = `RED seed ${turn} aim ${JSON.stringify(a)}: ${r.bad[0].slice(0, 400)}`; sum.red.push({ line, kind, story: JSON.stringify(small), seed: turn, aim: a }); console.log(line); if (seen < 2) console.log(`    story (${small.events.length} of ${s.events.length} events): ${JSON.stringify(small)}`); if (has('--until-red')) break;
    } else if (has('--lines')) console.log(`ok seed ${turn} ${JSON.stringify(a)} ${r.presses} presses, ${r.minutes.toFixed(0)} min${Object.keys(r.allowed).length ? `, as ${Object.keys(r.allowed)} say` : ''}`);
  }
  return sum;
}
const merge = (l: Sum[]): Sum => { const out: Sum = { stories: 0, red: [], allowed: {}, cells: {}, presses: 0, minutes: 0 }; for (const s of l) { out.stories += s.stories; out.presses += s.presses; out.minutes += s.minutes; out.red.push(...s.red); for (const k of ['allowed', 'cells'] as const) for (const [a, n] of Object.entries(s[k])) out[k][a] = (out[k][a] ?? 0) + n; } return out; };
function table(s: Sum) {
  const rows = [...FEATURES], hit = (f: string, x: string, shape?: string) => Object.entries(s.cells).filter(([k]) => { const [a, b, c] = k.split('|'); return a === f && b === x && (!shape || c === shape); }).reduce((n, [, v]) => n + v, 0);
  console.log(`\n${'fault'.padEnd(14)}${[...rows, '-'].map((f) => f.padStart(7)).join('')}   shapes seen (of 16)`); for (const x of NAMES) console.log(`${x.padEnd(14)}${[...rows, '-'].map((f) => String(hit(f, x) || '.').padStart(7)).join('')}   ${SHAPES.filter(([d, t]) => rows.some((f) => hit(f, x, `${d}x${t}`))).length}`);
  const all = rows.length * NAMES.length * SHAPES.length, seen = rows.reduce((n, f) => n + NAMES.reduce((m, x) => m + SHAPES.filter(([d, t]) => hit(f, x, `${d}x${t}`)).length, 0), 0), blind = rows.flatMap((f) => NAMES.filter((x) => !hit(f, x)).map((x) => `${f}+${x}`)); console.log(`cells feature x fault x (devices x tabs): ${seen} of ${all} seen; feature x fault never seen: ${blind.join(', ') || 'none'}`); console.log(`besides: ${DOES.map((x) => `${x} ${Object.entries(s.cells).filter(([k]) => k.split('|')[1] === `do-${x}` || k.split('|')[1] === x).reduce((n, [, v]) => n + v, 0)}`).join(', ')}`);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (has('--found')) { let there = 0; for (const [id, s] of Object.entries(JSON.parse(readFileSync(new URL('./found.json', import.meta.url), 'utf8')) as Record<string, Story>)) { const r = await tell(s); if (r.bad.length) there++; console.log(`${r.bad.length ? 'there ' : 'gone  '} ${id}${r.bad.length ? `: ${r.bad[0].slice(0, 200)}` : ''}`); } console.log(`found: ${there} of them are there`); process.exit(there ? 1 : 0); }
  const one = val('--story') ?? (has('--aim') ? JSON.stringify(make(SEED, JSON.parse(val('--aim')!))) : undefined);
  if (one) { const s = JSON.parse(one.startsWith('@') ? readFileSync(one.slice(1), 'utf8') : one) as Story; if (has('--verbose')) console.log(JSON.stringify(s)); let r = await tell(s); if (r.bad.length && has('--shrink')) { const x = await shrink(s, kindOf(r.bad[0])); console.log(`    story (${x.events.length} of ${s.events.length} events): ${JSON.stringify(x)}`); r = await tell(x); } if (has('--verbose')) console.log(r.log.join('\n')); for (const b of r.bad) console.log(`RED ${b}`); console.log(r.bad.length ? `${r.bad.length} wrong` : `ok, ${r.presses} presses, allowed ${JSON.stringify(r.allowed)}`); process.exit(r.bad.length ? 1 : 0); }
  if (process.send && has('--child')) { const s = await work(SEED, num('--step', 1), { stories: STORIES, until: MINUTES ? MINUTES * 60 : Infinity }); process.send(s, () => process.exit(0)); await new Promise(() => {}); }
  const sum = WORKERS <= 1 ? await work(SEED, 1, { stories: STORIES, until: MINUTES ? MINUTES * 60 : Infinity }) : merge(await Promise.all(Array.from({ length: WORKERS }, (_, i) => new Promise<Sum>((ok, no) => { const rest = args.filter((a, j) => !['--seed', '--workers', '--stories'].includes(a) && !['--seed', '--workers', '--stories'].includes(args[j - 1])); let got: Sum | undefined; const c = fork(fileURLToPath(import.meta.url), [...rest, '--child', '--seed', String(SEED + i), '--step', String(WORKERS), ...(Number.isFinite(STORIES) ? ['--stories', String(Math.ceil(STORIES / WORKERS))] : [])], { execArgv: ['--max-semi-space-size=64'], stdio: ['ignore', 'inherit', 'inherit', 'ipc'] }); c.on('message', (m) => { got = m as Sum; }); c.on('exit', (code) => (got ? ok(got) : no(new Error(`a worker ended with ${code}`)))); }))));
  if (has('--table')) table(sum); if (val('--json')) writeFileSync(val('--json')!, JSON.stringify(sum)); const kinds = new Map<string, number>(); for (const r of sum.red) kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1); for (const [k, n] of [...kinds].sort((a, b) => b[1] - a[1])) console.log(`  ${n} x ${k}`);
  console.log(`chaos: ${sum.stories} stories from seed ${SEED}, ${sum.presses} presses, ${(sum.minutes / 60).toFixed(0)} hours of their time in ${secs().toFixed(0)} s (${(sum.stories / secs() * 60).toFixed(0)} a minute), ${sum.red.length} red; allowed by name: ${Object.entries(sum.allowed).sort().map(([k, n]) => `${k} ${n}`).join(', ') || 'none'}`); process.exit(sum.red.length ? 1 : 0);
}
