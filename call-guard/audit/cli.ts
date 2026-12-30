// call-guard audit <folder>: static look at a DApp's source for the places DAPP-SCAN found by hand.
// Results are places to check ("확인할 곳"), not vulnerabilities. Reads files only; nothing is sent anywhere.
//   npx call-guard audit <folder> [--json] [--include-tests] [--notes]
import path from 'node:path';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { audit, type AuditReport } from './scan.ts';
import { RULES } from './rules.ts';

export const USAGE = 'usage: npx call-guard audit <folder> [--json] [--include-tests] [--notes]';
const WHEN_NOT = 'docs/WHEN-NOT.md';
const RULES_DOC = 'audit/RULES.md';

export function formatText(r: AuditReport, showNotes = false): string {
  const out: string[] = [];
  const places = r.findings.filter((f) => !f.info);
  const notes = r.findings.filter((f) => f.info);
  out.push(`call-guard audit: ${r.root}`);
  out.push(`  파일 ${r.filesScanned}개를 읽었어요. 건너뛴 파일 ${r.skipped.length}개(못 읽음·너무 큼). ${(r.ms / 1000).toFixed(2)}초.`);
  for (const s of r.skipped.slice(0, 20)) out.push(`  - 건너뜀 ${s.file}: ${s.reason}`);
  if (r.skipped.length > 20) out.push(`  - 건너뜀 ${r.skipped.length - 20}개 더`);
  if (!places.length) out.push('  확인할 곳 0곳.');
  else {
    out.push(`  확인할 곳 ${places.length}곳 (취약점 판정이 아니에요. 규칙마다 거짓 양성 예는 ${RULES_DOC}):`);
    for (const rule of RULES) {
      const hits = places.filter((f) => f.rule === rule.id);
      if (!hits.length) continue;
      out.push('');
      out.push(`[${rule.category}] ${rule.title} (${rule.id}) ${hits.length}곳`);
      for (const h of hits) out.push(`  ${h.file}:${h.line}  ${h.message}`);
    }
  }
  if (notes.length) {
    out.push('');
    if (showNotes) { out.push(`참고 ${notes.length}개:`); for (const n of notes) out.push(`  ${n.file}:${n.line}  ${n.message}`); }
    else out.push(`참고 ${notes.length}개(탭 잠금 사용 등). --notes로 보여요.`);
  }
  out.push('');
  if (r.notNeeded) {
    out.push(`필요 없음: 기기에 비공개 상태를 두는 흔적(privateStateId, 직접 만든 저장소, localStorage의 비밀)을 못 찾았어요.`);
    out.push(`  call-guard가 필요 없는 경우는 ${WHEN_NOT}에 있어요. 정적 점검이라 놓친 곳이 있을 수 있어요.`);
  } else {
    out.push(`비공개 상태를 기기에 두는 흔적 ${r.privateStateSigns.length}곳. 위의 곳을 확인하고, 상태를 주 비밀이나 체인에서 다시 만들 수 있다면 ${WHEN_NOT}를 보세요.`);
  }
  return out.join('\n');
}

/** Runs the audit. Returns the exit code: 0 when the scan finished (whatever it found), 2 on bad usage. */
export async function main(argv: string[], log: (s: string) => void = console.log, err: (s: string) => void = console.error): Promise<number> {
  const args = argv[0] === 'audit' ? argv.slice(1) : argv;
  if (args.includes('--help') || args.includes('-h')) { log(USAGE); return 0; }
  const folders = args.filter((a) => !a.startsWith('--'));
  const unknown = args.filter((a) => a.startsWith('--') && !['--json', '--include-tests', '--notes'].includes(a));
  if (folders.length !== 1 || unknown.length) { err(unknown.length ? `call-guard audit: unknown option ${unknown.join(' ')}\n${USAGE}` : USAGE); return 2; }
  const dir = folders[0];
  if (!existsSync(dir) || !statSync(dir).isDirectory()) { err(`call-guard audit: no folder at ${dir}`); return 2; }
  const report = audit(dir, { includeTests: args.includes('--include-tests') });
  if (args.includes('--json')) log(JSON.stringify({ ...report, whenNot: report.notNeeded ? WHEN_NOT : undefined }, null, 2));
  else log(formatText(report, args.includes('--notes')));
  return 0;
}

// Direct run: node audit/cli.ts <folder>
if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
}
