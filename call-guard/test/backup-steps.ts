// Where the time goes when a person moves to a new device: the steps of T3's S5.offline.backup-import after the outage, in the order of
// lab/t3/devnet-cell.ts and with what lab/subjects/t3/cg-start.ts passes, real key derivations and default timing. The chain, the proof, the
// wallet and the node answer at once, so what is measured is call-guard's own part.
//   node test/backup-steps.ts [remind | first] [runs] [another call-guard folder, with node_modules]      GAP=2500: device A has ended before B starts, as on two real devices
import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { mkdtempSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os';
const way = process.argv[2] ?? 'remind', N = Number(process.argv[3] ?? 10), own = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), root = path.resolve(process.argv[4] ?? own); const at = (f: string) => import(pathToFileURL(path.join(root, f)).href);
let kdf = 0; const s = globalThis.crypto.subtle as any; for (const k of ['deriveBits', 'deriveKey']) { const real = s[k].bind(s); Object.defineProperty(s, k, { configurable: true, value: (a: any, ...r: unknown[]) => { if (a?.name === 'PBKDF2') kdf++; return real(a, ...r); } }); }
const { MemoryLevel } = await at('node_modules/memory-level/index.js'), fx = await at('test/start.fixture.ts'), { startCallGuard } = await at('start/index.ts'), src = await at('src/index.ts'), { isolatedLocks } = await at('vault/index.ts').then((m: any) => ({ isolatedLocks: m.memoryLocks }));
const spec = { contractAddress: fx.ADDR, privateStateId: fx.PSID, compiledContract: {} }, rows = new Map<string, number[]>(), ders = new Map<string, number[]>();
const add = (m: Map<string, number[]>, k: string, v: number) => m.set(k, [...(m.get(k) ?? []), v]); const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (let i = 0; i < N; i++) {
  const io = fx.memoryWorld(), dirs: string[] = [], shelf = new Map<string, { text: string; version: string }>(); let v = 0, submitted = 0;
  const store = { async get(id: string) { return shelf.get(id) ?? null; }, async put(id: string, text: string, o: any = {}) { if ((shelf.get(id)?.version) !== (o.ifVersion ?? undefined)) return { ok: false, conflict: true }; shelf.set(id, { text, version: `${++v}` }); return { ok: true, version: `${v}` }; } };
  const device = () => { const db = new MemoryLevel(), locks = isolatedLocks(), dir = mkdtempSync(path.join(tmpdir(), 'nb-t3-')); dirs.push(dir); const hooks = { bytes: true, beforeSubmit: () => { submitted = performance.now(); } };
    return () => startCallGuard({ providers: fx.fakeProviders(io, hooks), name: 't3-dapp', indexerUri: 'http://x/api/v4/graphql', lang: 'en', onBackup: () => {}, onChange: () => {}, ...(way === 'first' ? { onBackupNeeded: () => {}, backupStore: store } : root !== own ? {} : { backup: 'remind' }) },
      { journal: new src.FileJournalStore(path.join(dir, 'journal'), 'lab-journal-password-not-secret'), liveness: src.nodeLiveness(), locks, levelFactory: () => db, password: () => fx.PW, chain: fx.fakeChain(io), sdk: fx.fakeSdk(io, hooks), find: fx.fakeFind() }); };
  const step = async (k: string, f: () => Promise<any>) => { const n = kdf, t = performance.now(), r = await f(); add(rows, k, performance.now() - t); add(ders, k, kdf - n); return r; };
  const a = await device()(), j = await a.joinAsNew(spec, { votes: 0, secret: 's' }); let code = '';
  if (way === 'first') { const b = await a.setUpBackup(); code = b.code; const q = a.codeQuestion(); await a.confirmCode(code.split('-')[q.group - 1]); }
  await j.contract.callTx.vote('1'); const r2 = await j.contract.callTx.vote('2'); if (!r2.ok) throw new Error(JSON.stringify(r2.advice));
  await new Promise((r) => setTimeout(r, 3_000)); // the outage: nothing of A is running any more
  const t0 = performance.now(); let file: any = null;
  if (way !== 'first') { const b = await step('1 A makeBackup', () => a.makeBackup()); file = b.file; code = b.code; } a.stop(); const g0 = performance.now(); if (process.env.GAP) await new Promise((r) => setTimeout(r, Number(process.env.GAP))); const gap = performance.now() - g0; // GAP: two devices are two processes; here both share Level's one key cache
  const b = await step('2 B start', device()); await step('3 B restoreBackup', async () => { const r = await b.restoreBackup(file, code); if (!r.ok) throw new Error(r.advice.code + ' ' + r.advice.text); });
  const jb = await step('4 B join', () => b.join(spec)); await step('5 B recover', async () => { for (const r of await b.recover()) await r.acknowledge?.(); });
  let tries = 0, r: any; const c0 = performance.now(), k0 = kdf; do { tries++; r = await jb.contract.callTx.vote('3'); } while (!r.ok && tries < 3); if (!r.ok) throw new Error(r.advice.code);
  add(rows, '6 B press to hand-over', submitted - c0); add(ders, '6 B press to hand-over', kdf - k0); add(rows, '  presses needed', tries); add(rows, 'all, end of outage to hand-over', submitted - t0 - gap); b.stop(); for (const d of dirs) rmSync(d, { recursive: true, force: true });
}
console.log(`${path.basename(root)} ${way}, ${N} runs: median ms (max), derivations`); for (const [k, x] of rows) console.log(`  ${k.padEnd(34)} ${med(x).toFixed(0).padStart(5)} (${Math.max(...x).toFixed(0)})  ${ders.has(k) ? med(ders.get(k)!) : ''}`);
process.exit(0);
