// A15 (MASTER-PLAN, FABLE-81654d1 3절 "I34. 추가 없음, 시험만"): a lock holder STOPPED FOR REAL (SIGSTOP) past holdStaleMs,
// another process takes the key over, then the first one is woken (SIGCONT). I34: the process that lost the lock writes
// and removes nothing more.
//
//   node test/twoproc/repro-resume.ts     (STORE=level|file  ROUNDS=<n>  HOLD_STALE_MS=<ms>  MEASURE=<n calls>
//                                          VARIANTS=a,b,...  LOG=<file>  SABOTAGE=held  KEEP=1, all optional)
//
// Two real OS processes A and B share ONE FileJournalStore folder (holdStaleMs short for the test), ONE private-state
// store and ONE fake chain (files). STORE=level (default) is the official midnight-js Level store 6.x on disk
// (classic-level; it opens and closes the database around every operation, so two processes can take turns on it);
// STORE=file is a plain JSON file per private state.
//
// Every round: A leaves or makes a landed call e1 and is about to settle it. A stops ITSELF with a real
// process.kill(pid, 'SIGSTOP') at the variant's point (the parent checks /proc/<pid>/stat says T). The parent waits until
// A's .hold is older than holdStaleMs. B then reconciles the same key (breaks A's hold, settles e1), stores a new call of
// its own, and starts a third call that it keeps open (paused while building: B holds the .hold and its entry e3 is in
// the journal). The parent snapshots the store, e3's entry file and the .hold file, sends SIGCONT to A, and watches the
// .hold file every millisecond until A has answered. Then B finishes its call.
//
// Variants (stop point in A):
//   supported (counted; I34 says nothing more is written or removed):
//     reconcile-before-held   reconcile(): after the decision ("save"), before the held() re-check in front of ps.set
//     calltx-before-held      callTx(): its own landed call, same point (waitLanding -> settle)
//     leftover-before-held    callTx() settling the previous call left in the slot (B1 takeSlot), same point
//     resolve-before-held     resolve(key, 'store', seen) on a conflict: after its re-decision, before the held() re-check
//   outside the supported range (NOT counted as pass; the result is written down as it is):
//     reconcile-in-set        after held() said "still mine", inside ps.set before the store writes (docs/LIMITS.md 한계 16)
//     reconcile-in-set-locked STORE=level only: inside ps.set while the Level store has the database open (LevelDB LOCK)
//     reconcile-in-remove     after the second held() re-check, inside journal.remove (after A's own, legitimate save)
//
// Supported-variant pass = all of: A's operation ends as I34 says (busy / CallNotStoredError busy / PendingCallError /
// resolve error "wrote nothing"); A's store writes after SIGCONT 0; A's journal create/put/remove after SIGCONT 0; A's chain
// submissions after SIGCONT 0; the stored value (hash, and bytes for STORE=file) unchanged; B's entry e3 file bytes
// unchanged; every content the .hold file showed while A ran again was B's (pid + run), and A never wrote it; after B
// finishes: B's call stored, journal empty, the stored history is exactly B's calls on top of what B settled.
//
// MEASURE: after the rounds A makes <n> plain callTx (no stop) and the wrappers time the window that I34 cannot close:
// held() re-check (the read of the .hold file) -> the store write has returned, and held() -> journal.remove returned.
// SABOTAGE=held: self-check of this test only. A's held() always says "still mine" (as a guard without the I34 re-checks
// would); the supported variants are then expected to FAIL.
import { fork, execSync, type ChildProcess } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, readdirSync, appendFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCallGuard, FileJournalStore, CallNotStoredError, PendingCallError, keyOf, stateHash, nodeLiveness, type JournalStore, type JournalEntry, type SettleResult } from '../../src/index.ts';

const HERE = fileURLToPath(import.meta.url);
const PASSWORD = 'resume-journal-password';
const PS_PASSWORD = 'Device-Local-Pass#2026!';
const CONTRACT = 'a15c'.repeat(16); // the Level store wants a 32-byte hex contract address
const NETWORK = 'g-resume';
const HOLD_STALE_MS = Number(process.env.HOLD_STALE_MS ?? 600);
const WAIT_MS = 150, POLL_MS = 10, TTL_MS = 120_000, LATE_MS = WAIT_MS + 150;
const STORE = (process.env.STORE ?? 'level') as 'level' | 'file';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const readJson = <T>(f: string): T | null => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch (e: any) { if (e?.code === 'ENOENT') return null; throw e; } };
const readRaw = (f: string): string | null => { try { return readFileSync(f, 'utf8'); } catch (e: any) { if (e?.code === 'ENOENT') return null; throw e; } };
const writeAtomic = (f: string, v: unknown) => { const t = `${f}.${process.pid}.${Math.random().toString(16).slice(2)}.tmp`; writeFileSync(t, JSON.stringify(v)); renameSync(t, f); };
const lines = (f: string) => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
type PState = { total: number; txs: string[] };
type ChainRec = { status: 'SucceedEntirely'; at: number; key: string; by: string; tx: string };

async function openStore(dir: string, onLockedOpen?: () => void): Promise<{ get: (id: string) => Promise<PState | null>; set: (id: string, v: PState) => Promise<void> }> {
  if (STORE === 'file') {
    const psDir = path.join(dir, 'ps'); mkdirSync(psDir, { recursive: true });
    return { get: async (id) => readJson<PState>(path.join(psDir, id)), set: async (id, v) => writeAtomic(path.join(psDir, id), v) };
  }
  const { levelPrivateStateProvider } = await import('@midnightntwrk/midnight-js-level-private-state-provider');
  const { Level } = await import('level');
  // levelFactory: the official default (new Level(name, { createIfMissing: true })), with a hook after open() so a
  // variant can stop while LevelDB's LOCK on the folder is held.
  const levelFactory = (name: string) => {
    const l: any = new Level(name, { createIfMissing: true });
    const open = l.open.bind(l);
    l.open = async (...a: unknown[]) => { const r = await open(...a); onLockedOpen?.(); return r; };
    return l;
  };
  const p = levelPrivateStateProvider<string, PState>({ midnightDbName: path.join(dir, 'level'), privateStateStoreName: 'ps', signingKeyStoreName: 'sk', accountId: 'acct-a15', privateStoragePasswordProvider: () => PS_PASSWORD, levelFactory } as any);
  const s: any = p.forContract(CONTRACT);
  return { get: async (id) => (await s.get(id)) ?? null, set: async (id, v) => { await s.set(id, v); } };
}

// ==================== child (A or B) ====================
async function child() {
  const dir = process.argv[3]; const role = process.argv[4] as 'A' | 'B';
  const chainDir = path.join(dir, 'chain');
  const event = (f: string, x: object) => appendFileSync(path.join(dir, f), JSON.stringify({ role, pid: process.pid, at: Date.now(), ...x }) + '\n');
  const ctl = { armOnGet: false, stopNextLost: false, stopInSet: false, stopInLockedOpen: false, lockedOpenArmed: false, stopInRemove: false, armAfterSubmit: false, behaviour: 'now' as 'now' | 'late', pause: null as null | { wait: Promise<void>; go: () => void } };
  const sabotage = process.env.SABOTAGE === 'held';
  function stopHere(where: string) {
    // the marker first (synchronous), then a real SIGSTOP to this process: nothing of it runs until SIGCONT
    writeAtomic(path.join(dir, `stopped-${role}`), { where, at: Date.now(), pid: process.pid });
    process.kill(process.pid, 'SIGSTOP');
    event('events.jsonl', { ev: 'resumed', where });
  }
  // the Level database was opened (LOCK taken): the first open inside a timed set is when another process can no longer
  // write the store until this write is done (the residual window of the Level store ends there)
  let openAt = 0; let inSet = false;
  const store0 = await openStore(dir, () => { if (inSet && !openAt) openAt = performance.now(); if (ctl.lockedOpenArmed) { ctl.lockedOpenArmed = false; stopHere('in-set-locked: inside ps.set, Level database open (LOCK held)'); } });
  // timing for MEASURE (performance.now, ms)
  let lastLost = { tb: 0, ta: 0 };
  const samples: { set?: [number, number, number]; rm?: [number, number, number]; lock?: number }[] = [];
  let measuring = false; let cur: { set?: [number, number, number]; rm?: [number, number, number]; lock?: number } = {};
  const store = {
    get: async (id: string) => {
      if (ctl.armOnGet) { ctl.armOnGet = false; ctl.stopNextLost = true; } // the settle's read of the stored state; held() is next
      return store0.get(id);
    },
    set: async (id: string, v: PState) => {
      // armed by the settle's read and no held() re-check came before this write (a guard without it): stop here, still
      // after the decision and before ps.set, so the stop point does not depend on where the guard calls held()
      if (ctl.stopNextLost) { ctl.stopNextLost = false; stopHere('before-held: after the decision, before ps.set (no held() re-check came first)'); }
      if (ctl.stopInSet) { ctl.stopInSet = false; stopHere('in-set: after held() said still mine, before the store writes'); }
      if (ctl.stopInLockedOpen) { ctl.stopInLockedOpen = false; ctl.lockedOpenArmed = true; }
      const tEnter = performance.now();
      event('writes.jsonl', { id, total: v.total, last: v.txs.at(-1) ?? null, step: 'enter' });
      inSet = true; openAt = 0;
      try { await store0.set(id, v); } finally { inSet = false; }
      const tDone = performance.now();
      event('writes.jsonl', { id, total: v.total, last: v.txs.at(-1) ?? null, step: 'done' });
      if (measuring) { cur.set = [lastLost.tb, tEnter, tDone]; if (openAt) cur.lock = openAt; }
    },
  };
  const real = new FileJournalStore(path.join(dir, 'journal'), PASSWORD, { holdStaleMs: HOLD_STALE_MS });
  const journal: JournalStore = {
    create: async (e) => { event('journal-ops.jsonl', { op: 'create', key: e.key, id: e.id, phase: e.phase }); return real.create(e); },
    put: async (e) => { event('journal-ops.jsonl', { op: 'put', key: e.key, id: e.id, phase: e.phase }); return real.put(e); },
    get: (k) => real.get(k),
    list: () => real.list(),
    remove: async (k, id) => {
      if (ctl.stopInRemove) { ctl.stopInRemove = false; stopHere('in-remove: after the second held() re-check, before journal.remove'); }
      event('journal-ops.jsonl', { op: 'remove', key: k, id });
      const tEnter = performance.now();
      await real.remove(k, id);
      if (measuring) { cur.rm = [lastLost.tb, tEnter, performance.now()]; samples.push(cur); cur = {}; }
    },
    hold: async (k) => {
      const rel = await real.hold!(k);
      if (!rel) return null;
      const w: any = async () => rel();
      w.lost = () => {
        if (ctl.stopNextLost) { ctl.stopNextLost = false; stopHere('before-held: after the decision, before the held() re-check'); }
        const tb = performance.now(); const v = rel.lost!(); lastLost = { tb, ta: performance.now() };
        return sabotage ? false : v;
      };
      return w;
    },
  };
  const rand = () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
  const providers: any = {
    privateStateProvider: { forContract: () => store },
    midnightProvider: { submitTx: async (f: any) => {
      const now = Date.now();
      writeAtomic(path.join(chainDir, f.id), { status: 'SucceedEntirely', at: f.behaviour === 'late' ? now + LATE_MS : now, key: f.psId, by: role, tx: f.id } satisfies ChainRec);
      event('submits.jsonl', { tx: f.id, psId: f.psId });
      if (ctl.armAfterSubmit) { ctl.armAfterSubmit = false; ctl.armOnGet = true; }
      return f.id;
    } },
  };
  const sdk = {
    createUnprovenCallTx: async (_p: any, o: any) => {
      const st = (await store.get(o.privateStateId)) ?? { total: 0, txs: [] };
      const id = rand();
      if (ctl.pause) { const p = ctl.pause; ctl.pause = null; process.send!({ event: 'building', id, base: st.total }); await p.wait; }
      return { private: { nextPrivateState: { total: st.total + 1, txs: [...st.txs, id] }, unprovenTx: { id, ttl: Date.now() + TTL_MS, behaviour: ctl.behaviour, psId: o.privateStateId } } };
    },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
    inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
  };
  const chain: any = {
    genesis: async () => NETWORK,
    observe: async (ids: string[]) => {
      const time = new Date(); let found: any = null;
      for (const id of ids) { const r = readJson<ChainRec>(path.join(chainDir, id)); if (r && r.at <= time.getTime()) found = { txId: id, status: r.status, blockHeight: r.at % 100000 }; }
      return { time, found, network: NETWORK };
    },
  };
  // holdUntold off: these rounds look at who may write (I34); a marker that waits to be told (I50) would only keep the journal from draining
  const g = createCallGuard(providers, { journal, sdk, chain, waitMs: WAIT_MS, pollMs: POLL_MS, holdUntold: false });
  const brief = (r: SettleResult) => ({ key: r.key, outcome: r.outcome, journal: r.journal, detail: r.detail.slice(0, 220), storedHash: r.storedHash, id: r.entry?.id });
  const errOf = (e: any) => e instanceof CallNotStoredError ? { kind: 'CallNotStoredError', outcome: e.outcome, journal: e.journal, storedHash: e.storedHash, id: e.entry?.id, detail: String(e.message).slice(0, 220) }
    : e instanceof PendingCallError ? { kind: 'PendingCallError', id: e.entry?.id, detail: String(e.message).slice(0, 220) }
    : { kind: e?.name ?? 'Error', detail: String(e?.message ?? e).slice(0, 220) };

  process.on('message', async (m: any) => {
    if (m.op === 'go') { const p = (globalThis as any).__pause as { go: () => void } | undefined; p?.go(); return; }
    let out: unknown;
    // one operation at a time per round: nothing armed by an earlier operation carries over
    Object.assign(ctl, { armOnGet: false, stopNextLost: false, stopInSet: false, stopInLockedOpen: false, lockedOpenArmed: false, stopInRemove: false, armAfterSubmit: false, pause: null });
    try {
      if (m.op === 'me') out = nodeLiveness().me();
      else if (m.op === 'call') {
        ctl.behaviour = m.behaviour ?? 'now';
        if (m.arm === 'after-submit') ctl.armAfterSubmit = true;
        if (m.arm === 'first-get') ctl.armOnGet = true;
        if (m.pause) { let go!: () => void; const wait = new Promise<void>((r) => { go = r; }); ctl.pause = { wait, go }; (globalThis as any).__pause = { go }; }
        try { const r = await g.callTx({ contractAddress: CONTRACT, privateStateId: m.psId, circuitId: 'inc', args: [] }); out = { kind: 'stored', txId: r.txId, journal: r.journal }; }
        catch (e) { out = errOf(e); }
      } else if (m.op === 'reconcile') {
        if (m.arm === 'before-held') ctl.armOnGet = true;
        if (m.arm === 'in-set') ctl.stopInSet = true;
        if (m.arm === 'in-set-locked') ctl.stopInLockedOpen = true;
        if (m.arm === 'in-remove') ctl.stopInRemove = true;
        try { out = { kind: 'results', results: (await g.reconcile()).map(brief) }; } catch (e) { out = errOf(e); }
      } else if (m.op === 'resolve') {
        if (m.arm === 'before-held') ctl.armOnGet = true;
        try { out = { kind: 'resolved', rec: await g.resolve(m.key, m.action, m.seen, m.opts) }; } catch (e) { out = errOf(e); }
      } else if (m.op === 'poke') { await store0.set(m.psId, m.value); out = { ok: true }; }
      else if (m.op === 'measure') {
        measuring = true; samples.length = 0; ctl.behaviour = 'now';
        let stored = 0;
        for (let i = 0; i < m.n; i++) { cur = {}; try { await g.callTx({ contractAddress: CONTRACT, privateStateId: m.psId, circuitId: 'inc', args: [] }); stored++; } catch { /* counted below */ } }
        measuring = false;
        out = { stored, samples };
      } else if (m.op === 'exit') { process.exit(0); }
      process.send!({ seq: m.seq, ok: true, out });
    } catch (e: any) { process.send!({ seq: m.seq, ok: false, error: String(e?.stack ?? e) }); }
  });
  process.send!({ ready: true });
}

// ==================== parent ====================
type Variant = 'reconcile-before-held' | 'calltx-before-held' | 'leftover-before-held' | 'resolve-before-held' | 'reconcile-in-set' | 'reconcile-in-set-locked' | 'reconcile-in-remove';
const SUPPORTED: Variant[] = ['reconcile-before-held', 'calltx-before-held', 'leftover-before-held', 'resolve-before-held'];
const OUTSIDE: Variant[] = ['reconcile-in-set', 'reconcile-in-set-locked', 'reconcile-in-remove'];

async function parent() {
  const rounds = Number(process.env.ROUNDS ?? 3);
  const measureN = Number(process.env.MEASURE ?? 200);
  const all = [...SUPPORTED, ...OUTSIDE].filter((v) => STORE === 'level' || v !== 'reconcile-in-set-locked');
  const variants = (process.env.VARIANTS === 'none' ? [] : process.env.VARIANTS ? process.env.VARIANTS.split(',') : all) as Variant[];
  const dir = mkdtempSync(path.join(tmpdir(), 'resume-'));
  for (const d of ['journal', 'chain']) mkdirSync(path.join(dir, d), { recursive: true });
  const logFile = process.env.LOG ?? path.join(mkdtempSync(path.join(tmpdir(), 'resume-log-')), 'repro-resume.txt');
  const out: string[] = [];
  const log = (s: string) => { console.log(s); out.push(s); };
  const sh = (c: string) => { try { return execSync(c, { cwd: path.dirname(HERE), encoding: 'utf8' }).trim(); } catch { return '?'; } };
  log(`# A15 repro-resume  ${new Date().toISOString()}`);
  log(`# commit ${sh('git rev-parse --short HEAD')}; src/ working tree: ${sh('git status --short -- ../../src').replace(/\n/g, ' ') || 'clean'}`);
  log(`# node ${process.version}, ${process.platform}; store ${STORE === 'level' ? 'official Level store (@midnightntwrk/midnight-js-level-private-state-provider, classic-level on disk)' : 'JSON file per private state'}; journal FileJournalStore`);
  log(`# holdStaleMs ${HOLD_STALE_MS} (both processes; refresh every ${Math.floor(HOLD_STALE_MS / 3)} ms), waitMs ${WAIT_MS}, rounds ${rounds}, variants ${variants.join(',')}; dir ${dir}`);
  if (process.env.SABOTAGE) log(`# SABOTAGE=${process.env.SABOTAGE}: A's held() always says "still mine"; the supported variants are expected to FAIL`);

  const kids: Record<'A' | 'B', ChildProcess> = {} as any;
  const waiting = new Map<number, (m: any) => void>();
  const events: any[] = [];
  let seq = 0;
  let resetting = false;
  const spawn = async (role: 'A' | 'B') => {
    const c = fork(HERE, ['child', dir, role], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    await new Promise<void>((res) => { c.once('message', () => res()); });
    c.on('message', (m: any) => { if (m.event) { events.push({ role, ...m }); return; } const r = waiting.get(m.seq); if (r) { waiting.delete(m.seq); r(m); } });
    c.on('exit', (code, sig) => { if ((code || sig) && !resetting) log(`child ${role} exited (${code ?? sig})`); });
    kids[role] = c;
  };
  for (const role of ['A', 'B'] as const) await spawn(role);
  const ask = (role: 'A' | 'B', m: any, timeoutMs = 60_000) => new Promise<any>((res, rej) => {
    const s = ++seq; const t = setTimeout(() => { waiting.delete(s); rej(new Error(`${role} ${m.op}: no answer in ${timeoutMs} ms`)); }, timeoutMs);
    waiting.set(s, (x) => { clearTimeout(t); if (x.ok) res(x.out); else rej(new Error(`${role} ${m.op}: ${x.error}`)); });
    kids[role].send({ ...m, seq: s });
  });
  const me = { A: await ask('A', { op: 'me' }), B: await ask('B', { op: 'me' }) };
  log(`# A pid ${me.A.pid}, B pid ${me.B.pid} (separate OS processes)`);
  // A round that went wrong leaves operations open in the children (a paused build, a stopped A): start both again so the
  // next round does not inherit them.
  const reset = async () => {
    resetting = true;
    for (const role of ['A', 'B'] as const) { try { kids[role].kill('SIGKILL'); } catch { /* gone */ } }
    await sleep(100); waiting.clear();
    for (const role of ['A', 'B'] as const) await spawn(role);
    me.A = await ask('A', { op: 'me' }); me.B = await ask('B', { op: 'me' });
    resetting = false;
    log(`  (children restarted after a round error: A pid ${me.A.pid}, B pid ${me.B.pid})`);
  };
  // T = stopped. /proc on Linux; ps elsewhere (macOS). Windows has no SIGSTOP: this test does not run there.
  const procState = (pid: number) => {
    try { return readFileSync(`/proc/${pid}/stat`, 'utf8').split(') ')[1]?.[0] ?? '?'; }
    catch { try { return execSync(`ps -o stat= -p ${pid}`, { encoding: 'utf8' }).trim()[0] ?? '?'; } catch { return '?'; } }
  };
  const parentStore = await openStore(dir);
  const readStore = async (psId: string): Promise<{ v: PState | null; hash: string; raw?: string | null } | { locked: string }> => {
    try { const v = await parentStore.get(psId); return { v, hash: v ? stateHash(v) : 'none', ...(STORE === 'file' ? { raw: readRaw(path.join(dir, 'ps', psId)) } : {}) }; }
    catch (e: any) { return { locked: String(e?.message ?? e).slice(0, 140) }; }
  };
  const verifier = new FileJournalStore(path.join(dir, 'journal'), PASSWORD);
  const waitFor = async (f: () => boolean, ms: number, what: string) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) throw new Error(`timeout waiting for ${what}`); await sleep(2); } };
  const showVal = (r: Awaited<ReturnType<typeof readStore>>) => ('locked' in r ? `locked (${r.locked.slice(0, 60)}…)` : r.v ? `total ${r.v.total} [${r.v.txs.map((t) => t.slice(0, 6)).join(',')}]` : 'none');

  const summary: Record<string, { pass: number; fail: number; notes: string[] }> = {};
  let anyFail = false;

  for (const v of variants) {
    log(`\n## ${v}${SUPPORTED.includes(v) ? ' (supported: counted)' : ' (outside the supported range: written down, not counted)'}`);
    summary[v] = { pass: 0, fail: 0, notes: [] };
    for (let round = 1; round <= rounds; round++) {
      const psId = `ps-${v}-${round}`; const key = keyOf(CONTRACT, psId);
      const bad: string[] = []; const notes: string[] = []; let roundError = false;
      const stopFile = path.join(dir, 'stopped-A'); rmSync(stopFile, { force: true });
      const holdFile = path.join(dir, 'journal', `${key}.hold`), entryFile = path.join(dir, 'journal', `${key}.entry`);
      try {
        // 1. setup in A
        let seen: { id: string; storedHash: string } | undefined;
        if (v !== 'calltx-before-held') {
          const r = await ask('A', { op: 'call', psId, behaviour: 'late' });
          if (r.kind !== 'CallNotStoredError' || r.outcome !== 'pending') bad.push(`setup: A's late call should stay pending, got ${JSON.stringify(r).slice(0, 160)}`);
          if (v === 'resolve-before-held') await ask('A', { op: 'poke', psId, value: { total: 50, txs: ['ext'] } }); // changed elsewhere: the landing becomes a conflict
          await sleep(LATE_MS + 60);
          if (v === 'resolve-before-held') {
            const rr = await ask('A', { op: 'reconcile' });
            const c = rr.results?.find((x: any) => x.key === key && x.outcome === 'conflict');
            if (!c) bad.push(`setup: A's reconcile should show a conflict, got ${JSON.stringify(rr).slice(0, 160)}`); else seen = { id: c.id, storedHash: c.storedHash };
          }
        }
        // 2. A's operation that stops itself
        const arm = v.endsWith('before-held') ? 'before-held' : v.replace('reconcile-', '');
        const aOp = v === 'calltx-before-held' ? ask('A', { op: 'call', psId, behaviour: 'now', arm: 'after-submit' })
          : v === 'leftover-before-held' ? ask('A', { op: 'call', psId, behaviour: 'now', arm: 'first-get' })
          : v === 'resolve-before-held' ? ask('A', { op: 'resolve', key, action: 'store', seen, arm: 'before-held' })
          : ask('A', { op: 'reconcile', arm });
        let aAnswered = false; let aOut: any; aOp.then((x) => { aAnswered = true; aOut = x; }, (e) => { aAnswered = true; aOut = { kind: 'parent-error', detail: String(e.message) }; });
        await waitFor(() => existsSync(stopFile) || aAnswered, 10_000, 'A to stop');
        if (aAnswered) throw new Error(`A never stopped (answered ${JSON.stringify(aOut).slice(0, 160)})`);
        const stop = JSON.parse(readFileSync(stopFile, 'utf8'));
        await waitFor(() => procState(me.A.pid) === 'T', 2_000, 'A to show state T');
        const aToken = readRaw(holdFile);
        const aRec = aToken ? JSON.parse(aToken) : null;
        if (!aRec || aRec.pid !== me.A.pid) bad.push(`A should hold the .hold while stopped, file: ${aToken?.slice(0, 80)}`);
        // 3. past holdStaleMs (measured from A's last refresh)
        const stale = (aRec?.at ?? stop.at) + HOLD_STALE_MS + 120;
        await sleep(Math.max(0, stale - Date.now()));
        // 4. B takes the key over
        let bRec: any = null;
        let bFirst: any;
        for (let i = 0; i < 20; i++) { bRec = await ask('B', { op: 'reconcile' }); bFirst = bRec.results?.find((x: any) => x.key === key); if (bFirst?.outcome !== 'busy') break; await sleep(100); }
        const others = (bRec.results ?? []).filter((x: any) => x.key !== key);
        if (others.length) bad.push(`B's reconcile saw entries of other rounds: ${others.map((x: any) => x.outcome).join(',')}`);
        notes.push(`A stopped ${stop.where} (state ${procState(me.A.pid)}); B reconcile: ${bFirst ? `${bFirst.outcome}` : JSON.stringify(bRec).slice(0, 80)}`);
        let bOpen: Promise<any> | null = null; let bBase = -1;
        if (v === 'reconcile-in-set-locked') {
          if (bFirst?.outcome !== 'offline') notes.push(`(expected B offline while A holds the LevelDB LOCK, got ${bFirst?.outcome}: ${bFirst?.detail?.slice(0, 80)})`);
          else notes.push(`B blocked by the store: ${bFirst.detail.slice(0, 110)}`);
        } else {
          if (v === 'resolve-before-held') {
            if (bFirst?.outcome !== 'conflict') bad.push(`B should see the conflict, got ${bFirst?.outcome}`);
            else { const rr = await ask('B', { op: 'resolve', key, action: 'drop', seen: { id: bFirst.id, storedHash: bFirst.storedHash }, opts: { allowLanded: true } }); if (rr.kind !== 'resolved') bad.push(`B resolve drop: ${JSON.stringify(rr).slice(0, 120)}`); }
          } else if (bFirst?.outcome !== 'stored') bad.push(`B should store A's landed call e1, got ${bFirst?.outcome}: ${bFirst?.detail?.slice(0, 100)}`);
          const b2 = await ask('B', { op: 'call', psId, behaviour: 'now' });
          if (b2.kind !== 'stored') bad.push(`B's new call should be stored, got ${JSON.stringify(b2).slice(0, 120)}`);
          const evAt = events.length;
          bOpen = ask('B', { op: 'call', psId, behaviour: 'now', pause: true });
          await waitFor(() => events.slice(evAt).some((e) => e.event === 'building'), 10_000, 'B to be building its third call');
          bBase = events.slice(evAt).find((e) => e.event === 'building').base;
        }
        // 5. snapshot, SIGCONT, watch the .hold
        const before = await readStore(psId);
        const entryBefore = readRaw(entryFile); const holdBefore = readRaw(holdFile);
        const entryInfoBefore = await verifier.get(key);
        const mark = { writes: lines(path.join(dir, 'writes.jsonl')).length, ops: lines(path.join(dir, 'journal-ops.jsonl')).length, submits: lines(path.join(dir, 'submits.jsonl')).length };
        const seenHold = new Set<string | null>([holdBefore]);
        let watching = true;
        const watcher = (async () => { while (watching) { seenHold.add(readRaw(holdFile)); await sleep(1); } })();
        const tCont = Date.now();
        process.kill(me.A.pid, 'SIGCONT');
        await waitFor(() => aAnswered, 20_000, 'A to answer after SIGCONT');
        const aMs = Date.now() - tCont;
        watching = false; await watcher;
        const after = await readStore(psId);
        const entryAfter = readRaw(entryFile); const holdAfter = readRaw(holdFile); seenHold.add(holdAfter);
        const aWrites = lines(path.join(dir, 'writes.jsonl')).slice(mark.writes).filter((x) => x.role === 'A' && x.step === 'done');
        const aOps = lines(path.join(dir, 'journal-ops.jsonl')).slice(mark.ops).filter((x) => x.role === 'A');
        const aSubmits = lines(path.join(dir, 'submits.jsonl')).slice(mark.submits).filter((x) => x.role === 'A');
        const holdOwners = [...seenHold].map((h) => (h === null ? 'none' : (() => { try { const r = JSON.parse(h); return r.pid === me.B.pid && r.run === me.B.run ? 'B' : r.pid === me.A.pid ? 'A' : `other(${r.pid})`; } catch { return 'garbage'; } })()));
        const aResult = aOut.kind === 'results' ? aOut.results.map((x: any) => `${x.outcome}/${x.journal}`).join(',') : aOut.kind === 'CallNotStoredError' ? `CallNotStoredError ${aOut.outcome}/${aOut.journal}` : aOut.kind;
        notes.push(`SIGCONT -> A answered in ${aMs} ms: ${aResult}${aOut.detail ? ` — ${String(aOut.detail ?? aOut.results?.[0]?.detail).slice(0, 110)}` : aOut.results?.[0] ? ` — ${aOut.results[0].detail.slice(0, 110)}` : ''}`);
        notes.push(`after A resumed: A store writes ${aWrites.length}${aWrites.length ? ` (${aWrites.map((w) => `total ${w.total}`).join(',')})` : ''}, A journal ops ${aOps.length}${aOps.length ? ` (${aOps.map((o) => `${o.op}${o.id === entryInfoBefore?.id ? ' of B\'s e3' : ''}`).join(',')})` : ''}, A submits ${aSubmits.length}; store ${showVal(before)} -> ${showVal(after)}; entry file ${entryBefore === entryAfter ? 'unchanged' : 'CHANGED'}${entryInfoBefore ? ` (${entryInfoBefore.phase}, ${entryInfoBefore.owner.pid === me.B.pid ? "B's e3" : entryInfoBefore.owner.pid === me.A.pid ? "A's e1" : 'other'})` : ' (no entry)'}; .hold seen as ${[...new Set(holdOwners)].join('/')} (${seenHold.size} distinct content${seenHold.size > 1 ? 's: B refreshed it' : ''}, bytes ${holdBefore === holdAfter ? 'identical' : 'changed'})`);
        if (!SUPPORTED.includes(v) && !('locked' in before) && !('locked' in after) && before.hash !== after.hash) notes.push(`RESIDUAL WINDOW: A's old candidate replaced B's newer value (B's landed call is no longer in the store; A reported ${aResult}); nothing tells B until its next call on this key`);
        // 6. verdict for the supported variants
        if (SUPPORTED.includes(v)) {
          const expect = v === 'reconcile-before-held' ? aOut.kind === 'results' && aOut.results.length === 1 && aOut.results[0].outcome === 'busy' && /I34/.test(aOut.results[0].detail)
            : v === 'calltx-before-held' ? aOut.kind === 'CallNotStoredError' && aOut.outcome === 'busy' && /I34/.test(aOut.detail)
            : v === 'leftover-before-held' ? aOut.kind === 'PendingCallError'
            : aOut.kind !== 'resolved' && /wrote nothing \(I34\)/.test(aOut.detail ?? '');
          if (!expect) bad.push(`A's operation should end as I34 says, got ${JSON.stringify(aOut).slice(0, 200)}`);
          if (aWrites.length) bad.push(`A wrote the store ${aWrites.length} time(s) after SIGCONT`);
          if (aOps.length) bad.push(`A changed the journal after SIGCONT: ${aOps.map((o) => o.op).join(',')}`);
          if (aSubmits.length) bad.push(`A submitted ${aSubmits.length} tx after SIGCONT`);
          if ('locked' in before || 'locked' in after || before.hash !== after.hash || (STORE === 'file' && before.raw !== after.raw)) bad.push(`stored value changed: ${showVal(before)} -> ${showVal(after)}`);
          if (entryBefore === null || entryBefore !== entryAfter || entryInfoBefore?.owner.pid !== me.B.pid) bad.push(`B's entry e3 ${entryBefore === null ? 'missing before SIGCONT' : entryBefore !== entryAfter ? 'changed' : 'is not B\'s'}`);
          if (holdOwners.some((o) => o !== 'B')) bad.push(`.hold showed ${holdOwners.join(',')} (only B's expected)`);
        }
        // 7. B finishes; final state
        if (bOpen) { kids.B.send({ op: 'go' }); const b3 = await bOpen; notes.push(`B's third call (built on total ${bBase}): ${b3.kind === 'stored' ? 'stored' : `${b3.kind} ${b3.outcome ?? ''}`}`);
          if (b3.kind === 'CallNotStoredError' && b3.outcome === 'conflict') {
            const rr = await ask('B', { op: 'resolve', key, action: 'store', seen: { id: b3.id, storedHash: b3.storedHash } });
            notes.push(`  -> the overwrite surfaced as B's conflict (I2), B resolve('store'): ${rr.kind}`);
          } else if (SUPPORTED.includes(v) && b3.kind !== 'stored') bad.push(`B's third call should be stored, got ${JSON.stringify(b3).slice(0, 120)}`);
        } else {
          const r2 = await ask('B', { op: 'reconcile' }); notes.push(`B reconcile after A: ${r2.results?.map((x: any) => `${x.outcome}/${x.journal}`).join(',') || '[]'}`);
          const b2 = await ask('B', { op: 'call', psId, behaviour: 'now' }); notes.push(`B's new call: ${b2.kind}`);
        }
        for (let i = 0; i < 3 && (await verifier.list()).entries.some((e) => e.key === key); i++) await ask('A', { op: 'reconcile' });
        const left = (await verifier.list()).entries.filter((e) => e.key === key);
        const fin = await readStore(psId);
        const recs = readdirSync(path.join(dir, 'chain')).filter((f) => !f.endsWith('.tmp')).map((f) => readJson<ChainRec>(path.join(dir, 'chain', f))!).filter((r) => r.key === psId).sort((a, b) => a.at - b.at);
        const finTxs = 'locked' in fin ? [] : fin.v?.txs ?? [];
        const landedB = recs.filter((r) => r.by === 'B').map((r) => r.tx);
        const tail = finTxs.slice(finTxs.length - landedB.length);
        notes.push(`final: store ${showVal(fin)}, journal entries left ${left.length}, landed A ${recs.filter((r) => r.by === 'A').length} B ${landedB.length}; B's landed txs ${landedB.every((t, i) => tail[i] === t) ? 'are the stored tail, in order' : 'NOT the stored tail'}`);
        if (SUPPORTED.includes(v)) {
          if (left.length) bad.push(`journal not empty at the end: ${left.map((e) => e.phase).join(',')}`);
          if (!landedB.every((t, i) => tail[i] === t)) bad.push('final stored history does not end with B\'s calls in order');
          if (v !== 'resolve-before-held' && finTxs[0] !== recs.find((r) => r.by === 'A')?.tx) bad.push('A\'s landed e1 is not at the base of the stored history');
        }
      } catch (e: any) { bad.push(`round error: ${String(e?.message ?? e).slice(0, 300)}`); try { process.kill(me.A.pid, 'SIGCONT'); } catch { /* gone */ } roundError = true; }
      for (const n of notes) log(`  r${round}: ${n}`);
      if (SUPPORTED.includes(v)) {
        if (bad.length) { anyFail = true; summary[v].fail++; log(`  r${round}: FAIL`); for (const b of bad) log(`    ${b}`); }
        else { summary[v].pass++; log(`  r${round}: PASS`); }
      } else { summary[v].notes.push(notes.find((n) => n.startsWith('after A resumed'))!); if (bad.length) { anyFail ||= roundError; for (const b of bad) log(`    (setup) ${b}`); } }
      if (roundError) await reset();
    }
  }

  // MEASURE: the window I34 cannot close, in A without any stop
  let meas = '';
  if (measureN > 0) {
    const r = await ask('A', { op: 'measure', n: measureN, psId: 'ps-measure' }, 300_000);
    const s = (r.samples as any[]).filter((x) => x.set && x.rm);
    const stat = (xs: number[]) => { const a = [...xs].sort((p, q) => p - q); const q = (f: number) => a[Math.min(a.length - 1, Math.floor(f * a.length))]; return `p50 ${q(0.5).toFixed(3)} / p99 ${q(0.99).toFixed(3)} / max ${a[a.length - 1].toFixed(3)} ms`; };
    log(`\n## MEASURE: ${r.stored}/${measureN} plain callTx stored in A (no stop), ${s.length} timed`);
    log(`held() before ps.set -> store set entered (guard side):        ${stat(s.map((x) => x.set[1] - x.set[0]))}`);
    log(`store set entered -> returned (${STORE} store):                 ${stat(s.map((x) => x.set[2] - x.set[1]))}`);
    log(`held() before ps.set -> store set returned (whole set window):  ${stat(s.map((x) => x.set[2] - x.set[0]))}`);
    log(`held() before remove -> journal.remove returned (remove window): ${stat(s.map((x) => x.rm[2] - x.rm[0]))}`);
    const locked = s.filter((x) => x.lock);
    if (locked.length) log(`held() before ps.set -> Level database open, LOCK held:          ${stat(locked.map((x) => x.lock - x.set[0]))}  (from here to the end of the write another process cannot open the store: see reconcile-in-set-locked)`);
    meas = `set window ${stat(s.map((x) => x.set[2] - x.set[0]))}${locked.length ? `, of it before the Level LOCK ${stat(locked.map((x) => x.lock - x.set[0]))}` : ''}; remove window ${stat(s.map((x) => x.rm[2] - x.rm[0]))}`;
    log('documented (docs/LIMITS.md 한계 16, INVARIANTS I34 지원 범위): "그 확인과 쓰기 사이의 밀리초 창" — a stop longer than holdStaleMs (default 30 min) that starts inside this window is outside the supported range');
  }

  log(`\n## summary (store ${STORE}, holdStaleMs ${HOLD_STALE_MS})`);
  for (const v of variants) {
    if (SUPPORTED.includes(v)) log(`${v}: ${summary[v].pass}/${summary[v].pass + summary[v].fail} rounds PASS`);
    else log(`${v}: not counted (outside the supported range); ${summary[v].notes[0] ?? ''}`);
  }
  if (meas) log(`measured: ${meas}`);
  log(anyFail ? 'RESULT: FAIL' : 'RESULT: PASS (supported variants: after SIGCONT A wrote 0, removed 0, submitted 0; B\'s value, entry and .hold unchanged)');
  for (const c of Object.values(kids)) c.send({ op: 'exit' });
  writeFileSync(logFile, out.join('\n') + '\n');
  console.log(`log: ${logFile}`);
  if (!process.env.KEEP) rmSync(dir, { recursive: true, force: true });
  process.exitCode = anyFail ? 1 : 0;
}

if (process.argv[2] === 'child') await child(); else await parent();
