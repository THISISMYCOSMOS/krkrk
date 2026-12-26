// A16 (MASTER-PLAN, FABLE-81654d1 3절 I36): the upgrade table. Journal entries LEFT BY THE 0.1.0 CODE, taken from git into
// a temporary folder and run as its own OS process (killed at the row's point, so its owner is really gone), are opened by
// this checkout (0.1.1-rc1) through its public entry points only (src/index.ts, src/browser.ts). src/ is not changed.
//
//   node test/upgrade.unit.ts        (UPGRADE_OLD_REF=<git ref> to pick the old code; UPGRADE_GIT_DIR=<dir> to read it from
//                                     another checkout, e.g. when this file runs from a mutated copy; LOG=<file> writes the table)
//
// The old code is the 0.1.0 release (README "0.1.0 = 8633d48", the krnightforce hash; in this repository the same tree is
// the commit "call-guard 0.1.0: pin version", whose src/ is byte-identical to 0.1.0-rc5). No hand-made journal JSON:
// every old entry is written by that code's own FileJournalStore / IndexedDbJournalStore and guard.
//
// The app around both versions is the same small fake: a private state {v?, total | totalMilli, txs[]} where a call adds 1
// (v1, old unit) or 1000 (v2, the new unit after the format change), a chain of files <row>/chain/<tx> ({status, at}) and a
// private-state store of files <row>/ps/<id>. "Migration" is the new app's v1 -> v2 rewrite ({v: 2, totalMilli: total*1000}).
// Expected outcomes per row come from INVARIANTS I29 / I36 / I37 and docs/REFERENCE.md "앱을 올릴 때" (cited in each row).
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { fork, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCallGuard as createCallGuard0, FileJournalStore, PendingCallError, wasNotSent, eraOf, type JournalStore, type SettleResult } from '../src/index.ts';
import { IndexedDbJournalStore } from '../src/browser.ts';
const createCallGuard: typeof createCallGuard0 = (p, o) => createCallGuard0(p, { holdUntold: false, ...(o.journal.hold ? {} : { oneProcess: true as const }), ...o }); // what this file tests is not I50 (told.unit.ts, invariants.prop.ts)

const HERE = fileURLToPath(import.meta.url);
const PW = 'upgrade-journal-password';
const CONTRACT = 'c-upgrade';
const NETWORK = 'g-upgrade';
const MARGIN_MS = 100; // the new guards' ttlMarginMs (the old process never settles anything here)
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const readJson = <T>(f: string): T | null => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch (e: any) { if (e?.code === 'ENOENT') return null; throw e; } };
const writeAtomic = (f: string, v: unknown) => { const t = `${f}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`; writeFileSync(t, JSON.stringify(v)); renameSync(t, f); };
const hex = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
type St = { v?: number; total?: number; totalMilli?: number; txs: string[] };
type Plan = { fmt: 'v1' | 'none'; land: 'now' | 'late' | 'never' | 'fail'; kill?: 'after-submit' | 'after-save' | 'in-build' | 'in-inspect'; scope?: string; ttlMs?: number; pauseInBuild?: boolean };
/** A call's effect on a state, in its own format (old v1 / none: +1; new v2: +1000). */
const bump = (cur: St, id: string): St => (cur.v === 2 ? { v: 2, totalMilli: cur.totalMilli! + 1000, txs: [...cur.txs, id] } : cur.v === 1 ? { v: 1, total: cur.total! + 1, txs: [...cur.txs, id] } : { total: cur.total! + 1, txs: [...cur.txs, id] });
const migrateV2 = (cur: St): St => ({ v: 2, totalMilli: cur.total! * 1000, txs: cur.txs });

/** The fakes both versions use, over files in one row folder (chain, private-state store). */
function fakes(dir: string, hooks: { onSet?: (id: string, v: St) => void; onSubmit?: (f: any) => void; onBuild?: () => void | Promise<void>; onInspect?: () => void; land?: Plan['land']; ttlMs?: number; era?: string } = {}) {
  const psDir = path.join(dir, 'ps'), chainDir = path.join(dir, 'chain');
  mkdirSync(psDir, { recursive: true }); mkdirSync(chainDir, { recursive: true });
  const n = { sets: 0, submits: 0 };
  const store = {
    get: async (id: string) => (id === '' ? null : readJson<St>(path.join(psDir, id))), // ('' (I56): the official store and the vault give null)
    set: async (id: string, v: St) => { n.sets++; writeAtomic(path.join(psDir, id), v); hooks.onSet?.(id, v); },
  };
  const providers: any = {
    privateStateProvider: { forContract: () => store },
    midnightProvider: { submitTx: async (f: any) => {
      n.submits++;
      const now = Date.now(); const land = f.land as Plan['land'];
      if (land !== 'never') writeAtomic(path.join(chainDir, f.id), { status: land === 'fail' ? 'FailEntirely' : 'SucceedEntirely', at: land === 'late' ? now + 400 : now });
      hooks.onSubmit?.(f);
      return f.id;
    } },
  };
  const sdk: any = {
    ...(hooks.era ? { era: hooks.era } : {}),
    createUnprovenCallTx: async (_p: any, o: any) => {
      await hooks.onBuild?.();
      const cur = (await store.get(o.privateStateId)) ?? { v: 1, total: 0, txs: [] };
      const id = hex();
      return { private: { nextPrivateState: bump(cur, id), unprovenTx: { id, ttl: Date.now() + (hooks.ttlMs ?? 120_000), land: hooks.land ?? 'now' } } };
    },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
    inspect: (f: any) => { hooks.onInspect?.(); return { txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }; },
  };
  const chain: any = {
    genesis: async () => NETWORK,
    observe: async (ids: string[]) => {
      const time = new Date(); let found: any = null;
      for (const id of ids) { const r = readJson<{ status: string; at: number }>(path.join(chainDir, id)); if (r && r.at <= time.getTime()) found = { txId: id, status: r.status, blockHeight: 7 }; }
      return { time, found, network: NETWORK };
    },
  };
  return { store, providers, sdk, chain, n, psDir };
}

// ==================== the OLD process (0.1.0 code from git) ====================
async function oldChild() {
  const [, , , oldRoot, dir, planJson] = process.argv;
  const plan = JSON.parse(planJson) as Plan & { psId: string };
  const old = await import(pathToFileURL(path.join(oldRoot, 'src', 'index.ts')).href);
  const die = () => { process.kill(process.pid, 'SIGKILL'); };
  const f = fakes(dir, {
    land: plan.land, ttlMs: plan.ttlMs,
    onSubmit: () => { if (plan.kill === 'after-submit') die(); },   // the node has the tx; the app dies before saving
    onSet: () => { if (plan.kill === 'after-save') die(); },        // saved; the app dies before removing the entry
    onBuild: async () => { // reserved, never sent
      if (plan.kill === 'in-build') die();
      if (plan.pauseInBuild) { process.send!({ building: true }); await new Promise<void>((r) => process.once('message', () => r())); } // the old app is still running
    },
    onInspect: () => { if (plan.kill === 'in-inspect') die(); },    // built, never sent
  });
  const journal = new old.FileJournalStore(path.join(dir, 'journal'), PW);
  const g = old.createCallGuard(f.providers, { journal, sdk: f.sdk, chain: f.chain, waitMs: 100, pollMs: 10, ...(plan.scope ? { scope: plan.scope } : {}) });
  let out: unknown;
  try { const r = await g.callTx({ contractAddress: CONTRACT, privateStateId: plan.psId, circuitId: 'inc' }); out = { stored: r.txId }; }
  catch (e: any) { out = { error: e?.constructor?.name, outcome: e?.outcome, msg: String(e?.message).slice(0, 160) }; }
  process.send!(out, () => process.exit(0));
}
if (process.argv[2] === 'old') { await oldChild(); }
else await main();

async function main() {
  // ---------- the 0.1.0 code, from git ----------
  const GIT_DIR = process.env.UPGRADE_GIT_DIR ?? path.dirname(HERE);
  const git = (...a: string[]) => execFileSync('git', a, { cwd: GIT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const has = (ref: string) => { try { git('cat-file', '-e', ref); return true; } catch { return false; } };
  let ref = process.env.UPGRADE_OLD_REF ?? '';
  if (!ref) ref = ['8633d48'].find(has) ?? (() => { try { return git('log', '--all', '--format=%h', '-1', '--grep=^call-guard 0.1.0: pin version'); } catch { return ''; } })();
  if (!ref || !has(ref)) {
    console.error('upgrade.unit: the 0.1.0 commit is not in this clone (shallow checkout?). Fetch the full history (actions/checkout with fetch-depth: 0) or set UPGRADE_OLD_REF.');
    process.exit(1);
  }
  const prefix = has(`${ref}:call-guard/src/index.ts`) ? 'call-guard/' : '';
  const version = JSON.parse(git('show', `${ref}:${prefix}package.json`)).version;
  assert.equal(version, '0.1.0', `UPGRADE_OLD_REF ${ref} is ${version}, not the 0.1.0 release`);
  const oldRoot = mkdtempSync(path.join(tmpdir(), 'cg-0.1.0-'));
  const files = git('ls-tree', '-r', '--full-tree', '--name-only', ref, `${prefix}src`).split('\n').filter(Boolean);
  for (const f of files) { const to = path.join(oldRoot, f.slice(prefix.length)); mkdirSync(path.dirname(to), { recursive: true }); writeFileSync(to, execFileSync('git', ['show', `${ref}:${f}`], { cwd: GIT_DIR })); }
  const tree = git('rev-parse', `${ref}:${prefix}src`);
  const head = process.env.UPGRADE_GIT_DIR ? 'a copy outside git' : (() => { try { return git('rev-parse', '--short', 'HEAD'); } catch { return '?'; } })();
  console.log(`# old code: 0.1.0 = ${git('rev-parse', '--short', ref)} (${files.length} files of src/, tree ${tree.slice(0, 12)}) into ${oldRoot}; new code: this checkout (${head}) src/ through src/index.ts and src/browser.ts`);

  const table: string[] = [];
  const row = (id: string, oldE: string, newV: string, expect: string, got: string, src: string) => { table.push(`| ${id} | ${oldE} | ${newV} | ${expect} | ${got} | ${src} |`); console.log(`ok ${id} ${oldE} x ${newV}: ${got}`); };
  const roots: string[] = [oldRoot];

  /** Run the 0.1.0 code in its own process on a fresh row folder; returns the folder and what it left. */
  async function leave(name: string, plan: Plan, initial: St | null) {
    const dir = mkdtempSync(path.join(tmpdir(), `upg-${name}-`)); roots.push(dir);
    const psId = `ps-${name}`;
    mkdirSync(path.join(dir, 'ps'), { recursive: true });
    if (initial) writeAtomic(path.join(dir, 'ps', psId), initial);
    const c = fork(HERE, ['old', oldRoot, dir, JSON.stringify({ ...plan, psId })], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    let said: any = null; c.on('message', (m) => { said = m; });
    const exit = await new Promise<{ code: number | null; signal: string | null }>((res) => c.on('exit', (code, signal) => res({ code, signal })));
    if (plan.kill) assert.equal(exit.signal, 'SIGKILL', `${name}: the old process should have died at ${plan.kill}`);
    const left = await new FileJournalStore(path.join(dir, 'journal'), PW).list();
    assert.equal(left.unreadable.length, 0, `${name}: the 0.1.0 entry must read with this checkout's FileJournalStore`);
    assert.equal(left.entries.length, 1, `${name}: the old process should leave exactly one entry (said ${JSON.stringify(said)})`);
    const e = left.entries[0];
    assert.equal('era' in e, false, '0.1.0 entries carry no era'); assert.equal(eraOf(e), 'v9');
    if (plan.scope) assert.equal(e.scope, plan.scope); else assert.equal('scope' in e, false);
    return { dir, psId, key: e.key, entry: e, pid: c.pid!, said, ps: () => readJson<St>(path.join(dir, 'ps', psId)) };
  }
  /** This checkout's guard on a row folder, with counters. */
  function fresh(dir: string, o: { scope?: string; era?: string; journalDir?: string; password?: string } = {}) {
    const f = fakes(dir, { era: o.era });
    const real = new FileJournalStore(o.journalDir ?? path.join(dir, 'journal'), o.password ?? PW);
    const j = { removes: 0, puts: 0, creates: 0 };
    const journal: JournalStore = {
      create: async (e) => { j.creates++; return real.create(e); }, put: async (e) => { j.puts++; return real.put(e); },
      get: (k) => real.get(k), list: () => real.list(), remove: async (k, id) => { j.removes++; return real.remove(k, id); },
      hold: (k) => real.hold(k),
    };
    const g = createCallGuard(f.providers, { journal, sdk: f.sdk, chain: f.chain, waitMs: 100, pollMs: 10, ttlMarginMs: MARGIN_MS, ...(o.scope ? { scope: o.scope } : {}) });
    const call = async (psId: string) => g.callTx({ contractAddress: CONTRACT, privateStateId: psId, circuitId: 'inc' });
    return { g, f, j, call, real };
  }
  /** docs/REFERENCE.md "앱을 올릴 때" start function of the new version (format v2): ① never hide an old journal (③), ② reconcile, ③ pending() empty, ④ migrate. */
  async function startApp(app: ReturnType<typeof fresh>, psId: string, o: { oldJournals?: { dir: string; password: string }[]; migrateFirst?: boolean; migrate?: (s: St) => St | null } = {}) {
    const migrate = o.migrate ?? ((s: St) => (s.v === 1 ? migrateV2(s) : null));
    let migrations = 0;
    const doMigrate = async () => { const cur = await app.f.store.get(psId); const next = cur ? migrate(cur) : null; if (next) { await app.f.store.set(psId, next); migrations++; } };
    for (const oj of o.oldJournals ?? []) {
      if (!existsSync(path.join(oj.dir, 'salt'))) continue;
      const l = await FileJournalStore.open(oj.dir, oj.password, { readOnly: true }).list().catch((e) => ({ entries: [], unreadable: [{ key: '?', error: String(e) }] }));
      if (l.entries.length || l.unreadable.length) return { stopped: `an older journal (${path.basename(oj.dir)}) still holds ${l.entries.length + l.unreadable.length} entr${l.entries.length + l.unreadable.length === 1 ? 'y' : 'ies'}: not migrating, settle it with that journal first`, results: [] as SettleResult[], migrations };
    }
    if (o.migrateFirst) await doMigrate(); // the wrong order (rows "이전 먼저")
    const results = await app.g.reconcile();
    const p = await app.g.pending();
    if (p.entries.length || p.unreadable.length) return { stopped: `pending() not empty (${results.map((r) => r.outcome).join(',')}): migration put off`, results, migrations };
    if (!o.migrateFirst) await doMigrate();
    return { stopped: null as string | null, results, migrations };
  }
  const val = (s: St | null) => (s === null ? 'none' : s.v === 2 ? `v2 ${s.totalMilli}` : s.v === 1 ? `v1 ${s.total}` : `${s.total} (no v)`);
  const seedV1: St = { v: 1, total: 3, txs: ['s1', 's2', 's3'] };
  const seedNone: St = { total: 3, txs: ['s1', 's2', 's3'] };
  const sawStored = (rs: SettleResult[], key: string) => rs.find((r) => r.key === key);

  // ======================= I36 / A16 core: 2 old entries x 3 new versions =======================
  // 미저장: the 0.1.0 app died right after the node took the tx (it landed, nothing saved; entry 'submitting').
  // 저장 후 미삭제: the 0.1.0 app saved the candidate and died before removing its entry (entry 'submitted').
  const UNSAVED: Plan = { fmt: 'v1', land: 'now', kill: 'after-submit' };
  const SAVED: Plan = { fmt: 'v1', land: 'now', kill: 'after-save' };
  for (const [kind, plan] of [['미저장', UNSAVED], ['저장 후 미삭제', SAVED]] as const) {
    const tag = kind === '미저장' ? 'U' : 'S';
    // 호환 (same state format)
    {
      const L = await leave(`${tag}-compat`, plan, seedV1);
      assert.equal(L.entry.phase, kind === '미저장' ? 'submitting' : 'submitted');
      assert.deepEqual(val(L.ps()), kind === '미저장' ? 'v1 3' : 'v1 4');
      const app = fresh(L.dir);
      const rs = await app.g.reconcile(); const r = sawStored(rs, L.key)!;
      assert.equal(r.outcome, 'stored'); assert.equal(r.journal, 'removed');
      const saves = app.f.n.sets; assert.equal(saves, kind === '미저장' ? 1 : 0);
      await app.call(L.psId); assert.equal(val(L.ps()), 'v1 5'); assert.equal((await app.g.pending()).entries.length, 0);
      row(`A16-${tag}1`, `${kind} (${L.entry.phase})`, '호환(형식 그대로)', `stored, 추가 저장 ${kind === '미저장' ? 1 : 0}회, 후속 호출 성공 (MASTER-PLAN A16)`, `stored/removed, 저장 ${saves}회, 후속 호출 stored, 값 ${val(L.ps())}`, 'docs/REFERENCE.md 앱을 올릴 때 1-3');
    }
    // 형식 바뀜 · 정리 먼저 (the README order)
    {
      const L = await leave(`${tag}-reconcile-first`, plan, seedV1);
      const app = fresh(L.dir);
      const s = await startApp(app, L.psId);
      assert.equal(s.stopped, null); assert.equal(sawStored(s.results, L.key)?.outcome, 'stored');
      assert.equal(app.f.n.sets - s.migrations, kind === '미저장' ? 1 : 0); assert.equal(s.migrations, 1);
      assert.equal(val(L.ps()), 'v2 4000', 'the old call is in the migrated value, in the new unit');
      await app.call(L.psId); assert.equal(val(L.ps()), 'v2 5000');
      row(`A16-${tag}2`, `${kind}`, '형식 바뀜 · 정리 먼저', `추가 저장 ${kind === '미저장' ? 1 : 0}회 뒤 이전 1회, 후속 호출 성공, 값이 새 단위 (A16, I36 ②)`, `stored, 저장 ${app.f.n.sets - s.migrations - 1}회+이전 ${s.migrations}회, 후속 stored, 값 ${val(L.ps())} (옛 호출 포함)`, 'I36 ②, README 1-4');
    }
    // 형식 바뀜 · 이전 먼저 (wrong order) with the format number (premise ①): conflict, nothing written / removed / submitted
    for (const action of ['store', 'drop'] as const) {
      const L = await leave(`${tag}-migrate-first-${action}`, plan, seedV1);
      const app = fresh(L.dir);
      const s = await startApp(app, L.psId, { migrateFirst: true });
      const r = sawStored(s.results, L.key)!;
      assert.equal(r.outcome, 'conflict'); assert.ok(s.stopped);
      assert.equal(app.f.n.sets, 1, 'only the migration wrote'); assert.equal(app.j.removes, 0); assert.equal(app.f.n.submits, 0);
      assert.equal((await app.g.pending()).entries[0]?.id, L.entry.id);
      // a follow-up call is not sent while the old call is a person's decision (B1 settles the slot first: conflict)
      const pe: any = await app.call(L.psId).catch((e) => e);
      assert.ok(pe instanceof PendingCallError && wasNotSent(pe), 'follow-up call refused, not sent'); assert.equal(app.f.n.submits, 0); assert.equal(app.f.n.sets, 1);
      const seen = { id: r.entry!.id, storedHash: r.storedHash! };
      // I32 (다): the chain shows the old call landed, so 'drop' (keep the migrated state) is refused without allowLanded:
      // over an unsaved entry the migrated state is the call's STARTING state and the landed call would be lost (the
      // earlier README advice gave v2 4000 here instead of 5000). Nothing written, removed or sent.
      let how = '';
      if (action === 'drop') {
        const [sets0, rm0] = [app.f.n.sets, app.j.removes];
        const re: any = await app.g.resolve(L.key, 'drop', seen).catch((e) => e);
        assert.ok(re instanceof Error && /chain shows this call landed \(SucceedEntirely\).*resolve\(key, 'store', seen\), then migrate again/.test(re.message), `drop refused: ${re}`);
        assert.deepEqual([app.f.n.sets - sets0, app.j.removes - rm0, app.f.n.submits], [0, 0, 0]); assert.equal((await app.g.pending()).entries[0]?.id, L.entry.id);
        how = "resolve('drop') 거부(allowLanded 없음, 쓰기·삭제 0) → ";
      }
      // the way out: over an unsaved entry resolve('store'): the old-format candidate is stored and the start function
      // migrates it again; over a saved-not-removed one the migrated state already holds the call, so 'drop' with the
      // person's allowLanded keeps it (resolve('store') + migrating again gives the same)
      const way = action === 'store' || kind === '미저장' ? 'store' : 'drop';
      const rec = way === 'store' ? await app.g.resolve(L.key, 'store', seen) : await app.g.resolve(L.key, 'drop', seen, { allowLanded: true });
      assert.equal(rec.journal, 'removed'); assert.equal(rec.droppedLanded, way === 'drop' ? true : undefined);
      const again = await startApp(app, L.psId);
      assert.equal(again.stopped, null);
      await app.call(L.psId);
      const fin = val(L.ps());
      assert.equal(fin, 'v2 5000', 'the landed old call is in the value, in the new unit');
      how += way === 'store' ? "resolve('store') → 옛 v1 후보 저장 → 시작 함수가 다시 이전" : "resolve('drop', seen, { allowLanded: true }) → 항목만 지움(이전한 값에 옛 호출이 이미 있음)";
      row(`A16-${tag}3${action === 'store' ? 'a' : 'b'}`, kind, `형식 바뀜 · 이전 먼저(형식 번호 있음) → resolve('${action}', seen)`,
        action === 'store' ? 'conflict, 쓰기·삭제·제출 0, resolve(…, seen)로 풀림 (A16, I36 ①)' : "conflict, 쓰기·삭제·제출 0; drop은 allowLanded 없이 거부(착지한 호출을 잃지 않음) (I32 다, I36 ①)",
        `conflict, 저장 0·삭제 0·제출 0 (이전 1회만), 후속 호출 PendingCallError(보내지 않음); ${how} → 값 ${fin}`,
        action === 'store' ? 'I36 ①, I2' : kind === '미저장' ? 'I32 다, I36 ① (예전 drop 안내는 여기서 v2 4000)' : 'I32 다, I36 ①');
    }
  }
  // I36 남은 틈 (docs/LIMITS.md 한계 18): no format number, wrong order, and the migration leaves the bytes the same (the new
  // version only reads `total` in another unit): the old-unit candidate is stored. Written down as the documented gap.
  {
    const L = await leave('gap-same-bytes', { ...UNSAVED, fmt: 'none' }, seedNone);
    const app = fresh(L.dir);
    const s = await startApp(app, L.psId, { migrateFirst: true, migrate: () => null });
    assert.equal(sawStored(s.results, L.key)?.outcome, 'stored'); assert.equal(val(L.ps()), '4 (no v)');
    row('A16-G1', '미저장 (형식 번호 없음)', '형식 바뀜(바이트 같음) · 이전 먼저', '옛 단위 후보가 저장됨 = 문서에 적은 틈 (I36 남은 틈, docs/LIMITS.md 한계 18)', `stored, 값 ${val(L.ps())}: 옛 단위 +1이 새 단위 값에 그대로 들어감 (틈 재현)`, 'I36 남은 틈');
  }
  {
    const L = await leave('no-v-bytes-change', { ...UNSAVED, fmt: 'none' }, seedNone);
    const app = fresh(L.dir);
    const s = await startApp(app, L.psId, { migrateFirst: true, migrate: (x) => (x.v === undefined && x.total! < 1000 ? { total: x.total! * 1000, txs: x.txs } : null) });
    assert.equal(sawStored(s.results, L.key)?.outcome, 'conflict'); assert.equal(app.f.n.sets, 1); assert.equal(app.j.removes, 0);
    row('A16-G2', '미저장 (형식 번호 없음)', '형식 바뀜(바이트 바뀜) · 이전 먼저', 'conflict (I2: 저장값이 prev·next 둘 다 아님)', 'conflict, 저장 0·삭제 0 (형식 번호가 없어도 바이트가 바뀌면 잡힘)', 'I2, I36');
  }
  // I36 ③: the new version renames the journal folder / changes its password / changes privateStateId
  {
    const L = await leave('renamed-journal', UNSAVED, seedV1);
    const newDir = path.join(L.dir, 'journal-v2');
    // naive start (no check of the old location): the old landed call is hidden and lost
    const naive = fresh(L.dir, { journalDir: newDir });
    const s1 = await startApp(naive, L.psId);
    assert.equal(s1.results.length, 0); assert.equal(s1.migrations, 1); assert.equal(val(L.ps()), 'v2 3000');
    assert.equal((await new FileJournalStore(path.join(L.dir, 'journal'), PW).list()).entries.length, 1, 'the old journal still holds the landed call');
    row('A16-R1a', '미저장', '일지 폴더 이름을 바꾼 판, 시작 함수가 옛 위치를 안 봄', '(③ 위반의 결과를 적음)', `reconcile() [] → 이전 → 값 ${val(L.ps())}: 착지한 옛 호출이 숨음(옛 일지에 1건 남음)`, 'I36 ③');
  }
  {
    const L = await leave('renamed-journal-checked', UNSAVED, seedV1);
    const app = fresh(L.dir, { journalDir: path.join(L.dir, 'journal-v2') });
    const s = await startApp(app, L.psId, { oldJournals: [{ dir: path.join(L.dir, 'journal'), password: PW }] });
    assert.ok(s.stopped?.includes('older journal')); assert.equal(app.f.n.sets, 0); assert.equal(s.migrations, 0); assert.equal(val(L.ps()), 'v1 3');
    row('A16-R1b', '미저장', '일지 폴더 이름을 바꾼 판 + 옛 위치를 보는 시작 함수', '시작 함수가 옛 일지를 찾아 멈춤 (A16)', `멈춤("${s.stopped!.slice(0, 60)}…"), 저장 0, 이전 0`, 'A16, I36 ③');
  }
  {
    const L = await leave('new-password', UNSAVED, seedV1);
    const app = fresh(L.dir, { password: 'another-journal-password' });
    const s = await startApp(app, L.psId);
    assert.equal(s.results[0]?.outcome, 'unreadable'); assert.ok(s.stopped); assert.equal(app.f.n.sets, 0); assert.equal(s.migrations, 0);
    const pe: any = await app.call(L.psId).catch((e) => e);
    assert.ok(wasNotSent(pe), 'a new call on that pair is blocked before anything is sent'); assert.equal(app.f.n.submits, 0);
    row('A16-R2', '미저장', '일지 비밀번호를 바꾼 판', 'unreadable로 드러남, 시작 함수가 멈춤 (I36 ③, I33)', `unreadable, 시작 함수 멈춤, 저장 0·이전 0, 같은 쌍의 새 호출 ${pe.constructor.name}(보내지 않음)`, 'I36 ③, I33');
  }
  {
    const L = await leave('new-ps-id', UNSAVED, seedV1);
    const app = fresh(L.dir);
    const newId = `${L.psId}-v2`;
    await app.f.store.set(newId, L.ps()!); // the new version copied the state under a new privateStateId
    const s = await startApp(app, newId);
    const r = sawStored(s.results, L.key)!;
    assert.equal(r.outcome, 'stored'); assert.equal(r.entry?.privateStateId, L.psId);
    assert.equal(val(L.ps()), 'v1 4'); assert.equal(val(readJson<St>(path.join(L.dir, 'ps', newId))), 'v2 3000');
    row('A16-R3', '미저장', 'privateStateId를 바꾼 판(상태를 새 id로 복사)', '(③ 위반의 결과를 적음)', `reconcile()은 옛 id에 저장(stored, 결과의 entry.privateStateId = 옛 id) → 새 id 값 ${val(readJson<St>(path.join(L.dir, 'ps', newId)))}: 옛 호출이 새 id에 없음`, 'I36 ③');
  }

  // ======================= the old and the new version running at the same time (docs/REFERENCE.md 계정 이전 절차 1 says don't) =======================
  // The 0.1.0 process is alive in the middle of a call (it holds the key's .hold and its entry is 'reserved'). The new
  // version's reconcile and callTx on that key see a live holder: busy / PendingCallError, nothing written, nothing sent
  // (I18 across the two versions: the .hold and the entry format are the same). When the old call ends, the new one goes on top.
  {
    const dir = mkdtempSync(path.join(tmpdir(), 'upg-both-running-')); roots.push(dir);
    const psId = 'ps-both'; mkdirSync(path.join(dir, 'ps'), { recursive: true }); writeAtomic(path.join(dir, 'ps', psId), seedV1);
    const c = fork(HERE, ['old', oldRoot, dir, JSON.stringify({ fmt: 'v1', land: 'now', pauseInBuild: true, psId })], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    const msgs: any[] = []; c.on('message', (m) => msgs.push(m));
    const exited = new Promise<void>((res) => c.on('exit', () => res()));
    const t0 = Date.now(); while (!msgs.some((m) => m.building)) { if (Date.now() - t0 > 20_000) throw new Error('old process never reached its build'); await sleep(5); }
    const app = fresh(dir);
    const rs = await app.g.reconcile();
    const pe: any = await app.call(psId).catch((e) => e);
    assert.deepEqual(rs.map((r) => r.outcome), ['busy']); assert.ok(pe instanceof PendingCallError && wasNotSent(pe));
    assert.equal(app.f.n.sets + app.f.n.submits + app.j.removes + app.j.creates, 0);
    c.send('go'); await exited;
    assert.equal(msgs.find((m) => !m.building)?.stored !== undefined, true, 'the old call ends stored');
    assert.equal(val(readJson<St>(path.join(dir, 'ps', psId))), 'v1 4');
    assert.deepEqual(await app.g.reconcile(), []); await app.call(psId); assert.equal(val(readJson<St>(path.join(dir, 'ps', psId))), 'v1 5');
    row('A16-L1', '진행 중 (0.1.0 프로세스가 살아서 빌드 중, .hold 쥠)', '같은 일지를 여는 새 판', '살아 있는 주인: busy·PendingCallError, 쓰기·제출 0 (I18, 두 판의 .hold·항목 형식이 같음)', `reconcile ${rs.map((r) => r.outcome).join(',')}, 새 호출 PendingCallError(보내지 않음), 쓰기·제출·삭제 0 → 옛 호출 stored(v1 4) → 새 호출 stored(v1 5)`, 'I18, docs/REFERENCE.md 계정 이전 절차 1');
  }

  // ======================= I29: entries without scope (0.1.0 default) and with scope (0.1.0 rc4+) =======================
  {
    const L = await leave('unscoped-to-scoped', UNSAVED, seedV1);
    const app = fresh(L.dir, { scope: 'acct-A' });
    const r = sawStored(await app.g.reconcile(), L.key)!;
    assert.equal(r.outcome, 'foreign'); assert.equal(app.f.n.sets, 0); assert.equal(app.j.removes, 0);
    const pe: any = await app.call(L.psId).catch((e) => e);
    assert.ok(pe instanceof PendingCallError && wasNotSent(pe)); assert.equal(app.f.n.submits, 0);
    await assert.rejects(app.g.resolve(L.key, 'store', { id: L.entry.id, storedHash: 'x' }));
    // the way out (I29): a guard without scope, on the same store, settles it; then the scoped guard goes on
    const legacy = fresh(L.dir);
    assert.equal(sawStored(await legacy.g.reconcile(), L.key)?.outcome, 'stored');
    await app.call(L.psId); assert.equal(val(L.ps()), 'v1 5');
    row('A16-I29a', '미저장 (scope 없음)', 'scope 있는 guard', 'foreign, 저장·삭제 0, 같은 쌍 새 호출 거부, resolve 거부; scope 없는 guard가 정리 (I29)', 'foreign, 저장 0·삭제 0, 새 호출 PendingCallError(보내지 않음), resolve 거부 → scope 없는 guard stored → scope 호출 stored', 'I29');
  }
  {
    const L = await leave('scoped-same', { ...UNSAVED, scope: 'acct-A' }, seedV1);
    const app = fresh(L.dir, { scope: 'acct-A' });
    assert.equal(sawStored(await app.g.reconcile(), L.key)?.outcome, 'stored'); assert.equal(val(L.ps()), 'v1 4');
    const L2 = await leave('scoped-other', { ...UNSAVED, scope: 'acct-A' }, seedV1);
    const ob = fresh(L2.dir, { scope: 'acct-B' }); const ou = fresh(L2.dir);
    assert.equal(sawStored(await ob.g.reconcile(), L2.key)?.outcome, 'foreign'); assert.equal(sawStored(await ou.g.reconcile(), L2.key)?.outcome, 'foreign');
    assert.equal(ob.f.n.sets + ou.f.n.sets + ob.j.removes + ou.j.removes, 0);
    row('A16-I29b', '미저장 (scope acct-A, 0.1.0 rc4 이후)', '같은 scope / 다른 scope / scope 없음', '같은 키로 stored / foreign / foreign (I27, I29)', 'stored (키가 두 판에서 같음) / foreign / foreign, 저장·삭제 0', 'I27, I29');
  }
  {
    const L = await leave('unscoped-to-unscoped', UNSAVED, seedV1);
    const app = fresh(L.dir);
    assert.equal(sawStored(await app.g.reconcile(), L.key)?.outcome, 'stored');
    row('A16-I29c', '미저장 (scope 없음)', 'scope 없는 guard', '예전처럼 정리 (I29 형식: 둘 다 ⊥)', 'stored', 'I29');
  }

  // ======================= I37: 0.1.0 entries carry no era (read as v9) =======================
  {
    const L = await leave('expired-v9', { fmt: 'v1', land: 'never', ttlMs: 300 }, seedV1);
    assert.equal(L.said?.outcome, 'pending');
    await sleep(Math.max(0, Date.parse(L.entry.ttl!) + MARGIN_MS + 60 - Date.now()));
    const v9 = fresh(L.dir);
    const r = sawStored(await v9.g.reconcile(), L.key)!;
    assert.equal(r.outcome, 'dropped'); assert.equal(r.reason, 'expired'); assert.equal(v9.f.n.sets, 0);
    row('A16-E1', '제출됨, 착지 안 함, TTL+여유 지남', 'v9 guard(기본)', 'dropped (era 없음 = v9, 같은 시대)', `dropped (${r.reason}), 저장 0`, 'I37 (eraOf)');
  }
  {
    const L = await leave('expired-v10', { fmt: 'v1', land: 'never', ttlMs: 300 }, seedV1);
    await sleep(Math.max(0, Date.parse(L.entry.ttl!) + MARGIN_MS + 60 - Date.now()));
    const v10 = fresh(L.dir, { era: 'v10' });
    const r = sawStored(await v10.g.reconcile(), L.key)!;
    assert.equal(r.outcome, 'undecidable'); assert.equal(r.reason, 'cross-era'); assert.equal(r.journal, 'kept'); assert.equal(v10.f.n.sets + v10.j.removes, 0);
    const plain: any = await v10.g.discard(L.key, { id: L.entry.id }).catch((e) => e);
    assert.ok(plain instanceof Error && /I37/.test(plain.message), 'plain discard names I37');
    const rec = await v10.g.discard(L.key, { id: L.entry.id, force: true, reason: 'upgrade test: v9 entry, chain shows no landing past TTL + margin' });
    assert.ok(rec); assert.equal((await v10.g.pending()).entries.length, 0);
    row('A16-E2', '제출됨, 착지 안 함, TTL+여유 지남', 'v10 guard', 'undecidable(cross-era), 남김, 쓰기 0; 일반 discard는 I37로 거부, force discard로 나감 (I37, I38)', 'undecidable/kept (cross-era), 저장·삭제 0, discard 거부(I37) → force discard 됨', 'I37, I38');
  }
  {
    const L = await leave('landed-v10', UNSAVED, seedV1);
    const v10 = fresh(L.dir, { era: 'v10' });
    assert.equal(sawStored(await v10.g.reconcile(), L.key)?.outcome, 'stored'); assert.equal(val(L.ps()), 'v1 4');
    row('A16-E3', '미저장 (착지함)', 'v10 guard', 'stored (착지는 시대와 상관없이 판정)', 'stored, 값 v1 4', 'I37');
  }
  for (const [kill, phase] of [['in-build', 'reserved'], ['in-inspect', 'built']] as const) {
    const L = await leave(`presubmit-${kill}`, { fmt: 'v1', land: 'now', kill }, seedV1);
    assert.equal(L.entry.phase, phase);
    const v10 = fresh(L.dir, { era: 'v10' });
    const r = sawStored(await v10.g.reconcile(), L.key)!;
    assert.equal(r.outcome, 'dropped'); assert.equal(v10.f.n.sets, 0);
    row(`A16-E4${phase === 'reserved' ? 'a' : 'b'}`, `제출 전 (${phase}, 주인 프로세스 죽음)`, 'v10 guard', 'dropped (제출 전 항목은 시대와 상관없이 지움)', `dropped (${r.reason ?? r.detail.slice(0, 40)}), 저장 0`, 'I37 지키는 곳, I20');
  }
  {
    const L = await leave('failentirely', { fmt: 'v1', land: 'fail', ttlMs: 300 }, seedV1);
    assert.equal(L.said?.outcome, 'pending', '0.1.0 (its default) keeps a FailEntirely until TTL + margin');
    await sleep(Math.max(0, Date.parse(L.entry.ttl!) + MARGIN_MS + 60 - Date.now()));
    const L2dir = mkdtempSync(path.join(tmpdir(), 'upg-failentirely-copy-')); roots.push(L2dir);
    for (const d of ['journal', 'ps', 'chain']) { mkdirSync(path.join(L2dir, d)); for (const f of readdirSync(path.join(L.dir, d))) writeFileSync(path.join(L2dir, d, f), readFileSync(path.join(L.dir, d, f))); }
    const v10 = fresh(L2dir, { era: 'v10' }); const r10 = sawStored(await v10.g.reconcile(), L.key)!;
    const v9 = fresh(L.dir); const r9 = sawStored(await v9.g.reconcile(), L.key)!;
    assert.equal(r9.outcome, 'dropped'); assert.equal(r9.reason, 'fail-entirely'); assert.equal(r10.outcome, 'undecidable'); assert.equal(r10.reason, 'cross-era');
    row('A16-E5', 'FailEntirely, TTL+여유 지남', 'v9 / v10 guard (같은 일지의 사본)', 'v9 dropped / v10 undecidable(cross-era) (I37)', `v9 dropped (${r9.reason}) / v10 undecidable (${r10.reason})`, 'I37');
  }

  // ======================= I14 / B1 (devnet 2026-12-21): the network re-created with the SAME genesis =======================
  // 0.1.0 entries carry no block 1 (origin). This checkout's reader gives it (identity() / observe().origin): an old entry is
  // judged by block 1's time against its TTL (I14 upgrade path), never by a hash it does not have.
  const withB1 = (app: ReturnType<typeof fresh>, b1: { hash: string; time: Date }, recreated: boolean) => {
    const c: any = app.f.chain;
    // a re-created chain does not have the old chain's txs: its lookups are empty
    const observe = async (ids: string[]) => ({ ...(recreated ? { time: new Date(Math.max(Date.now(), b1.time.getTime() + 1000)), found: null, network: NETWORK } : await c.observe(ids)), origin: b1 });
    const chain = { genesis: c.genesis, observe, identity: async () => ({ network: NETWORK, origin: b1 }) };
    const g = createCallGuard(app.f.providers, { journal: app.real, sdk: app.f.sdk, chain, waitMs: 100, pollMs: 10, ttlMarginMs: MARGIN_MS });
    return g;
  };
  {
    const L = await leave('b1-same-chain', UNSAVED, seedV1);
    const g = withB1(fresh(L.dir), { hash: 'b1-this-chain', time: new Date(Date.parse(L.entry.createdAt) - 3_600_000) }, false);
    const r = sawStored(await g.reconcile(), L.key)!;
    assert.equal(r.outcome, 'stored'); assert.equal(val(L.ps()), 'v1 4');
    row('A16-N1', '미저장 (origin 없음)', 'block 1을 주는 reader, 같은 체인 (block 1이 항목보다 앞)', 'stored (전과 같음)', `stored, 값 ${val(L.ps())}`, 'I14 올리는 길');
  }
  {
    const L = await leave('b1-recreated-after-ttl', UNSAVED, seedV1);
    const ttl = Date.parse(L.entry.ttl!);
    const g = withB1(fresh(L.dir), { hash: 'b1-new-chain', time: new Date(ttl + MARGIN_MS + 1_000) }, true);
    const r = sawStored(await g.reconcile(), L.key)!;
    assert.equal(r.outcome, 'foreign', r.detail); assert.match(r.detail, /written before this chain began/); assert.equal(r.journal, 'kept'); assert.equal(val(L.ps()), 'v1 3');
    const d = await g.discard(L.key, { id: L.entry.id, reason: 'devnet re-created' }); assert.equal(d?.action, 'discard');
    assert.equal((await new FileJournalStore(path.join(L.dir, 'journal'), PW).list()).entries.length, 0);
    row('A16-N2', '미저장 (옛 체인에 착지, origin 없음)', '같은 제네시스로 다시 만든 체인 (block 1이 TTL+여유 뒤)', 'foreign, 남김 (전: dropped로 후보 삭제); discard({ id })로 지움', `foreign (${r.journal}), 저장 0; discard → ${d?.action}`, 'I14 (B1)');
  }
  {
    const L = await leave('b1-recreated-within-ttl', { ...UNSAVED, ttlMs: 300 }, seedV1);
    const ttl = Date.parse(L.entry.ttl!);
    const g = withB1(fresh(L.dir), { hash: 'b1-new-chain', time: new Date(ttl - 1_000) }, true);
    await sleep(Math.max(0, ttl + MARGIN_MS + 1_100 - Date.now()));
    const r = sawStored(await g.reconcile(), L.key)!;
    assert.equal(r.outcome, 'dropped', r.detail); assert.equal(r.reason, 'expired');
    row('A16-N3', '미저장 (옛 체인에 착지, origin 없음)', '같은 제네시스로 TTL 안에 다시 만든 체인', 'dropped = 문서에 적은 남은 틈 (origin 없는 옛 항목은 block 1 시각으로만 가림)', `dropped (${r.reason}): 틈 재현`, 'I14 남은 틈');
  }

  // ======================= IndexedDB journal (browser entry): 0.1.0's store and guard in this process =======================
  {
    const oldIdx = await import(pathToFileURL(path.join(oldRoot, 'src', 'index.ts')).href);
    const oldBrowser = await import(pathToFileURL(path.join(oldRoot, 'src', 'browser.ts')).href);
    const dir = mkdtempSync(path.join(tmpdir(), 'upg-idb-')); roots.push(dir);
    const DB = 'cg-upgrade';
    // unsaved: the tx lands after callTx gave up (pending); saved-not-removed: the store write lands, then the store throws
    let failAfterWrite = false;
    const f = fakes(dir, { land: 'late', onSet: () => { if (failAfterWrite) throw new Error('disk gone after the write'); } });
    await f.store.set('ps-idb-u', seedV1); await f.store.set('ps-idb-s', seedV1); f.n.sets = 0;
    const og = oldIdx.createCallGuard(f.providers, { journal: new oldBrowser.IndexedDbJournalStore(DB, PW), sdk: f.sdk, chain: f.chain, waitMs: 100, pollMs: 10 });
    const u: any = await og.callTx({ contractAddress: CONTRACT, privateStateId: 'ps-idb-u', circuitId: 'inc' }).catch((e: any) => e);
    assert.equal(u?.outcome, 'pending');
    const fs2 = fakes(dir, { land: 'now', onSet: () => { if (failAfterWrite) throw new Error('disk gone after the write'); } });
    failAfterWrite = true;
    const og2 = oldIdx.createCallGuard(fs2.providers, { journal: new oldBrowser.IndexedDbJournalStore(DB, PW), sdk: fs2.sdk, chain: fs2.chain, waitMs: 100, pollMs: 10 });
    const s: any = await og2.callTx({ contractAddress: CONTRACT, privateStateId: 'ps-idb-s', circuitId: 'inc' }).catch((e: any) => e);
    assert.equal(s?.outcome, 'offline', '0.1.0: the write landed, then the store threw: offline, entry kept');
    failAfterWrite = false;
    await sleep(450);
    const nf = fakes(dir); const store = new IndexedDbJournalStore(DB, PW);
    const listed = await store.list(); assert.equal(listed.unreadable.length, 0, "0.1.0's IndexedDB records (box + #id) read with this checkout"); assert.equal(listed.entries.length, 2);
    const ng = createCallGuard(nf.providers, { journal: store, sdk: nf.sdk, chain: nf.chain, waitMs: 100, pollMs: 10, ttlMarginMs: MARGIN_MS });
    const rs = await ng.reconcile();
    assert.deepEqual(rs.map((r) => `${r.entry?.privateStateId}:${r.outcome}/${r.journal}`).sort(), ['ps-idb-s:stored/removed', 'ps-idb-u:stored/removed']);
    assert.equal(nf.n.sets, 1, 'one save (the unsaved one); the saved one was already there');
    assert.equal(val(readJson<St>(path.join(dir, 'ps', 'ps-idb-u'))), 'v1 4'); assert.equal(val(readJson<St>(path.join(dir, 'ps', 'ps-idb-s'))), 'v1 4');
    row('A16-IDB', '미저장 + 저장 후 미삭제 (IndexedDB, 0.1.0 browser 진입점의 저장소)', '이 판의 IndexedDbJournalStore + guard', '읽기 실패 0(#id 기록 그대로), stored 둘, 추가 저장 1·0회', `unreadable 0, ${rs.map((r) => r.outcome).join('+')}, 저장 ${nf.n.sets}회`, 'I33 나(IndexedDB #id), A16');
  }

  { // I56: the other way round: a call of this version without private state, still open, settled by a 0.1.0 tab: nothing is written
    const dir = mkdtempSync(path.join(tmpdir(), 'cg-up-plain-')); roots.push(dir); const f = fakes(dir); const j = new FileJournalStore(path.join(dir, 'journal'), PW);
    const e0 = { contractAddress: CONTRACT, circuitId: 'inc', args: [1n], txIds: ['ab01'], ttl: Date.now() + 600_000 };
    await createCallGuard(f.providers, { journal: j, sdk: f.sdk, chain: f.chain }).open(e0); const oldIdx10 = await import(pathToFileURL(path.join(oldRoot, 'src/index.ts')).href);
    const og = oldIdx10.createCallGuard(f.providers, { journal: new oldIdx10.FileJournalStore(path.join(dir, 'journal'), PW), sdk: f.sdk, chain: f.chain });
    const [a] = await og.reconcile(); assert.equal(a.outcome, 'pending'); writeAtomic(path.join(dir, 'chain', 'ab01'), { status: 'SucceedEntirely', at: Date.now() });
    const [b] = await og.reconcile(); assert.equal(b.outcome, 'stored'); assert.equal(f.n.sets, 0); assert.equal((await j.list()).entries.length, 0);
    console.log('ok I56 an open call without private state, settled by 0.1.0: pending, then stored, nothing written to the private-state store');
  }

  console.log('\n| 줄 | 0.1.0이 남긴 항목 | 새 판(0.1.1-rc1) | 기대(근거) | 결과 | 근거 |\n|---|---|---|---|---|---|');
  for (const t of table) console.log(t);
  if (process.env.LOG) {
    writeFileSync(process.env.LOG, [`# A16 upgrade table ${new Date().toISOString()}`, `# old code: 0.1.0 = ${git('rev-parse', '--short', ref)} (src tree ${tree.slice(0, 12)}), run as its own process and killed at the row's point; new code: ${head} through src/index.ts, src/browser.ts; node ${process.version}`, '',
      '| 줄 | 0.1.0이 남긴 항목 | 새 판(0.1.1-rc1) | 기대(근거) | 결과 | 근거 |', '|---|---|---|---|---|---|', ...table, '', `RESULT: ${table.length} rows, all as expected`].join('\n') + '\n');
  }
  for (const r of roots) rmSync(r, { recursive: true, force: true });
  console.log(`ok A16 upgrade table: ${table.length} rows (0.1.0 entries from git code opened by this checkout)`);
}
