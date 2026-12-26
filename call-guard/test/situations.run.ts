// Runs cells of the situation table (criterion 13) and prints one line for each: `ok [id] hits=<n> says=<codes>` or `RED [id] hits=<n> says=<codes> | <what is wrong>`.
// The table (docs/status/cells.json) says which cells are red already: this run fails when a cell is red that the table calls kept, when one that is red there is not
// any more (the table is then behind), when a cell says something else than the table, or when its situation never occurred. WRITE=1 prints and compares nothing.
import { existsSync, readFileSync } from 'node:fs';
export interface Cell { say(s: string): void; /** The same, for a cell that runs a scene many times: once each. */ also(s: string): void; world?: { hits: number; why: Record<string, number> }; hits: number; /** It is not kept, as docs/LIMITS.md says under this number (or heading). `what`: 'loss' or 'double' when private state is lost, or done twice, and nobody is told. */ limit(n: string, what?: 'loss' | 'double'): void }
export interface Job { row: string; col: string; run: (c: Cell) => Promise<void> }
const TABLE = new URL('../docs/status/cells.json', import.meta.url);

export async function cells(path: 'b' | 'n', jobs: Job[], lanes = Number(process.env.LANES ?? 3)): Promise<void> {
  const args = process.argv.slice(2).filter((x) => !x.startsWith('-')), todo = jobs.map((j) => ({ ...j, id: `${path}.${j.row}.${j.col}` })).filter((j) => !args.length || args.some((x) => (x.endsWith('$') ? j.id.endsWith(x.slice(0, -1)) : j.id.includes(x))));
  const table: Record<string, any> = existsSync(TABLE) ? JSON.parse(readFileSync(TABLE, 'utf8')).cells : {}, out: string[] = [], wrong: string[] = []; let red = 0, ok = 0;
  const one = async (j: (typeof todo)[number]) => {
    let limits = ''; const said: string[] = [], cell: Cell = { say: (s) => { said.push(s); }, also: (s) => { if (!said.includes(s)) said.push(s); }, hits: 0, limit: (n, what) => { limits = what ? `${n} ${what}` : n; } }; let error: any, timer: any;
    try { await Promise.race([j.run(cell), new Promise((_, no) => { timer = setTimeout(() => no(new Error('it never ended (90 s)')), 90_000); })]); } catch (e) { error = e; } finally { clearTimeout(timer); }
    const hits = cell.world?.hits ?? cell.hits, says = said.join(' > '), t = table[j.id]; if (!error && !hits) error = new Error('the situation never occurred');
    const why = error ? String(error.message ?? error).split('\n')[0].slice(0, 300) : ''; const is = error ? 'red' : limits ? 'limit' : 'kept'; console.log(`${{ red: 'RED', limit: `LIMIT ${limits}`, kept: 'ok' }[is]} [${j.id}] hits=${hits} says=${says}${error ? ` | ${why}` : ''}`); if (error && process.env.TRACE) console.log(error.stack, error.cause?.stack ?? '');
    if (error) red++; else ok++; out.push(j.id);
    if (process.env.WRITE) return;
    if (!t) wrong.push(`${j.id}: not in the table`); else if (error && t.status !== 'red') wrong.push(`${j.id}: red, and the table says ${t.status}: ${why}`); else if (!error && t.status === 'red') wrong.push(`${j.id}: not red any more; put it right in the table (node docs/status/make.ts)`); else if (!error && t.status !== is) wrong.push(`${j.id}: ${is}, and the table says ${t.status}`); else if (!error) { const known = new Set([...t.says.split(' > '), ...t.also ?? []]), other = said.filter((s) => !known.has(s)); if (other.length) wrong.push(`${j.id}: says "${other.join(' > ')}", which the table does not have ("${t.says}")`); }
  };
  const queue = [...todo]; await Promise.all(Array.from({ length: lanes }, async () => { for (let j; (j = queue.shift());) await one(j); }));
  console.log(`situations ${path}: ${out.length} cells, ${ok} ok, ${red} red`); for (const w of wrong) console.log(`NOT AS THE TABLE ${w}`); process.exit(wrong.length ? 1 : 0);
}
