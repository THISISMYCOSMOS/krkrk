// What one piece of .github/workflows/mutants-call-guard.yml found, as GitHub annotations: they can be read without the artifact.   node test/measure/mutant-said.ts c11|c13 1/16
import { readFileSync } from 'node:fs';
const [what, part] = process.argv.slice(2), n = what.slice(1), last = new Map<string, any>();
for (const l of readFileSync(new URL(`../logs/measure/${n}-mutants.jsonl`, import.meta.url), 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); if (r.commit === process.env.GITHUB_SHA || !process.env.GITHUB_SHA) last.set(r.step, r); }
const rows = [...last.values()], sum: Record<string, number> = {}; for (const r of rows) for (const [k, v] of Object.entries(r.counts)) sum[k] = (sum[k] ?? 0) + Number(v);
const bad = rows.filter((r) => r.red || r.void), say = (kind: string, text: string) => console.log(`::${kind} title=${what} ${part}::${text.replace(/%/g, '%25').replace(/\r?\n/g, '%0A').slice(0, 3500)}`);
say('notice', `${rows.length} steps ${JSON.stringify(sum)} ${rows.map((r) => r.step).join(', ')}`);
if (bad.length) say('error', bad.map((r) => `${r.void ? 'VOID' : 'RED'} ${r.step} ${JSON.stringify(r.counts)} ${String(r.void ?? r.red).slice(0, 220)}`).join('\n'));
process.exit(bad.length || !rows.length ? 1 : 0);
