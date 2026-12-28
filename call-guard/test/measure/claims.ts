// Criterion 9, `numbers`: every number that README, START and EVIDENCE say was measured stands in the log named beside it.   node test/measure/claims.ts [--list]
//   a claim      a number with a unit (회, 줄, times, ms ...) or n/m. Its logs: the paths in backquotes in the same line, else those that docs/status/claims.ts gives for that line
//   claims.ts    { "<file>": [{ "has": "<words of the line>", "log": ["test/logs/..."] } or { "has": ..., "why": "<why this is no measurement: a limit the code sets, a sum of the row>" }] }
//   mismatch     a number that is in none of the logs of its line; withoutLog: a line with numbers and no log (or one that is not there) and no reason
//   t3Missing    a paragraph that compares with what a person writes by hand and does not say that T3 was not passed; limitsWithoutTag: an item of LIMITS without its tag
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { CLAIMS } from '../../docs/status/claims.ts';
const PKG = path.resolve(import.meta.dirname, '..', '..'), text = (f: string) => readFileSync(path.join(PKG, f), 'utf8'), LIST = process.argv.includes('--list');
const NOTES: Record<string, { has: string; log?: string[]; why?: string }[]> = CLAIMS;
const NUM = /\d[\d,]*\/\d[\d,]*\d|\d\/\d|\d[\d,]*(?:\.\d+)?(?= ?(?:회|줄|건|번(?!째)|개|초|ms\b|칸|runs?\b|times\b|rounds?\b|lines?\b|calls?\b|cells?\b|seconds?\b|s\b|histories\b))/g, PATH = /`((?:test|docs|lab)\/[\w./-]+\.(?:txt|jsonl|json|md|log))`/g;
let claims = 0, mismatch = 0, withoutLog = 0, t3Missing = 0, limitsWithoutTag = 0; const say = (kind: string, f: string, i: number, s: string) => { if (LIST) console.log(`${kind} ${f}:${i + 1} ${s}`); };
for (const f of ['README', 'docs/START', 'docs/EVIDENCE'].flatMap((x) => [`${x}.md`, `${x}.en.md`])) {
  let code = false; for (const [i, l] of text(f).split('\n').entries()) {
    if (l.startsWith('```')) code = !code; if (code || l.startsWith('```') || l.startsWith('#')) continue;
    if (/직접 (?:짠|구현)|hand[- ]?(?:written|made)|written by hand|write it yourself/i.test(l) && /같은 만큼|만큼 지|as (?:well|much) as|protects? as/i.test(l) && !/불합격|미통과|통과하지 못|말할 수 없|못 (?:말|써)|did not pass|not passed|fail|cannot say|can't say/i.test(l) && !NOTES[f]?.some((n) => n.why && l.includes(n.has))) { t3Missing++; say('T3', f, i, l.slice(0, 120)); }
    const nums = [...new Set([...l.replace(/`[^`]*`|\]\([^)]*\)/g, ' ').matchAll(NUM)].map((m) => m[0]))]; if (!nums.length) continue; const note = NOTES[f]?.find((n) => l.includes(n.has)); if (note?.why) continue; claims += nums.length;
    const logs = [...[...l.matchAll(PATH)].map((m) => m[1]), ...(note?.log ?? [])], gone = logs.filter((x) => !existsSync(path.join(PKG, x))); if (!logs.length || gone.length) { withoutLog++; say('NO LOG', f, i, `${gone.join()} ${nums.join(' ')} | ${l.slice(0, 90)}`); if (!logs.length) continue; }
    const has = new Set(logs.filter((x) => !gone.includes(x)).map(text).join('\n').replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g)), bad = nums.filter((n) => n.replace(/,/g, '').split('/').some((q) => !has.has(q))); mismatch += bad.length; if (bad.length) say('NOT IN THE LOG', f, i, `${bad.join(' ')} | ${logs.join(', ')}`);
  }
}
for (const [f, tag] of [['docs/LIMITS.md', /\[(?:원리로 못 막음|안 만듦|안 잼|고쳤어요)\]/], ['docs/LIMITS.en.md', /\[[^\]]+\]/]] as const) for (const [i, l] of text(f).split('\n').entries()) if (/^\d+\. /.test(l) && !tag.test(l)) { limitsWithoutTag++; say('NO TAG', f, i, l.slice(0, 90)); }
console.log(`claims ${claims} mismatch ${mismatch} withoutLog ${withoutLog} t3Missing ${t3Missing} limitsWithoutTag ${limitsWithoutTag}`);
process.exit(mismatch + withoutLog + t3Missing + limitsWithoutTag ? 1 : 0);
