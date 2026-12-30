// Criterion 13: does a cell of the situation table go red when the code that decides is broken? One place broken at a time, in a copy; the three tests of the table run there and compare
// with docs/status/cells.json. A cell counts as reddened when its line is no longer what the table says. Prints `REDDENS <mutant> <cell>` for each, then the kept cells that nothing reddened:
// npm run done reads those lines (docs/status/records/13.json, run "mutants").
//
//   node test/situations.mutants.ts --log test/logs/situations-mutants.txt          # adds to the log, so that one mutant at a time can be run
//   node test/situations.mutants.ts --only Q1,Q4 [--cells b.cancel] | --check-sites | --left <log>     # --left: only the cells no line of the log reddens
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const PKG = resolve(import.meta.dirname, '..'), args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1]; };
const ONLY = opt('--only')?.split(','), LOG = opt('--log'), TESTS = ['test/situations.unit.ts', 'test/situations.more.unit.ts', 'test/situations.node.unit.ts'];
const say = (s: string) => { console.log(s); if (LOG) appendFileSync(resolve(PKG, LOG), `${s}\n`); };
const D = 'src/core/decide.ts', G = 'src/guard.ts', V = 'vault/vault.ts', R = 'portable/relation.ts', S = 'start/index.ts', A = 'start/advice.ts';
/** `more`: further places in the same file, where several things stop the same harm and each is enough. */
const EARLIER = 'test/earlier.unit.ts';
const M: [id: string, what: string, file: string, from: string, to: string, more?: [from: string, to: string][], /** What says it is no cell: this test has to go red. */ unit?: string][] = [
  ['Q0', 'nothing is broken (no cell may differ)', D, 'const late = time.getTime() > deadline;', 'const late = time.getTime() > deadline;'],
  ['Q1', 'a landed request is not seen on the chain', D, 'const { time, found } = o.chain.answer;', 'const { time } = o.chain.answer, found = null as ChainAnswer[\'found\'];'],
  ['Q2', 'a request that is not on the chain yet is given up at once', D, 'const late = time.getTime() > deadline;', 'const late = true; void deadline;'],
  ['Q3', 'the same request pressed again is not held', G, 'const holdUntold = opts.holdUntold ?? true;', 'const holdUntold = opts.holdUntold ?? false;'],
  ['Q4', 'what is about to be handed over is not written down', G, '    await journal.put(next);\n', "    if (next.phase !== 'submitting') await journal.put(next);\n"],
  ['Q5', 'another network is not noticed', D, 'if (e.network && o.chain.network && e.network !== o.chain.network) {', 'if (Date.now() < 0) {'],
  ['Q6', 'another account is not noticed', D, 'e.scope !== scope && !(', 'Date.now() < 0 && e.scope !== scope && !('],
  ['Q7', 'nobody is told that the wallet or the prover does not answer', G, 'const wait = (ms = stallMs) => (stallMs > 0 ?', 'const wait = (ms = stallMs) => (stallMs < 0 ?'],
  ['Q8', 'stopping a request does not stop it', G, 'const stop = () => fail(first ? first.err : new CallCancelledError(entry));', 'const stop = () => { void fail; void first; };'],
  ['Q9', 'a write of the journal that failed is not noticed', G, '    await journal.put(next);\n', '    await journal.put(next).catch(() => {});\n'],
  ['Q10', 'a backup is always taken for the newer one', R, '  return position(d, b);\n}', "  return 'newer';\n}"],
  ['Q11', 'a landed request leaves no mark for the person who was not told', G, 'const mark = d.outcome === \'stored\' && !told && (after || holdUntold);', 'const mark = d.outcome === \'stored\' && !told && after && Date.now() < 0;'],
  ['Q12', 'a landed request is said not to have landed', A, "case 'stored': return { advice: d.plain ? saying(show('saved', c), 'landedPlain', c) : show('saved', c), sendAgain: false };", "case 'stored': return { advice: show('did-not-land', c), sendAgain: true };"],
  ['Q13', 'a device without private state joins with none and says nothing', V, 'if (state === null || state === undefined) throw new VaultStateMissingError(slot.key, !!meta?.tombstone, meta?.generation ?? null);\n      if (o?.check', 'if (Date.now() < 0) throw new VaultStateMissingError(slot.key, !!meta?.tombstone, meta?.generation ?? null);\n      if (o?.check'],
  ['Q14', 'a new key the contract took is not noticed', 'start/authority.ts', 'if (!now.keys.includes(await nameOf(x.next.signingKey))) continue;', 'if (now) continue;'],
  ['Q15', 'joining for the first time stores nothing', V, '=> (await createIn(contractAddress, privateStateId, initial, o?.shape)).state as PS,', '=> { void createIn; void contractAddress; void privateStateId; void o; return initial; },'],
  ['Q16', 'a password counts in the form it was typed in only', 'src/core/password.ts', "=> typed.normalize('NFC');", "=> typed.normalize('NFC') + (typed === typed.normalize('NFC') ? '' : 'x');"],
  ['Q17', 'a backup file holds no private state', 'portable/export.ts', '    contracts, ...(signingKeys ?', '    contracts: [], ...(signingKeys ?'],
  ['Q18', 'a state from before the vault is not taken over', V, "    if (!m && s !== null) {                                // 1.2.2", "    if (!m && s !== null && how === 'access') return { meta: null, state: null };\n    if (!m && s !== null) {                                // 1.2.2"],
  ['Q19', 'what was stored once is called missing', V, '    return { meta: m, state: s };\n  };', '    return m && !m.by && m.generation === 1 && s !== null ? { meta: null, state: null } : { meta: m, state: s };\n  };'],
  ['Q20', 'joining for the first time writes over what is there', V, 'if (state !== null && state !== undefined) throw new VaultStateExistsError(', 'if (Date.now() < 0) throw new VaultStateExistsError('],
  ['Q21', 'a request another tab is making is taken for a dead one', D, 'return o.ownerAlive\n', 'return o.ownerAlive && Date.now() < 0\n'],
  ['Q22', 'a request another tab is making is said not to have landed', A, "case 'busy': return { advice: auto('checking', c), sendAgain: false };", "case 'busy': return { advice: show('did-not-land', c), sendAgain: true };"],
  ['Q23', 'the recipe typed-account takes what was typed as it came (I613)', 'docs/START-DETAILS.md', "const text = typed.normalize('NFC');", 'const text = typed;'],
  ['UD1', 'a payment is another one when its name is typed in the other form (I660)', 'start/transfer.ts', 'spellings(paymentId).map(', '[paymentId].map('],
  ['UD2', 'the text of an argument counts in the form it was typed in (I660)', 'src/core/request.ts', "const NFC: Form = (s) => s.normalize('NFC'), NFD: Form = (s) => s.normalize('NFD')", 'const NFC: Form = (s) => s, NFD: Form = (s) => s'],
  ['UD3', 'a request that is over is called interrupted (I661)', A, 'A request made earlier reached the chain and is now saved', 'An interrupted request reached the chain and is now saved', [], EARLIER],
  ['UD4', 'the store is down, and a backup that is a file is called not ready (I662)', 'start/backup.ts', "((kept.place === 'hand' && !!kept.holds) || kept.place === 'window')", 'Date.now() < 0', [], EARLIER],
  ['UD5', 'a payment that came with a backup is waited for (I663)', 'start/transfer.ts', '? { carried: true } : {}', '? {} : {}', [], EARLIER],
  ['UD6', 'a time is promised while a request that nobody has yet is in the way too (I664)', S, "its.some((e) => e.phase === 'reserved' || e.phase === 'built')", "its.every((e) => e.phase === 'reserved' || e.phase === 'built')", [], EARLIER],
  ['UD7', 'strict: false waits longer than START says (I665)', 'start/backup.ts', 'LATER_MS = d.laterMs ?? 3_000', 'LATER_MS = d.laterMs ?? 4_000', [], EARLIER],
];
const table: Record<string, any> = JSON.parse(readFileSync(join(PKG, 'docs/status/cells.json'), 'utf8')).cells;
const left = (log: string) => { const red = new Set([...log.matchAll(/^REDDENS \S+ ([\w.-]+)$/gm)].map((m) => m[1])), held = Object.entries(table).filter(([id, c]) => c.status === 'kept' && !c.same && /^[bn]\./.test(id)).map(([id]) => id), no = held.filter((id) => !red.has(id)); console.log(`kept cells ${held.length}, reddened ${held.length - no.length}, by nothing ${no.length}${no.length ? `: ${no.join(' ')}` : ''}`); };
function copy(): string { const dir = mkdtempSync(join(tmpdir(), 'cg-sit-mutant-')); for (const f of ['src', 'start', 'portable', 'vault', 'support', 'flow', 'compact', 'docs', 'test', 'package.json', 'README.md']) cpSync(join(PKG, f), join(dir, f), { recursive: true, filter: (s) => !/\/(logs|gate3|browser|lace)$/.test(s) }); symlinkSync(join(PKG, 'node_modules'), join(dir, 'node_modules'), 'dir'); return dir; }
const run = (dir: string, f: string) => new Promise<{ out: string; code: number | null }>((done) => { const p = spawn(process.execPath, [f, ...(opt('--cells')?.split(',') ?? [])], { cwd: dir, env: { ...process.env, MUTANT: '1', LANES: '3' }, stdio: ['ignore', 'pipe', 'pipe'] }); let out = ''; p.stdout.on('data', (x) => { out += x; }); p.stderr.on('data', (x) => { out += x; }); const t = setTimeout(() => p.kill('SIGKILL'), 280_000); p.on('close', (code) => { clearTimeout(t); done({ out, code }); }); });

if (opt('--left')) left(readFileSync(resolve(PKG, opt('--left')!), 'utf8')); else {
  const chosen = M.filter(([id]) => !ONLY || ONLY.includes(id)); let bad = 0;
  for (const [id, what, file, from, to, more = [], unit] of chosen) {
    const text = readFileSync(join(PKG, file), 'utf8'), all: [string, string][] = [[from, to], ...more], n = all.map(([f]) => text.split(f).length - 1).find((x) => x !== 1) ?? 1; if (n !== 1) { bad++; console.log(`${id}: ERROR the place is found ${n} times in ${file}`); continue; } if (args.includes('--check-sites')) { console.log(`${id}: ok`); continue; }
    const dir = copy(); try {
      writeFileSync(join(dir, file), all.reduce((t, [f, r]) => t.replace(f, () => r), text)); if (unit) { const { out, code } = await run(dir, unit), no = /^AssertionError|AssertionError \[/m.test(out); say(`${id} ${what}: ${code && no ? `red, ${unit}` : `not red (exit ${code})`}`); if (!code || !no) { bad++; say(`SURVIVED ${id}`); } continue; }
      const [a, ...rest] = TESTS, got = (await Promise.all([run(dir, a), (async () => { const r = []; for (const f of rest) r.push(await run(dir, f)); return r; })()])).flat(), cells = [...new Set(got.flatMap((g) => [...g.out.matchAll(/^DIFFERS ([\w.-]+)$/gm)].map((m) => m[1])))].sort(), cut = got.filter((g) => !/^situations [bn]: /m.test(g.out)).length;
      if (id === 'Q0') for (const g of got) for (const l of g.out.split('\n')) if (l.startsWith('NOT AS')) console.log(l.slice(0, 260)); say(`${id} ${what}: ${cells.length} cells${cut ? ` (${cut} of 3 tests did not get to the end)` : ''}`); if (cut) for (const g of got) if (!/^situations [bn]: /m.test(g.out)) console.log(`   exit ${g.code}: ${g.out.split('\n').filter((l) => !/^(ok|RED|LIMIT|DIFFERS)/.test(l)).slice(-14).join('\n   ').slice(0, 1500)}`); for (const c of cells) say(`${id === 'Q0' ? 'BASE' : 'REDDENS'} ${id} ${c}`); if (id === 'Q0' ? cells.length || cut : !cells.length) { bad++; say(id === 'Q0' ? 'ERROR the copy without a mutant is not as the table: nothing below counts' : `SURVIVED ${id}`); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
  if (LOG && !args.includes('--check-sites')) left(readFileSync(resolve(PKG, LOG), 'utf8')); process.exitCode = bad ? 1 : 0;
}
