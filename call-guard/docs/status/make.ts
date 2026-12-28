// Makes the situation table of criterion 13 from what the tests printed, and the pages people read.
//   for each test: WRITE=1 node test/situations....unit.ts > <log>
//   node docs/status/make.ts <log>...     puts what the logs say into docs/status/cells.json (cells of other tests stay; those the log of a whole test does not have any more go), then writes the pages
//   node docs/status/make.ts              writes docs/SITUATIONS.md and docs/NOT-DONE.md from docs/status/
//   node docs/status/make.ts --check      nothing is written: exits 1 when a page or the table is not what its sources say
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { faults, LIMIT_OF, page } from './not-done.ts';
import { COLS, EXTRA, LATE, NEVER, PATHS, ROOTS, ROWS, SAME, testOf } from './table.ts';

const HERE = new URL('./', import.meta.url), ROOT = new URL('../../', HERE), CELLS = new URL('cells.json', HERE);
const text = (f: string) => { const u = new URL(f, ROOT); return existsSync(u) ? readFileSync(u, 'utf8') : null; };
export type Status = 'kept' | 'never' | 'limit' | 'red' | 'blank' | 'unmeasured';
export interface CellRow { status: Status; test?: string; line?: string; says?: string; also?: string[]; why?: string; at?: string; limit?: string; silent?: 'loss' | 'double'; root?: string; same?: string; /** A blank that a session's run fills (test/done.ts measured()). */ by?: string[] }
export interface Table { made: string; cells: Record<string, CellRow> }

/** The lines the tests print. */
export function parse(log: string): Record<string, CellRow> {
  const out: Record<string, CellRow> = {};
  for (const l of log.split('\n')) {
    const m = /^(ok|RED|LIMIT (.+?)) \[([bn]\.[a-z]+\.[a-z-]+)\] hits=(\d+) says=(.*)$/.exec(l); if (!m) continue; const [, head, lim, id, , rest] = m, test = testOf(id), line = `[${id}]`;
    if (head === 'ok') out[id] = { status: 'kept', test, line, says: rest };
    else if (head === 'RED') { const i = rest.indexOf(' | '); out[id] = { status: 'red', test, line, says: rest.slice(0, i), why: rest.slice(i + 3) }; }
    else { const s = / (loss|double)$/.exec(lim); out[id] = { status: 'limit', test, line, says: rest, limit: s ? lim.slice(0, -s[0].length) : lim, ...(s ? { silent: s[1] as 'loss' } : {}) }; }
  }
  return out;
}
/** Every cell there is: what ran, what a person wrote, and blank for the rest. */
export function build(ran: Record<string, CellRow>): Record<string, CellRow> {
  const cells: Record<string, CellRow> = {}, root = new Map(ROOTS.flatMap((r) => r.cells.map((c) => [c, r.id])));
  for (const p of Object.keys(PATHS)) for (const row of Object.keys(ROWS)) for (const col of Object.keys(COLS)) {
    const id = `${p}.${row}.${col}`, no = NEVER.find((n) => n.path === p && n.rows.includes(row) && n.cols.includes(col));
    if (ran[id]) cells[id] = { ...ran[id], ...(root.has(id) && ran[id].status === 'red' ? { root: root.get(id) } : {}) };
    else if (no) cells[id] = { status: 'never', why: no.why, at: no.at };
    else if (SAME[id]) cells[id] = { status: 'blank', same: SAME[id][0], why: SAME[id][1] };
    else cells[id] = { status: 'blank', why: '시험이 없어요' };
  }
  for (const [id, c] of Object.entries(cells)) if (c.same) { const o = cells[c.same]; cells[id] = { ...o, same: c.same, why: c.why }; }
  for (const [id, e] of Object.entries(EXTRA)) cells[id] = 'blank' in e ? { status: 'blank', why: e.blank, by: e.by } : { status: 'kept', test: e.test, line: e.line };
  return cells;
}
/** What in the table does not hold together. */
export function wrong(t: Table): string[] {
  const out: string[] = [], { cells } = t;
  for (const n of NEVER) { const [f, what] = n.at.split(' :: '); if (!text(f)?.includes(what)) out.push(`${n.rows[0]}: ${f} has no "${what}"`); }
  for (const [id, c] of Object.entries(cells)) { const [p, row, col] = id.split('.'); if (c.status !== 'never' && NEVER.some((n) => n.path === p && n.rows.includes(row) && n.cols.includes(col))) out.push(`${id} is ${c.status}, and docs/status/table.ts says it cannot happen`); }
  for (const r of ROOTS) for (const c of r.cells) if (cells[c]?.status !== 'red') out.push(`${r.id} (docs/status/table.ts) names ${c}, which is ${cells[c]?.status}`);
  for (const [id, c] of Object.entries(cells)) { if (c.status === 'red' && !c.root) out.push(`${id} is red and nothing says what it comes from (ROOTS)`); if (c.test && text(c.test) === null) out.push(`${id}: no ${c.test}`); }
  for (const [id, e] of Object.entries(EXTRA)) if (!('blank' in e) && !text(e.test)?.includes(e.line)) out.push(`${id}: ${e.test} has no "${e.line}"`);
  const late = [...(text('docs/LATE-DEFECTS.md') ?? '').split('## "됐다"')[0].matchAll(/^\| (\d+) \|/gm)].map((m) => Number(m[1])); for (const n of late) if (!LATE[n]?.length) out.push(`late defect ${n} has no cell`);
  for (const [n, ids] of Object.entries(LATE)) for (const id of ids) if (!cells[id]) out.push(`late defect ${n}: no cell ${id}`);
  return out;
}
/** A cell that is not kept must have its item on the list of criterion 14. */
export const unanswered = (cells: Record<string, CellRow>): string[] => [...new Set(Object.values(cells).filter((c) => c.status === 'limit' && !LIMIT_OF[c.limit!]).map((c) => `limit "${c.limit}" of a cell is on no item of docs/status/not-done.ts (LIMIT_OF)`))];
export const count = (cells: Record<string, CellRow>, p?: string) => { const n: Record<Status, number> = { kept: 0, never: 0, limit: 0, red: 0, blank: 0, unmeasured: 0 }; for (const [id, c] of Object.entries(cells)) if (!p || id.startsWith(`${p}.`)) n[c.status]++; return n; };

const NAME: Record<Status, string> = { kept: '지킴', never: '일어날 수 없음', limit: '안 지킴', red: '빨강', blank: '빈칸', unmeasured: '안 잼' }, MARK: Record<Status, string> = { kept: '✓', never: '·', limit: '△', red: '✗', blank: '(빈칸)', unmeasured: '?' };
const cell = (s: string) => s.replaceAll('|', '\\|').replace(/\s+/g, ' ');
function situations(t: Table): string {
  const { cells } = t, out: string[] = [], say = (...s: string[]) => out.push(...s), silent = (c: CellRow) => (c.silent === 'loss' ? ' 상태를 잃어요.' : c.silent === 'double' ? ' 모르게 두 번 될 수 있어요.' : '');
  say('# 상황표 (완료 기준 13)', '', '> 이 문서는 `docs/status/`에서 만들어요. 손으로 고치지 마세요: `node docs/status/make.ts`', '', '사람이나 앱이 할 수 있는 일(가로)마다, 지금까지 문제가 난 상황(세로)에서 무엇이 되는지를 적은 표예요. 칸은 넷 중 하나예요: **지킴**(시험이 그 상황을 실제로 만들고 봤어요), **일어날 수 없음**(까닭과 코드 위치), **안 지킴**(한계 문서의 번호), **빈칸**. 시험이 결함을 보여 주는 칸은 **빨강**으로 남겨요. 표는 가짜 체인, 가짜 지갑, 가짜 증명 위의 결과예요. 실제 망에서 본 것은 [EVIDENCE.md](EVIDENCE.md)에 있어요.', '');
  say('| 길 | 지킴 | 일어날 수 없음 | 안 지킴 | 그중 모르게 잃거나 두 번 되는 것 | 빨강 | 빈칸 |', '|--|--|--|--|--|--|--|');
  for (const [p, name] of [...Object.entries(PATHS), ['x', '문서·도구·API']] as const) { const n = count(cells, p); say(`| ${name} | ${n.kept} | ${n.never} | ${n.limit} | ${Object.entries(cells).filter(([id, c]) => id.startsWith(`${p}.`) && c.status === 'limit' && c.silent).length} | ${n.red} | ${n.blank} |`); }
  say('', '## 빨강: 시험이 보여 준 결함', '', '심한 것부터예요. 1은 상태를 잃거나 두 번 될 수 있는 것, 2는 막다른 길이거나 틀린 문장이에요.', '', '| # | 심함 | 무엇 | 칸 |', '|--|--|--|--|'); for (const r of ROOTS) say(`| ${r.id} | ${r.sev} | ${cell(r.what)} | ${r.cells.map((c) => `\`${c}\``).join(' ')} |`);
  for (const [p, name] of Object.entries(PATHS)) {
    say('', `## ${name} 한눈에`, '', '✓ 지킴 · 일어날 수 없음 △ 안 지킴 ✗ 빨강', ''); const rows = Object.keys(ROWS); say(`| 상황 | ${rows.map((r) => ROWS[r]).join(' | ')} |`, `|--|${rows.map(() => '--').join('|')}|`); for (const [col, [g, what]] of Object.entries(COLS)) say(`| ${g}: ${what} | ${rows.map((r) => { const c = cells[`${p}.${r}.${col}`]; return MARK[c.status] + (c.silent ? '!' : ''); }).join(' | ')} |`); say('', '`△!`는 안 지키면서 사람에게도 말하지 않는 칸이에요. 상태를 잃거나 두 번 될 수 있어요.');
  }
  say('', '## 칸마다', '', '"보이는 것"은 시험이 그 칸에서 차례로 들은 것이에요. 두 길 다 권고 코드이고(문장은 맨 아래), 괄호 안은 버튼을 누르거나 다시 연 뒤에 나온 것이에요. 시험 파일을 `WRITE=1 node <파일> <칸>`으로 돌리면 그 줄이 나와요.');
  for (const [p, name] of Object.entries(PATHS)) for (const [row, what] of Object.entries(ROWS)) {
    say('', `### ${name}: ${what}`, '', '| 상황 | 결과 | 보이는 것이나 까닭 | 시험 |', '|--|--|--|--|');
    for (const [col, [g, w]] of Object.entries(COLS)) { const c = cells[`${p}.${row}.${col}`], res = c.status === 'limit' ? `안 지킴 (${/^\d/.test(c.limit!) ? `[한계 ${c.limit}](LIMITS.md)` : c.limit}).${silent(c)}` : c.status === 'red' ? `**빨강** ${c.root ?? ''}` : NAME[c.status];
      say(`| ${g}: ${w} | ${res} | ${cell([c.same ? `${c.why} (\`${c.same}\`)` : c.status === 'red' || c.status === 'kept' || c.status === 'limit' ? '' : c.why ?? '', c.says ? `\`${c.says.replaceAll('`', "'")}\`` : '', c.at ? `\`${c.at}\`` : ''].filter(Boolean).join(' '))} | ${c.test ? `\`${c.test.replace('test/', '')}\` \`${c.line}\`` : ''} |`); }
  }
  say('', '## 문서·도구·API', '', '앞에서 늦게 찾은 결함 가운데 사람이 누르는 일이 아닌 것을 잇는 줄이에요.', '', '| 칸 | 무엇 | 결과 | 시험 |', '|--|--|--|--|'); for (const [id, e] of Object.entries(EXTRA)) say(`| \`${id}\` | ${e.what} | ${'blank' in e ? `빈칸. ${e.blank}` : '지킴'} | ${'blank' in e ? '' : `\`${e.test}\` "${cell(e.line)}"`} |`);
  say('', '## 늦게 찾은 결함과 칸', '', '[LATE-DEFECTS.md](LATE-DEFECTS.md)의 번호예요.', '', '| 번호 | 칸 |', '|--|--|'); for (const [n, ids] of Object.entries(LATE)) say(`| ${n} | ${ids.map((i) => `\`${i}\` ${NAME[cells[i].status]}`).join(', ')} |`);
  const advice = text('start/advice.ts')!, codes = [...new Set(Object.values(cells).flatMap((c) => (c.says ?? '').match(/[a-z]+(?:-[a-z]+)+/g) ?? []).concat(['saved', 'restored', 'checking', 'refused', 'cancelled', 'offline']))].sort(); say('', '## 권고 코드의 문장', '', '| 코드 | 사람이 보는 문장 |', '|--|--|'); for (const c of codes) { const m = new RegExp(`\\n  '?${c}'?: \\{\\s*\\n?\\s*ko: (['"\`])((?:\\\\.|(?!\\1)[\\s\\S])*)\\1`).exec(advice); if (m) say(`| \`${c}\` | ${cell(m[2].replaceAll("\\'", "'"))} |`); }
  return `${out.join('\n')}\n`;
}
export const load = (): Table => (existsSync(CELLS) ? JSON.parse(readFileSync(CELLS, 'utf8')) : { made: '', cells: {} });

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').slice(-3).join('/'))) {
  const args = process.argv.slice(2), check = args.includes('--check'), logs = args.filter((a) => !a.startsWith('--')), old = load(), ran: Record<string, CellRow> = {};
  for (const [id, c] of Object.entries(old.cells)) if (c.test && !c.same && /^[bn]\./.test(id)) { const { root: _, ...rest } = c; void _; ran[id] = rest; } const now: Record<string, CellRow> = {};
  for (const l of logs) for (const [id, c] of Object.entries(parse(readFileSync(l, 'utf8')))) { const o = now[id]; const more = o?.status === c.status ? [...new Set([...o.also ?? [], ...o.says!.split(' > ')])].filter((s) => !c.says!.split(' > ').includes(s)) : []; now[id] = { ...c, ...(more.length ? { also: more } : {}) }; } // (what is heard first depends on what else is running: `also` was heard in another run)
  for (const l of logs) { const s = readFileSync(l, 'utf8'); if (!s.includes(', all of this test')) continue; const all = parse(s), of = new Set(Object.keys(all).map(testOf)); for (const [id, c] of Object.entries(ran)) if (of.has(c.test!) && !all[id]) delete ran[id]; } // a cell its test has no scene for any more is not kept by an old line
  Object.assign(ran, now);
  const table: Table = { made: 'node docs/status/make.ts <logs of test/situations*.unit.ts>', cells: build(ran) }, bad = wrong(table), pages: [URL, string][] = [[CELLS, `${JSON.stringify(table, null, 1)}\n`], [new URL('docs/SITUATIONS.md', ROOT), situations(table)]];
  pages.push([new URL('docs/NOT-DONE.md', ROOT), page()]); bad.push(...faults(), ...unanswered(table.cells));
  for (const [u, s] of pages) if (check) { if (!existsSync(u) || readFileSync(u, 'utf8') !== s) bad.push(`${u.pathname.split('/docs/')[1]} is not what its sources say: node docs/status/make.ts`); } else writeFileSync(u, s);
  for (const p of [...Object.keys(PATHS), 'x']) console.log(p, JSON.stringify(count(table.cells, p))); for (const b of bad) console.log(`WRONG ${b}`); if (bad.length) process.exitCode = 1;
}
