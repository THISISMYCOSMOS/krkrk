// I282: on the Node start path one lock counts, the system's (start/filelocks.ts): the journals there make no lock files of their own, whose owner is a pid and a host name. So a process
// that is killed holds nothing any more, whatever its machine is called at the next start (a container that is made anew, a pod, a disk that moved), and one that lives keeps what it
// has, whatever a clock says. Real processes over one real folder; each child has the host name it is given (test/hostname.ts).   node test/node.host.unit.ts [name of a part]
import './hostname.ts';
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { fork, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { hostname, tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { StartSession } from '../start/node.ts';
import { SPEC, dirWorld, handed, openNode } from './node.fixture.ts';
import { said } from './backup-first.fixture.ts';
import type { Hooks } from './start.fixture.ts';

const HERE = fileURLToPath(import.meta.url), sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), ok = (m: string) => console.log(`ok I282 ${m}`), JOB = process.argv[2] ?? '';
interface Place { world: string; dir: string }
const open = (w: Place, hooks: Hooks = {}) => openNode({ ...w, hooks }, { backup: 'remind' });
const contract = async (s: StartSession, first?: unknown) => { const j = first ? await s.joinAsNew(SPEC, first) : await s.join(SPEC); assert.ok(j.ok, `${(j as any).advice?.code} ${(j as any).error}`); return j.contract as any; };
const NEW = { compiledContract: SPEC.compiledContract, privateStateId: 'owner', initialPrivateState: { votes: 0, secret: 's' } }, isLock = (f: string) => /\.(hold|lock|brk)$/.test(f);
const landed = (w: Place) => Object.keys(dirWorld(w.world).read().landed).length;
/** From now on this process is killed before its nth write under the journals (0: only counted), or before the first one of `kind`. */
function killAt(at: number): { n: number } {
  const c = { n: 0 }, of = new Map<number, string>();
  for (const f of ['openSync', 'writeSync', 'fsyncSync', 'renameSync', 'linkSync', 'rmSync', 'unlinkSync'] as const) {
    const r: any = fs[f]; (fs as any)[f] = (...a: any[]) => { const where = typeof a[0] === 'number' ? of.get(a[0]) ?? '' : String(a[0]); if ((f !== 'openSync' || /[wax+]/.test(String(a[1] ?? 'r'))) && /[\\/](journal|deploys|payments)[\\/]/.test(where) && ++c.n === at) process.kill(process.pid, 'SIGKILL'); const x = r(...a); if (f === 'openSync') of.set(x, where); return x; };
  }
  syncBuiltinESMExports(); return c;
}

if (JOB.startsWith('child:')) {
  const w: Place = JSON.parse(process.argv[3]), arg = process.argv[4], tell = (m: any) => new Promise<void>((r) => process.send!(m, () => r()));
  assert.equal(hostname(), process.env.HOST_NAME);
  if (JOB === 'child:cut') { const s = await open(w), c = await contract(s), k = killAt(Number(arg)); await c.callTx.vote('the one'); await s.close(); await tell(k.n); }
  else if (JOB === 'child:cutdeploy') { const s = await open(w), k = killAt(Number(arg)); await s.deploy(NEW as any); await s.close(); await tell(k.n); }
  else if (JOB === 'child:wallet') { const s = await open(w, { asked: () => process.kill(process.pid, 'SIGKILL') }); await (await contract(s)).callTx.vote('the one'); }
  else if (JOB === 'child:slow') { // the wallet is asked, and the person takes their time
    let go!: () => void; const s = await open(w, { asked: () => void tell('asked'), balance: new Promise<void>((r) => { go = r; }) }), c = await contract(s); process.once('message', () => go()); const r = await c.callTx.vote('slow'); await s.close(); await tell(said(r)); process.disconnect();
  } else if (JOB === 'child:beside') { // another container on the same folder whose clock is 31 minutes ahead
    const now = Date.now; Date.now = () => now() + 31 * 60_000; const s = await open(w), c = await contract(s), a = await c.callTx.vote('beside'), n = handed(w.world).length; await tell([said(a), n]); await new Promise((r) => process.once('message', r));
    let r = await c.callTx.vote('beside'); for (let i = 0; i < 40 && !r.ok; i++) { await sleep(50); r = await c.callTx.vote('beside'); } await s.close(); await tell(said(r)); process.disconnect();
  } else if (JOB === 'child:crowd') { const s = await open(w), c = await contract(s); for (let i = 0; i < 4; i++) for (let k = 0; ; k++) { const r = await c.callTx.vote(`${arg}-${i}`); if (r.ok || r.status === 'already-done') break; assert.ok(k < 200, said(r)); if (k % 3 === 2) await s.recover(); await sleep(20 + k * 5); } await s.close(); await tell('done'); process.disconnect(); }
  process.exit(0);
}

const ALL = fs.mkdtempSync(path.join(tmpdir(), 'cg-host-')); process.on('exit', () => fs.rmSync(ALL, { recursive: true, force: true })); let made = 0;
const place = (): Place => { const at = path.join(ALL, String(++made)); fs.mkdirSync(at); return { world: path.join(at, 'world'), dir: path.join(at, 'data') }; }, copyOf = (w: Place): Place => { const at = path.join(ALL, String(++made)); fs.cpSync(path.dirname(w.dir), at, { recursive: true }); return { world: path.join(at, 'world'), dir: path.join(at, 'data') }; };
const kids = new Set<ChildProcess>(); process.on('exit', () => { for (const k of kids) k.kill('SIGKILL'); });
const child = (job: string, host: string, w: Place, ...args: string[]) => {
  const k = fork(HERE, [`child:${job}`, JSON.stringify(w), ...args], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], env: { ...process.env, HOST_NAME: host } }), heard: any[] = []; let err = ''; k.stderr!.on('data', (b) => { err += b; }); k.on('message', (m) => { heard.push(m); }); kids.add(k);
  const end = new Promise<{ code: number | null; signal: string | null }>((r) => k.once('exit', (code, signal) => { kids.delete(k); r({ code, signal }); }));
  return { k, end, err: () => err, async says(i = 0) { const t = Date.now() + 60_000; while (heard.length <= i) { if (k.exitCode !== null || k.signalCode || Date.now() > t) assert.fail(`${job}: ended ${k.exitCode ?? k.signalCode} without a word: ${err.slice(-800)}`); await sleep(3); } return heard[i]; } };
};
const files = (w: Place) => (fs.readdirSync(w.dir, { recursive: true }) as string[]).filter((f) => isLock(f) && !/[\\/]locks[\\/]/.test(f)), only = (n: string) => !JOB || JOB === n;
const seed = async () => { const w = place(), s = await open(w); assert.ok((await (await contract(s, { votes: 0, secret: 'mine' })).callTx.vote('before')).ok); await s.close(); return w; };
/** The machine has another name now (this process has its own): the request again, until it is through. Not half an hour later: at once. */
const again = async (w: Place, what: string) => {
  const s = await open(w), c = await contract(s), t = performance.now(); let r = await c.callTx.vote('the one'); const first = said(r); for (let i = 0; !r.ok && r.status !== 'already-done'; i++) { assert.ok(performance.now() - t < 8_000, `${what}: not through after 8 s: ${said(r)}`); if (i % 3 === 2) await s.recover(); await sleep(50); r = await c.callTx.vote('the one'); }
  const st: any = await s.vault.forContract(SPEC.contractAddress).get('voter'); assert.equal(st.votes, landed(w), `${what}: the state counts ${st.votes}`); await s.close(); return first;
};

if (only('wallet')) { // B3 of the third review
  const w = await seed(); const e = await child('wallet', 'pod-a', w).end; assert.equal(e.signal, 'SIGKILL'); assert.equal(handed(w.world).length, 1); assert.equal(await again(w, 'the wallet was asked'), 'ok', 'at once'); assert.equal(handed(w.world).length, 2);
  ok('killed while the wallet was asked, and started again under another host name: the request goes at the first press');
}
if (only('cut')) { // before every write of the journal in one request: also inside of what put() and remove() lock for a moment
  const base = await seed(), all = await child('cut', 'pod-a', copyOf(base), '0').says(); assert.ok(all > 8, String(all)); const queue = Array.from({ length: all }, (_, i) => i + 1); let done = 0;
  await Promise.all([0, 1].map(async () => { for (let n; (n = queue.shift());) { const w = copyOf(base), k = child('cut', 'pod-a', w, String(n)), e = await k.end; assert.equal(e.signal, 'SIGKILL', k.err().slice(-500)); const before = handed(w.world).length; await again(w, `write ${n}`); const went = new Set(handed(w.world)).size; assert.ok(went === 2 || (before === 2 && went === 3 && ++done <= 4), `write ${n}: went ${went - 1} times`); fs.rmSync(path.dirname(w.dir), { recursive: true, force: true }); } }));
  ok(`killed before each of the ${all} writes of the journal in one request, and started again under another host name: through within seconds, and the state is what the chain has`);
}
if (only('deploy')) {
  const base = await seed(), all = await child('cutdeploy', 'pod-a', copyOf(base), '0').says(); const at = [...new Set([1, 2, 3, 4, 5, 6].map((i) => Math.max(1, Math.round((i * all) / 6))))];
  for (const n of at) { const w = copyOf(base), e = await child('cutdeploy', 'pod-a', w, String(n)).end; assert.equal(e.signal, 'SIGKILL'); const s = await open(w), t = performance.now(); let r: any = await s.deploy(NEW as any); while (!r.ok && r.status !== 'already-done') { assert.ok(performance.now() - t < 8_000, `write ${n}: ${r.advice.code}`); await s.recover(); await sleep(50); r = await s.deploy(NEW as any); } await s.close(); assert.ok(landed(w) <= 3); }
  ok(`a deployment killed before a write of its journal (${at.length} of ${all}): the same`);
}
if (only('beside')) {
  const w = await seed(), a = child('slow', 'pod-a', w); assert.equal(await a.says(), 'asked'); const b = child('beside', 'pod-b', w), [first, n] = await b.says(); assert.match(first, /previous-call-open/, 'its clock is 31 minutes ahead and it does not know that host: the other one has the lock all the same'); assert.equal(n, 1, 'nothing went');
  a.k.send('go'); assert.equal(await a.says(1), 'ok'); b.k.send('go'); assert.equal(await b.says(1), 'ok'); assert.equal(new Set(handed(w.world)).size, 3); assert.deepEqual(files(w), []); ok('two processes that call their machine by two names, one of them 31 minutes ahead: the one at work keeps the private state until it is done');
}
if (only('crowd')) {
  const w = await seed(), ks = ['a', 'b'].map((x) => child('crowd', `pod-${x}`, w, x)); let seen = 0; const look = setInterval(() => { seen += files(w).length; }, 5); for (const k of ks) { await k.says(); assert.equal((await k.end).code, 0, k.err()); } clearInterval(look);
  assert.equal(new Set(handed(w.world)).size, 9); const s = await open(w), st: any = await s.vault.forContract(SPEC.contractAddress).get('voter'); assert.equal(st.votes, 9); await s.close(); assert.equal(seen, 0, 'no lock file beside the journals, at any moment'); ok('two processes with 4 requests each: each once on the chain and in the state, and no lock file of a journal at any moment');
}
process.exit();
