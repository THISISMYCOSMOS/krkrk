// start/backup.ts against a model (I51-I53): random histories of three devices and one chain: join as new, calls that land at once,
// later or never, backups at any moment (also in the middle of a call), any file restored on any device in any order,
// reloads. The model is a tree of stored values, written here without reading a verdict: a restore must say and do exactly
//   nothing stored                         -> the file's value ('restored')
//   the file's value came before this one  -> 'backup-older',  the device's value came before the file's -> 'restored'
//   the same value                         -> 'backup-same',   neither                                     -> 'backup-parted'
//   the same file onto the same value again after 'backup-parted' -> the file's ('restored', I244)
//   a call of this device still open       -> 'previous-call-open' (unless it is the file's own call)
//   (older, and the file carries a call this device never heard of: the chain is asked (I272): it landed -> 'backup-parted'; still open -> not ok, for nobody knows yet; gone -> 'backup-older')
// and change nothing whenever it does not say 'restored'. Beside it: the notice, the device's one code, the signing key, the
// number of transactions sent; and at the end every file ever made opens on an empty device with the code shown with it.
//   node test/start.backup.prop.ts          FC_RUNS=1000 FC_SEED=1 node test/start.backup.prop.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import { MemoryLevel } from 'memory-level';
import { startCallGuard, type Joined, type StartSession } from '../start/index.ts';
import { MemoryJournalStore } from '../src/browser.ts';
import { isolatedLocks } from '../vault/locks.ts';
import { ADDR, PSID, PW, memoryWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type WorldIo } from './start.fixture.ts';
import { pageLiveness } from './deploy.fixture.ts';

const RUNS = Number(process.env.FC_RUNS ?? 120), SEED = process.env.FC_SEED ? Number(process.env.FC_SEED) : (Date.now() ^ (process.pid << 8)) >>> 0;
const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: {} };

type Node = { value: string; up: Node | null };                             // one stored value and where it was written on
type Open = { tx: string; next: string };
interface Dev { name: string; now: Node | null; key: string | null; open: Open | null; code: string | null; holds: { values: string[]; key: string | null } | null; had: Set<string>; first: Node | null; /** What it was told has parted. */ told?: { f: Made; now: Node | null } | null }
interface Made { by: string; file: File; code: string; now: Node; key: string | null; open: Open | null }
const isAbove = (a: Node, b: Node) => { for (let n: Node | null = b.up; n; n = n.up) if (n === a) return true; return false; };

type Op = { t: 'new' | 'make' | 'reload'; d: number } | { t: 'call'; d: number; when: 'now' | 'later' } | { t: 'restore'; d: number; f: number } | { t: 'block' } | { t: 'expire' };
const D = fc.integer({ min: 0, max: 2 });
const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 2, arbitrary: fc.record({ t: fc.constant('new' as const), d: D }) }, { weight: 5, arbitrary: fc.record({ t: fc.constant('make' as const), d: D }) }, { weight: 1, arbitrary: fc.record({ t: fc.constant('reload' as const), d: D }) },
  { weight: 7, arbitrary: fc.record({ t: fc.constant('call' as const), d: D, when: fc.constantFrom('now' as const, 'now' as const, 'later' as const) }) },
  { weight: 9, arbitrary: fc.record({ t: fc.constant('restore' as const), d: D, f: fc.nat(30) }) }, { weight: 2, arbitrary: fc.constant({ t: 'block' as const }) }, { weight: 1, arbitrary: fc.constant({ t: 'expire' as const }) });

const seen = new Map<string, number>(); const count = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);

/** `next`: the value the next call stores (the model picks it, so it knows it before the call lands). */
async function device(io: WorldIo, name: string, onBackup: (c: string | null) => void, next: { value: string } = { value: '' }) {
  const db = new MemoryLevel<string, string>(), journal = new MemoryJournalStore(), locks = isolatedLocks(); const hooks = { nextState: () => ({ value: next.value }) };
  const key = { tag: 'schnorr', value: Buffer.from(name.padEnd(32, '.')).toString('hex') };
  return async () => startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'prop', indexerUri: 'http://x', lang: 'en', onBackup: (a) => onBackup(a?.code ?? null) },
    { journal, liveness: pageLiveness(locks), locks, levelFactory: () => db, password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks), find: fakeFind({ n: 0 }, key), timing: { waitMs: 6, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 1 } });
}

async function run(ops: Op[]) {
  const io = memoryWorld(), notice: (string | null)[] = [null, null, null], opens = [], S: StartSession[] = []; const C: (Joined | null)[] = [null, null, null];
  const M: Dev[] = ['A', 'B', 'C'].map((name) => ({ name, now: null, key: null, open: null, code: null, holds: null, had: new Set(), first: null })), files: Made[] = []; let n = 0;
  const next = { value: '' };
  for (const i of [0, 1, 2]) { opens.push(await device(io, M[i].name, (c) => { notice[i] = c; }, next)); S.push(await opens[i]()); }
  const txs = () => { const w = io.read(); return [...Object.keys(w.landed), ...Object.keys(w.mempool)]; };
  /** What looking at the chain does to a device with an open call: the value is stored, or the call is given up. */
  const byTx = new Map<string, Node>(); // the same call settled on two devices (one of them from a file made mid-call) is one point, not two
  const settle = (m: Dev) => { if (!m.open) return; const w = io.read(), { tx, next } = m.open; if (w.landed[tx] !== undefined) { const known = byTx.get(tx), n = known && known.up === m.now ? known : { value: next, up: m.now }; byTx.set(tx, n); m.now = n; m.open = null; } else if (w.mempool[m.open.tx] === undefined) m.open = null; };
  const join = async (i: number) => { const j = await S[i].join(SPEC); if (j.ok) { C[i] = j.contract; M[i].key ??= M[i].name; } else { assert.equal(j.advice.code, 'state-missing'); C[i] = null; } assert.equal(j.ok, M[i].now !== null); };
  try {
    for (const [step, o] of ops.entries()) {
      const at = `step ${step} ${JSON.stringify(o)}`;
      if (o.t === 'block') { edit(io, (w) => { for (const id of Object.keys(w.mempool)) w.landed[id] = 9; w.mempool = {}; }); continue; }
      if (o.t === 'expire') { edit(io, (w) => { w.mempool = {}; w.chainTime += 3_600_000; }); continue; }
      const m = M[o.d]; let s = S[o.d];
      if (o.t === 'reload') { s.stop(); m.told = null; s = S[o.d] = await opens[o.d](); settle(m); if (m.now) await join(o.d); }
      await s.recover(); settle(m);
      if (o.t === 'new') {
        if (m.now) continue;
        const value = `new ${++n}`; const j = await s.joinAsNew(SPEC, { value }); assert.ok(j.ok, at); if (j.ok) C[o.d] = j.contract; m.now = m.first = { value, up: null }; m.key ??= m.name;
      } else if (o.t === 'call') {
        if (!C[o.d]) continue;
        edit(io, (w) => { w.landOnSubmit = o.when === 'now'; }); const before = txs(), press = `press ${++n}`; next.value = `value ${n}`;
        let r = await C[o.d]!.callTx.vote(press); if (!r.ok && r.status === 'already-done') { count('held once, then sent'); assert.equal(txs().length, before.length, at); r = await C[o.d]!.callTx.vote(press); }
        const mine = txs().filter((x) => !before.includes(x)); assert.equal(mine.length, m.open ? 0 : 1, `${at}: one transaction, or none while a call is open`); 
        if (m.open) { assert.ok(!r.ok && r.advice.code === 'previous-call-open', at); count('not sent: a call is open'); }
        else if (o.when === 'now') { assert.ok(r.ok, `${at} ${r.ok ? '' : r.advice.code}`); m.now = { value: next.value, up: m.now }; }
        else { assert.ok(!r.ok && r.advice.code === 'checking', at); m.open = { tx: mine[0], next: next.value }; m.had.add(mine[0]); }
      } else if (o.t === 'make') {
        const b = await s.makeBackup(); if (!m.now) { assert.ok(!b.ok && b.advice.code === 'state-missing', at); continue; }
        assert.ok(b.ok, `${at} ${b.advice.code}`); if (!b.ok) continue;
        if (m.code) assert.equal(b.code, m.code, `${at}: one code per device`); else assert.ok(files.every((f) => f.code !== b.code)); m.code = b.code;
        files.push({ by: m.name, file: b.file, code: b.code, now: m.now, key: m.key, open: m.open }); m.holds = { values: [m.now.value, ...(m.open ? [m.open.next] : [])], key: m.key }; count(m.open ? 'made mid-call' : 'made');
      } else if (o.t === 'restore') {
        if (!files.length) continue; const f = files[o.f % files.length];
        const r = await s.restoreBackup(f.file, f.code.toLowerCase());
        const own = !!m.open && f.open?.tx === m.open.tx;
        const w0 = io.read(), strange = !!f.open && f.by !== m.name && !m.had.has(f.open.tx) && m.now?.value !== f.open.next, fate = !strange ? '' : w0.landed[f.open!.tx] !== undefined ? 'landed' : w0.mempool[f.open!.tx] !== undefined ? 'open' : 'gone';
        const lies = m.open && !own ? 'previous-call-open' : !m.now ? 'restored'
          : m.now.value === f.now.value && !f.open ? 'backup-same' : m.now === f.now ? 'restored' : isAbove(f.now, m.now) ? 'backup-older' : isAbove(m.now, f.now) ? 'restored' : 'backup-parted';
        const wouldBe = lies === 'backup-older' && fate === 'landed' ? 'backup-parted' : lies; if (wouldBe !== lies) count("parted by the file's call, which landed");
        // I143: "first time here" pressed by mistake, and nothing happened after it: the file's comes in its place, with its signing key
        const mistaken = wouldBe === 'backup-parted' && m.now === m.first, insisted = wouldBe === 'backup-parted' && !mistaken && m.told?.f === f && m.told.now === m.now, want = mistaken || insisted ? 'restored' : wouldBe; if (mistaken) count('a mistaken first join gave way'); if (insisted) count('parted, and once more');
        m.told = want === 'backup-parted' ? { f, now: m.now } : null;
        assert.equal(r.advice.code, want, `${at}: ${JSON.stringify(r.report?.rows.map((x) => [x.verdict, x.outcome, x.detail]))} ${String(r.error)}`); // a call the file carries that this device never had in its journal, and whose result is not just what it holds: not "all is fine"
        const unsure = want === 'backup-older' && fate === 'open'; if (unsure) count("backup-older, but the file's open call is not decided yet");
        assert.equal(r.ok, ['restored', 'backup-same', 'backup-older'].includes(want) && !unsure, `${at} ${r.advice.text}`); count(want + (f.open && want === 'restored' ? ' with an open call' : ''));
        const freshKey = (m.key === null || mistaken || insisted) && f.key !== null;
        if (want === 'restored') { m.now = f.now; if (f.open) { m.open = f.open; m.had.add(f.open.tx); } }
        if (freshKey) m.key = f.key;                                          // (every device with a state has a key: only an empty one takes it)
        settle(m);
        if (r.ok) { const values = [f.now.value, ...(f.open ? [f.open.next] : [])]; if (!m.holds || (values.includes(m.now!.value) && f.key === m.key)) m.holds = { values, key: f.key }; if (m.code && m.code !== f.code && want === 'restored') { assert.match(r.advice.text, /keep using the recovery code this device showed before/, at); count('two codes, said so'); } m.code ??= f.code; }
        await join(o.d);
      }
      const st: any = await s.vault.forContract(ADDR).get(PSID); assert.equal(st?.value ?? null, m.now?.value ?? null, `${at}: the stored value`);
      assert.equal((await s.guard.pending()).entries.filter((e) => e.landed === undefined).length, m.open ? 1 : 0, `${at}: open calls`);
      const k: any = await s.vault.getSigningKey(ADDR); assert.equal(k ? Buffer.from(k.value, 'hex').toString().replace(/\.+$/, '') : null, m.key, `${at}: the signing key`);
      const say = !m.now ? null : !m.holds ? 'backup-missing' : m.holds.values.includes(m.now.value) && m.holds.key === m.key ? null : 'backup-stale';
      for (let i = 0; i < 200 && notice[o.d] !== say; i++) await new Promise((x) => setTimeout(x, 1)); assert.equal(notice[o.d], say, `${at}: the notice`);
    }
    for (const f of files) { // the devices are gone: each file with its code on an empty one
      const e = await (await device(io, 'Z', () => {}))(); const r = await e.restoreBackup(f.file, f.code); assert.ok(r.ok && r.advice.code === 'restored', `every file opens: ${r.advice.code}`);
      const w = io.read(), want = f.open && w.landed[f.open.tx] !== undefined ? f.open.next : f.now.value; assert.equal((await e.vault.forContract(ADDR).get(PSID) as any).value, want); e.stop(); count('opened at the end');
    }
  } finally { for (const s of S) s.stop(); }
}
console.log(`start backup model: ${RUNS} runs, seed ${SEED}`);
let steps = 0; const t0 = performance.now();
await fc.assert(fc.asyncProperty(fc.array(op, { minLength: 4, maxLength: 24, size: 'max' }), async (ops) => { steps += ops.length; await run([{ t: 'new', d: 0 }, ...ops]); }), { numRuns: RUNS, seed: SEED,
  // rare by chance: B took an earlier file, A made one mid-call, B went on, then that file onto B
  examples: [[[{ t: 'make', d: 0 }, { t: 'restore', d: 1, f: 0 }, { t: 'call', d: 0, when: 'later' }, { t: 'make', d: 0 }, { t: 'block' }, { t: 'call', d: 1, when: 'now' }, { t: 'restore', d: 1, f: 1 }, { t: 'restore', d: 1, f: 1 }] as Op[]], [[{ t: 'make', d: 0 }, { t: 'restore', d: 1, f: 0 }, { t: 'call', d: 1, when: 'now' }, { t: 'call', d: 0, when: 'later' }, { t: 'make', d: 0 }, { t: 'restore', d: 1, f: 1 }, { t: 'block' }, { t: 'restore', d: 1, f: 1 }] as Op[]], [[{ t: 'make', d: 0 }, { t: 'restore', d: 1, f: 0 }, { t: 'call', d: 0, when: 'now' }, { t: 'call', d: 1, when: 'now' }, { t: 'make', d: 1 }, { t: 'restore', d: 0, f: 1 }, { t: 'restore', d: 0, f: 1 }, { t: 'call', d: 0, when: 'now' }, { t: 'restore', d: 0, f: 1 }] as Op[]]] });
for (const k of ['parted, and once more', 'made', 'made mid-call', 'restored', 'restored with an open call', 'backup-same', 'backup-older', 'backup-parted', 'a mistaken first join gave way', "backup-older, but the file's open call is not decided yet", "parted by the file's call, which landed", 'previous-call-open', 'opened at the end']) assert.ok((seen.get(k) ?? 0) > 0, `the runs never reached: ${k} (${JSON.stringify([...seen])})`);
console.log(`ok I51-I53 model: ${RUNS} histories of 3 devices, ${steps} steps, seed ${SEED}: value, open calls, signing key, notice, code and the verdict as in the model after every step; ${JSON.stringify(Object.fromEntries([...seen].sort()))} (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
