// The place in docs/EVIDENCE*.md for what was measured after the freeze: docs/status/RESULTS.md, made from docs/status/records/<n>.json. It judges nothing (test/done.ts does).
//   node test/measure/results.ts            writes it (the last step of test/measure/all.ts; again after a session's record was added)
// It is no file of test/done.ts's DOCS on purpose: EVIDENCE links to it and stays as it was frozen, so filling in the results ends no record.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { CRITERIA, judge, Where } from '../done.ts';
const PKG = path.resolve(import.meta.dirname, '..', '..'), FILE = 'docs/status/RESULTS.md';
/** The text for the records that lie in `root`. */
export async function results(root: string): Promise<string> {
  const w = new Where(root), { verdicts, n } = await judge(root), out = ['# 0.2.1을 재서 나온 것', '', '> 기록(`docs/status/records/`)에서 만들어요. 손으로 고치지 마세요: `node test/measure/results.ts`. 합격인지는 `npm run done`이 말해요. 기준의 말은 [완료 기준 7판](../COMPLETION-CRITERIA-V7.md)에 있어요.', '', `16개 가운데 ${n}개가 찼어요.`, ''];
  for (const c of CRITERIA) {
    const runs = w.record(c.n)?.runs ?? [], holds = verdicts.find((v) => v.n === c.n)!.holds; out.push(`## ${c.n}. ${c.name}`, ''); if (!runs.length) { out.push('아직 안 쟀어요.', ''); continue; }
    out.push(holds ? '찼어요.' : '**아직 안 찼어요.**', '', '| 잰 것 | 나온 수 | 무효 | 커밋 | 기록 |', '|---|---|---|---|---|');
    for (const r of runs) out.push(`| ${r.run} | ${Object.entries(r.counts).map(([k, v]) => `${k} ${v}`).join(', ') || '-'} | ${r.voids}${r.voidWhy ? ` (${r.voidWhy.replaceAll('|', '/')})` : ''} | ${r.commit.slice(0, 7)} | \`${r.log}\` |`);
    out.push('');
  }
  return out.join('\n');
}
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) { writeFileSync(path.join(PKG, FILE), await results(PKG)); console.log(`wrote ${FILE}`); }
