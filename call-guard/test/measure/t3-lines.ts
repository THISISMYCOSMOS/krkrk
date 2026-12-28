// T3's lines for 0.2.0: the sealed judge's verdicts of this package (lab, devnet), beside the other arms' lab verdicts of test/logs/gate3-T3-R3, go to the sealed
// lab/t3/analyze.ts. That program knows this package's arm by the name cg-start only, so copies with the name changed are what it reads; nothing else is touched.
//   node test/measure/t3-lines.ts DIR [--no-lab]      DIR: test/logs/measure/t3-<package>, written by test/measure/{c04,c11}.ts
// (다)'s "wrong" and (라)'s "hands" are the judge's. (라) is split as criteria V6 says: BS4 is raOriginal (the number of runs with more hands, as it is), the rest is ra.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { PLAN } from './t3-plan.ts';
const PKG = path.resolve(import.meta.dirname, '../..'), dir = path.resolve(process.argv[2]), noLab = process.argv.includes('--no-lab'), R3 = path.join(PKG, 'test/logs/gate3-T3-R3'), out = path.join(dir, 'lines');
const text = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8') : gunzipSync(readFileSync(`${f}.gz`)).toString()), rows = (f: string): any[] => text(f).split('\n').filter(Boolean).map((l) => JSON.parse(l));
const ours = (r: any) => ({ ...r, subject: r.subject === 'cg-start-020' ? 'cg-start' : r.subject, ...(r.id ? { id: String(r.id).replace('cg-start-020/', 'cg-start/') } : {}) }), put = (d: string, v: any[]) => { mkdirSync(path.join(out, d), { recursive: true }); writeFileSync(path.join(out, d, 'verdicts.jsonl'), v.map((x) => `${JSON.stringify(x)}\n`).join('')); };
const parts = readdirSync(dir).filter((d) => /^(grid|scenes)-/.test(d)), cells = readdirSync(path.join(dir, 'devnet'));
const theirs = [...rows(path.join(R3, 'lab-grid/verdicts.jsonl')), ...rows(path.join(R3, 'lab-sources/verdicts.jsonl'))].filter((r) => r.subject !== 'cg-start'), mine = noLab ? [] : parts.flatMap((d) => rows(path.join(dir, d, 'verdicts.jsonl'))).map(ours), dev = cells.flatMap((c) => rows(path.join(dir, 'devnet', c, 'verdicts.jsonl'))).map(ours);
put('lab', [...theirs, ...mine]); put('devnet', dev);
const r = spawnSync(process.execPath, ['lab/t3/analyze.ts', '--lab', path.join(out, 'lab'), '--devnet', path.join(out, 'devnet'), '--plan', PLAN, '--scope', 'docs/gate3/T3-SCOPE.json', '--eligible', 'docs/gate3/T2B-ELIGIBILITY.json', '--out', path.join(out, 'analysis.json'), '--md', path.join(out, 'analysis.md'), '--cells-tsv', path.join(out, 'cells.tsv')], { cwd: PKG, encoding: 'utf8' });
if (!existsSync(path.join(out, 'analysis.json'))) throw new Error(`analyze: ${r.stderr || r.stdout}`);
const a = JSON.parse(readFileSync(path.join(out, 'analysis.json'), 'utf8')), ok = (k: string) => (a.lines[k].status === 'pass' ? 1 : 0), ra = a.lines['라'].why as string[], bs4 = ra.filter((w) => /\bBS4\b/.test(w)), over = (a.times as any[]).filter((t) => !t.ok).map((t) => t.cell), gap = (c: string) => { const t = a.times.find((x: any) => x.cell === c); return t?.cg && t?.b4 ? t.cg - t.b4 : NaN; }, SLOW = ['S3.wallet-reject.reopen', 'S5.offline.backup-import'];
for (const k of ['가', '나', '다', '라', '마']) console.log(`(${k}) ${a.lines[k].status}${a.lines[k].why.length ? `: ${a.lines[k].why.slice(0, 6).join('; ')}` : ''}`);
for (const t of a.times) console.log(`time ${t.cell}: ${t.cg} against ${t.b4} ms, runs ${t.n.join(' and ')}${t.ok ? '' : '  OVER'}`);
console.log(`= ${JSON.stringify({ ga: ok('가'), na: ok('나'), da: ok('다'), ma: ok('마'), raOther: ra.length - bs4.length, raOriginal: bs4.length ? Number(/CG (\d+)\//.exec(bs4[0])?.[1] ?? 1) : 0, perCell: Math.min(...a.times.map((t: any) => Math.min(...t.n))), refuseOverMs: gap(SLOW[0]), importOverMs: gap(SLOW[1]), otherCells: a.times.filter((t: any) => !SLOW.includes(t.cell)).length, newlyOver: over.filter((c: string) => !SLOW.includes(c)).length })}`);
