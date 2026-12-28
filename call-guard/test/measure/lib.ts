// The measurement of docs/COMPLETION-CRITERIA-V7.md after the code freeze (docs/status/MEASURE.md). A criterion is a file here (c01.ts ...) with its runs;
// a run is a list of steps, a step is a command whose answer is counted. This file runs the steps and writes the record that test/done.ts reads.
//
//   node test/measure/c01.ts [run ...] [--smoke] [--only <text in a step's id>] [--part 1/3] [--list]
//
// --part 1/3: every third step from the first: three processes share one run, and the one that ends last writes the record. Resumable (this is --skip, always on): every step that ended is one line of test/logs/measure/<criterion>-<run>.jsonl (append only). A step that was counted for the same files is not run
// again, and a red one neither: criteria V6, "같은 측정을 그냥 다시 돌리지 않아요". A void one (the devnet, not the product) is run again, twice at most, and counted
// as void. The record is written only when every step of the run is there. --smoke: a few rounds, everything goes to MEASURE_WORK/smoke, and no record is written.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CRITERIA, Where, depsOf, record, unmet } from '../done.ts';

export const PKG = path.resolve(import.meta.dirname, '..', '..'), WORK = process.env.MEASURE_WORK ?? '/home/user/measure-work';
export type Counts = Record<string, number>;
/** What a step's output says. `red`: what was wrong (the step still counts). `void`: it says nothing about the product; why. */
export interface Said { counts: Counts; red?: string; void?: string; with?: Record<string, string> }
export interface Step { id: string; cmd: string[]; env?: Record<string, string>; cwd?: string; minutes: number; /** Said when it is too early for this step (it reads what others wrote): nothing is run and nothing is counted. */ early?(): string | undefined; read(out: string, exit: number): Said | Promise<Said> }
export interface RunDef {
  run: string;
  /** Named in the record: the scripts that a change of ends the record (test/done.ts reads the paths out of it). */
  scripts: string[];
  /** The steps are those of another run of this criterion: one measurement, read twice. */
  share?: string;
  /** What is added to when a step is red and its own counts do not show it: a count that has to be 0. */
  zero: string;
  /** smoke: as few as show that it works. */
  steps(smoke: boolean): Step[] | Promise<Step[]>;
  /** How the counts of the steps become one: added up when nothing is said. */
  join?: Record<string, 'max' | 'min' | 'same'>;
  /** After all steps: what is worked out of all of them. */
  sum?(rows: Row[]): Counts;
  with?: () => Record<string, string> | Promise<Record<string, string>>;
}
export interface Row { step: string; covers: string; commit: string; at: string; seconds: number; exit: number | string; counts: Counts; red?: string; void?: string; with?: Record<string, string>; cmd: string; out: string }

/** The devnet that the steps talk to: test/measure/lace.ts's own (its proof server writes no log; node test/measure/lace.ts devnet), or with MEASURE_DEVNET=shared the one on 9944. */
export const DEVNET_ENV: Record<string, string> = process.env.MEASURE_DEVNET === 'shared' ? {} : { INDEXER: 'http://127.0.0.1:18088/api/v4/graphql', NODE_URL: 'http://127.0.0.1:19944', PROOF: 'http://127.0.0.1:16300', PORT_MAP: '9944:19944,8088:18088,6300:16300', NODE_OPTIONS: `--import=${path.join(import.meta.dirname, 'ports.mjs')}` };

/** Things of the machine and not of the product: the round says nothing. */
const MACHINE: [RegExp, string][] = [
  [/Custom error: 196/, 'the DUST of the test wallet was in use (Custom error: 196)'], [/ECONNREFUSED 127\.0\.0\.1:(9944|8088|6300|19944|18088|16300|7799|3100|9335)/, 'a server of the devnet or of the test did not answer'],
  [/no devnet: /, 'no devnet'], [/ENOSPC/, 'no space on the disk'], [/browserType\.(launch|connectOverCDP)/, 'the browser did not start'],
];
export const voidOf = (out: string) => MACHINE.find(([re]) => re.test(out))?.[1];
export const num = (re: RegExp, out: string, i = 1): number => { const m = re.exec(out); if (!m) throw new Error(`the output has no ${re}`); return Number(m[i]); };

export function sh(cmd: string[], o: { env?: Record<string, string>; cwd?: string; minutes?: number; quiet?: boolean } = {}): Promise<{ out: string; exit: number | string }> {
  return new Promise((done) => {
    const p = spawn(cmd[0] === 'node' ? process.execPath : cmd[0], cmd.slice(1), { cwd: o.cwd ?? PKG, env: { ...process.env, ...o.env }, stdio: ['ignore', 'pipe', 'pipe'], detached: true }); let out = '', late = false;
    const all = (s: NodeJS.Signals) => { try { process.kill(-p.pid!, s); } catch { /* gone */ } }, t = setTimeout(() => { late = true; all('SIGKILL'); }, (o.minutes ?? 10) * 60_000);
    for (const s of [p.stdout!, p.stderr!]) s.on('data', (d) => { out += d; if (!o.quiet) process.stdout.write(d); });
    p.on('close', (code, signal) => { clearTimeout(t); all('SIGKILL'); done({ out, exit: late ? `over ${o.minutes} min` : signal ?? code ?? 0 }); });
  });
}
/** Two processes write records of one criterion: one at a time. */
async function alone<T>(f: () => T): Promise<T> {
  mkdirSync(WORK, { recursive: true }); const lock = path.join(WORK, 'record.lock');
  for (let i = 0; ; i++) try { mkdirSync(lock); break; } catch (e) { if (i > 100) throw e; await new Promise((r) => setTimeout(r, 200)); }
  try { return f(); } finally { rmdirSync(lock); }
}

/** after: when every step of a run is there, before its sum() */
export async function measure(criterion: number, file: string, runs: RunDef[], after?: (run: string) => Promise<void>): Promise<void> {
  const args = process.argv.slice(2), smoke = args.includes('--smoke'), i = args.indexOf('--only'), j = args.indexOf('--part'), only = i >= 0 ? args[i + 1] : '', [part, parts] = j >= 0 ? args[j + 1].split('/').map(Number) : [1, 1], names = args.filter((a, k) => !a.startsWith('--') && !(i >= 0 && k === i + 1) && !(j >= 0 && k === j + 1));
  const c = CRITERIA.find((x) => x.n === criterion)!, w = new Where(PKG), dir = smoke ? path.join(WORK, 'smoke') : path.join(PKG, 'test/logs/measure'); let bad = 0;
  for (const n of names) if (!runs.some((r) => r.run === n)) throw new Error(`${n}: one of ${runs.map((r) => r.run).join(', ')}`);
  for (const def of runs.filter((r) => !names.length || names.includes(r.run))) {
    const steps = await def.steps(smoke); if (args.includes('--list')) { for (const s of steps) console.log(`${criterion} ${def.run} ${s.id}: ${s.cmd.join(' ')}`); continue; }
    const need = c.needs.find((x) => (x.run.endsWith(':') ? def.run.startsWith(x.run) : x.run === def.run)), command = `node ${file} ${def.run}${def.scripts.length ? `, which runs ${def.scripts.join(' ')}` : ''}`, covers = w.covers(depsOf(c, def.run), command).hash;
    mkdirSync(dir, { recursive: true }); const name = `${String(criterion).padStart(2, '0')}-${def.run.replace(/[^\w.-]+/g, '-')}`, jsonl = path.join(dir, `${String(criterion).padStart(2, '0')}-${(def.share ?? def.run).replace(/[^\w.-]+/g, '-')}.jsonl`);
    const rows = (): Row[] => (existsSync(jsonl) ? readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Row).filter((r) => r.covers === covers) : []);
    for (const [at, s] of steps.entries()) {
      if (!s.id.includes(only) || at % parts !== part - 1) continue;
      const early = s.early?.(); if (early) { console.log(`\n== ${criterion} ${def.run} / ${s.id}: not yet, ${early}`); continue; }
      for (let had = rows().filter((r) => r.step === s.id); !had.some((r) => !r.void) && had.length < 3; had = rows().filter((r) => r.step === s.id)) {
        console.log(`\n== ${criterion} ${def.run} / ${s.id}${had.length ? ` (void ${had.length} time(s): once more)` : ''}`); const t = Date.now(), began = new Date().toISOString(), { out, exit } = await sh(s.cmd, { env: s.env, cwd: s.cwd, minutes: s.minutes });
        let said: Said; try { said = await s.read(out, typeof exit === 'number' ? exit : -1); } catch (e: any) { const v = voidOf(out); said = v ? { counts: {}, void: v } : { counts: {}, red: `${String(e.message).slice(0, 300)} (exit ${exit})` }; }
        const row: Row = { step: s.id, covers, commit: w.head, at: began, seconds: Math.round((Date.now() - t) / 1000), exit, ...said, cmd: s.cmd.join(' '), out };
        appendFileSync(jsonl, `${JSON.stringify(row)}\n`); console.log(`-- ${s.id}: ${said.void ? `VOID, ${said.void}` : said.red ? `RED, ${said.red}` : 'ok'} ${JSON.stringify(said.counts)} in ${row.seconds} s`);
      }
    }
    const all = rows(), counted = await Promise.all(steps.flatMap((s) => all.filter((r) => r.step === s.id && !r.void).slice(-1).map(async (r) => { if (!def.share) return r; const { red: _, ...bare } = r; try { return { ...bare, ...(await s.read(r.out, typeof r.exit === 'number' ? r.exit : -1)) } as Row; } catch (e: any) { return { ...bare, counts: {}, red: String(e.message) } as Row; } }))), left = steps.filter((s) => !counted.some((r) => r.step === s.id)), voids = all.filter((r) => r.void), counts: Counts = {};
    for (const r of counted) for (const [k, v] of Object.entries(r.counts)) { const how = def.join?.[k]; counts[k] = counts[k] === undefined ? v : how === 'max' ? Math.max(counts[k], v) : how === 'min' ? Math.min(counts[k], v) : how === 'same' ? (counts[k] === v ? v : NaN) : counts[k] + v; }
    if (!left.length) await after?.(def.run); Object.assign(counts, left.length ? {} : def.sum?.(counted)); const reds = counted.filter((r) => r.red); if (reds.length && !(counts[def.zero] > 0)) counts[def.zero] = reds.length;
    const extra = { ...(await def.with?.()), ...Object.assign({}, ...counted.map((r) => r.with ?? {})) }, miss = [...unmet(need?.want ?? [], counts), ...(need?.with ?? []).filter((k) => !extra[k]).map((k) => `${k} missing`)];
    console.log(`\n${criterion} ${def.run}: ${counted.length} of ${steps.length} steps, ${voids.length} void, ${reds.length} red, ${Math.round(all.reduce((a, r) => a + r.seconds, 0) / 6) / 10} min  ${JSON.stringify(counts)}${reds.length ? `\n   red: ${reds.map((r) => `${r.step}: ${r.red}`).join('\n        ')}` : ''}`);
    if (left.length) { bad++; console.log(`   not yet: ${left.map((s) => s.id).join(', ')}${smoke ? '' : '; no record was written'}`); continue; }
    if (smoke) { if (reds.length) bad++; console.log(`   smoke: no record. With these counts the criterion would still ask for: ${miss.join(', ') || 'nothing'}`); continue; }
    const log = `test/logs/measure/${name}.txt`; writeFileSync(path.join(PKG, log), all.map((r) => `### ${r.step} ${r.at} commit ${r.commit.slice(0, 7)} ${r.seconds} s exit ${r.exit}${r.void ? ` VOID ${r.void}` : r.red ? ` RED ${r.red}` : ''}\n$ ${r.cmd}\n${r.void ? r.out.replace(/^/gm, '| ') : r.out}\n`).join('\n'));
    const made = await alone(() => record(PKG, criterion, def.run, { log, command, counts, voids: voids.length, ...(voids.length ? { voidWhy: [...new Set(voids.map((v) => v.void))].join('; ') } : {}), with: extra }));
    console.log(`   record written: commit ${made.commit.slice(0, 7)}, ${log}${miss.length ? `\n   NOT MET: ${miss.join(', ')}` : ', met'}`); if (miss.length) bad++;
  }
  process.exit(bad ? 1 : 0);
}
/** n pieces of `total`, for a run that is split so that a stop loses one piece only. */
export const pieces = (total: number, each: number): number[] => Array.from({ length: Math.ceil(total / each) }, (_, i) => Math.min(each, total - i * each));
