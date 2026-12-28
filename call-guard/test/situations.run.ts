// Runs cells of the situation table (criterion 13) and prints one line for each: `ok [id] hits=<n> says=<codes>` or `RED [id] hits=<n> says=<codes> | <what is wrong>`.
// The table (docs/status/cells.json) says which cells are red already: this run fails when a cell is red that the table calls kept, when one that is red there is not
// any more (the table is then behind), when a cell says something else than the table three times in a row (once: a line ONCE), or when its situation never occurred. WRITE=1 prints and compares nothing.
import { existsSync, readFileSync } from 'node:fs';
export interface Cell { say(s: string): void; /** The same, for a cell that runs a scene many times: once each. */ also(s: string): void; world?: { hits: number; why: Record<string, number> }; hits: number; /** It is not kept, as docs/LIMITS.md says under this number (or heading). `what`: 'loss' or 'double' when private state is lost, or done twice, and nobody is told. */ limit(n: string, what?: 'loss' | 'double'): void }
export interface Job { row: string; col: string; run: (c: Cell) => Promise<void> }
/** MUTANT=1 (test/situations.mutants.ts): what is not as the table is said at once, a cell is run again once, and one that hangs is left sooner. */
const MUTANT = !!process.env.MUTANT, /** On a slow device the answers may come in another order: only what is wrong counts. */ SLOW = !!(process.env.STALL || process.env.SLOW), cellMs = (col: string) => (SLOW ? 1e9 : col === 's-fail' ? 900_000 : MUTANT ? 30_000 : 90_000); // (s-fail runs its scene once for every write: two minutes alone, over five on a busy machine)
const TABLE = new URL('../docs/status/cells.json', import.meta.url);

export async function cells(path: 'b' | 'n', jobs: Job[], lanes = Number(process.env.LANES ?? 1)): Promise<void> {
  const args = process.argv.slice(2).filter((x) => !x.startsWith('-')), is = (id: string, x: string) => (x.endsWith('$') ? id.endsWith(x.slice(0, -1)) : id.includes(x)), only = args.filter((x) => !x.startsWith('!')), not = args.filter((x) => x.startsWith('!')).map((x) => x.slice(1)); // ('!s-fail': all but those)
  const todo = jobs.map((j) => ({ ...j, id: `${path}.${j.row}.${j.col}` })).filter((j) => (!only.length || only.some((x) => is(j.id, x))) && !not.some((x) => is(j.id, x)));
  const table: Record<string, any> = existsSync(TABLE) ? JSON.parse(readFileSync(TABLE, 'utf8')).cells : {}, out: string[] = [], wrong: string[] = []; let red = 0, ok = 0;
  const go = async (j: (typeof todo)[number]) => {
    let limits = ''; const said: string[] = [], cell: Cell = { say: (s) => { said.push(s); }, also: (s) => { if (!said.includes(s)) said.push(s); }, hits: 0, limit: (n, what) => { limits = what ? `${n} ${what}` : n; } }; let error: any, timer: any;
    try { await Promise.race([j.run(cell), new Promise((_, no) => { timer = setTimeout(() => no(new Error(`it never ended (${cellMs(j.col) / 1000} s)`)), cellMs(j.col)); })]); } catch (e) { error = e; } finally { clearTimeout(timer); }
    const hits = cell.world?.hits ?? cell.hits; if (!error && !hits) error = new Error('the situation never occurred');
    const why = error ? String(error.message ?? error).split('\n')[0].slice(0, 300) : '', is = error ? 'red' : limits ? 'limit' : 'kept'; return { error, why, is, limits, hits, said };
  };
  const news = (id: string, said: string[]) => { const t = table[id], known = new Set([...t.says.split(' > '), ...t.also ?? []]); return said.filter((s) => !known.has(s)); };
  const one = async (j: (typeof todo)[number]) => {
    const r = await go(j), t = table[j.id]; console.log(`${{ red: 'RED', limit: `LIMIT ${r.limits}`, kept: 'ok' }[r.is]} [${j.id}] hits=${r.hits} says=${r.said.join(' > ')}${r.error ? ` | ${r.why}` : ''}`); if (r.error && process.env.TRACE) console.log(r.error.stack, r.error.cause?.stack ?? '');
    if (r.error) red++; else ok++; out.push(j.id); if (process.env.WRITE) return; const before = wrong.length;
    if (!t) wrong.push(`${j.id}: not in the table`); else if (r.error && t.status !== 'red') wrong.push(`${j.id}: red, and the table says ${t.status}: ${r.why}`); else if (!r.error && t.status === 'red') wrong.push(`${j.id}: not red any more; put it right in the table (node docs/status/make.ts)`);
    else if (!r.error && t.status !== r.is) wrong.push(`${j.id}: ${r.is}, and the table says ${t.status}`); else if (!r.error && !SLOW && news(j.id, r.said).length) { // which of two things comes first may differ from run to run: it is another answer only when it stays so
      const again = MUTANT ? [await go(j)] : [await go(j), await go(j)], what = `says "${news(j.id, r.said).join(' > ')}", which the table does not have ("${t.says}")`; if (again.some((x) => !x.error && !news(j.id, x.said).length)) console.log(`ONCE ${j.id}: ${what}`); else wrong.push(`${j.id}: ${what}`);
    }
    if (MUTANT && wrong.length > before) console.log(`DIFFERS ${j.id}`);
  };
  const queue = [...todo]; await Promise.all(Array.from({ length: lanes }, async () => { for (let j; (j = queue.shift());) await one(j); }));
  console.log(`situations ${path}: ${out.length} cells, ${ok} ok, ${red} red${args.length ? '' : ', all of this test'}`); for (const w of wrong) console.log(`NOT AS THE TABLE ${w}`); process.exit(wrong.length ? 1 : 0);
}
