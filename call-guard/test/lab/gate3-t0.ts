// LAB4 T0 (TEST-DESIGN 3, harness validity): does the lab turn red on failures already known to be real?
//  (a) the six adversarial E2E bugs (call-guard-adversarial-e2e-2026-12-21) on the pre-fix code 43c3694, and the same
//      scene on HEAD (fixed) as the control: a scene that is red on both tells nothing
//  (b) the 3-arm short-journal loss (test/logs/3arm-RESULT.md: A and B lost 12/12)
//  (c) the upstream scenes of docs/gate3/G6-SCENES.md that the lab can express
//  (d) L4 broken guards (lab/engine/mutants.ts) on the bench grid, judged by the sealed checker
// Counts come from the sealed checker (lab/judge/check.ts) wherever the failure is a count (lost / double / stuck);
// the other lines are T0 rules written here and named in the log (G9 60 s line, a false `journal` claim, `dropped` of a
// landed call, a rollback to an older state, an ok report with no effect on chain).
//   node test/lab/gate3-t0.ts [--log test/logs/gate3-T0.txt] [--out test/logs/gate3-T0] [--only a1,a2,...]
import { mkdtempSync, rmSync, mkdirSync, writeFileSync, appendFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FakeChain, hex } from '../../lab/engine/fake-chain.ts';
import { InProcessHost } from '../../lab/runners/fake.ts';
import { hashTable } from '../../lab/engine/scenes.ts';
import { stateOf } from '../../lab/engine/fake-sdk.ts';
import type { LabRun, Dev } from '../../lab/engine/host.ts';
import type { LabSubject } from '../../lab/engine/contract.ts';
import type { BenchPoint } from '../../lab/engine/proxy.ts';
import { readGrid, expand, plan, type BenchGrid } from '../../lab/bench/spec.ts';
import { runBenchCell, type BenchRecord } from '../../lab/bench/cell.ts';
import { judgeRecord, check, type RunVerdict } from '../../lab/judge/check.ts';
import { LAB_MUTANTS, loadGuardCopy } from '../../lab/engine/mutants.ts';
import { callGuardSubject } from '../../lab/engine/reference/call-guard.ts';
import { nodeGuardEnv } from '../../lab/engine/reference/node.ts';
import { subjects as LAB } from '../../lab/subjects/index.ts';
import { codeAt, type CodeAt } from '../../lab/t0/old.ts';
import { t0CallGuard, t0Flow, t0VaultPortable, journalABSubject, failStoreOnce } from '../../lab/t0/subjects.ts';
import { stateHash } from '../../src/index.ts';
import { levelPrivateStateProvider, migrateToAccountScoped } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { createHash } from 'node:crypto';
import { nodeStorage } from '../../lab/engine/kv-node.ts';
import { kvLevelFactory, LAB_STORE_PASSWORD } from '../../lab/subjects/level-kv.ts';

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const only = arg('--only')?.split(',');
const OUT = arg('--out') ?? path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'logs', 'gate3-T0');
mkdirSync(OUT, { recursive: true });
const JSONL = path.join(OUT, 'runs.jsonl'); writeFileSync(JSONL, '');
const lines: string[] = []; const say = (s: string) => { lines.push(s); console.log(s); };
const tmp = mkdtempSync(path.join(tmpdir(), 'cg-t0-'));
const G = readGrid(); const CELLS = expand(G).cells;
const BLOCK = 6_000;
const G9_MS = 60_000;

function mkLab(tag: string): LabRun {
  return { chain: new FakeChain(), marker: `LAB-MARKER-${hex(12)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: hex(32), privateStateId: 'lab-ps', circuitId: 'increment' }, root: path.join(tmp, tag) };
}
type Row = { item: string; what: string; subject: string; runs: number; result: string; red: boolean };
const rows: Row[] = [];
const row = (r: Row) => { rows.push(r); say(`  ${r.red ? 'RED ' : 'ok  '} ${r.item} ${r.subject}: ${r.result}`); };
const tally = (vs: string[]) => { const m = new Map<string, number>(); for (const v of vs) m.set(v, (m.get(v) ?? 0) + 1); return [...m].map(([k, n]) => `${k} ${n}`).join(', '); };
const want = (k: string) => !only || only.some((o) => k.startsWith(o));

/** Bench cell runs on one subject: the seeded cut time, or a forced sub-point (u recorded as -1). Records go to runs.jsonl (source t0). */
async function bench(subject: LabSubject, key: string, n: number, o: { point?: BenchPoint; grid?: BenchGrid } = {}): Promise<{ recs: BenchRecord[]; v: RunVerdict[] }> {
  const lab = mkLab(`${subject.name}-${key}`); const host = new InProcessHost(subject, lab); const table = hashTable(lab.marker, stateHash);
  const cell = CELLS.find((c) => c.key === key); if (!cell) throw new Error(`no bench cell ${key}`);
  const recs: BenchRecord[] = [];
  try {
    for (let run = 1; run <= n; run++) {
      const p = o.point ? { cell, run, of: n, u: -1, point: o.point } : plan(G, cell, run, n);
      const r = await runBenchCell({ lab, host, subject, table, grid: o.grid ?? G, plan: p, method: 'block', source: 't0' });
      recs.push(r); appendFileSync(JSONL, JSON.stringify(r) + '\n');
    }
  } finally { await host.dispose(); }
  return { recs, v: recs.map(judgeRecord) };
}
const countsRed = (v: RunVerdict[]) => v.some((x) => ['lost', 'double', 'wrong-verdict', 'stuck'].includes(x.verdict));

// ---- custom scenes (a1, a2, a3, a6, c-S2): the lab's chain, proxy and host, a T0 rule for the verdict ----
async function scene<T>(subject: LabSubject, tag: string, body: (x: { lab: LabRun; host: InProcessHost; A: string }) => Promise<T>): Promise<T> {
  const lab = mkLab(tag); const host = new InProcessHost(subject, lab);
  try { return await body({ lab, host, A: host.newStorage('A') }); } finally { await host.dispose(); }
}
const landed = (lab: LabRun) => lab.chain.landed(lab.contract.address, lab.contract.privateStateId);
async function warm(lab: LabRun, host: InProcessHost, A: string) { lab.contract.circuitId = 'increment'; const d = await host.open({ storage: A }); const r = await d.call(); await d.close(); if (!r.ok) throw new Error(`warm-up failed: ${r.error}`); }
async function startUp(lab: LabRun, d: Dev) {
  const words: string[] = []; let o = (await d.recover()).outcomes; words.push(...o);
  for (let i = 0; i < 10 && o.some((w) => ['pending', 'offline', 'busy'].includes(w)); i++) { lab.chain.advance(BLOCK); o = (await d.recover()).outcomes; words.push(...o); }
  if (o.some((w) => ['pending', 'offline', 'busy'].includes(w))) { lab.chain.advancePastTtl(lab.timing.ttlMarginMs); words.push(...(await d.recover()).outcomes); }
  return words;
}

/** a1 flow f1: post (state unchanged) cut after the node took it; app start = reconcile() then flow.resume(). Red: the post landed twice. */
async function a1(M: CodeAt, label: string, n = 5) {
  const subject = t0Flow(M, { name: `flow~${label}`, intents: 'durable' });
  const res: string[] = [];
  for (let i = 0; i < n; i++) res.push(await scene(subject, `a1-${label}-${i}`, async ({ lab, host, A }) => {
    await warm(lab, host, A);
    lab.contract.circuitId = 'post';
    const dc = await host.open({ storage: A, cut: { point: 'after-submit', method: 'block' } }); await dc.call(); await dc.kill();
    lab.chain.advance(2 * BLOCK);
    const d = await host.open({ storage: A }); const w = await startUp(lab, d);
    lab.chain.advance(2 * BLOCK); await d.close();
    const posts = landed(lab) - 1;
    return `${posts > 1 ? 'double' : posts === 1 ? 'ok' : 'lost'}(posts on chain ${posts} for 1 intent; start-up ${w.join('/')})`;
  }));
  row({ item: 'a1', what: 'flow f1 double send', subject: `flow@${label}`, runs: n, result: tally(res.map((r) => r.split('(')[0])) + ` — e.g. ${res[0]}`, red: res.some((r) => r.startsWith('double')) });
}

/** a2 flow f5: two tabs, each its own intent store, the same call at once. Red: a tab reports done for a call that never reached the chain. */
async function a2(M: CodeAt, label: string, n = 5) {
  const subject = t0Flow(M, { name: `flow~${label}-pertab`, intents: 'per-tab', holdAfterSubmitMs: 150, sleepCapMs: 400 }); // tab 2's wait outlasts tab 1's call (as f5: B waits until A is done)
  const res: string[] = [];
  for (let i = 0; i < n; i++) res.push(await scene(subject, `a2-${label}-${i}`, async ({ lab, host, A }) => {
    await warm(lab, host, A);
    const t1 = await host.open({ storage: A }); const t2 = await host.open({ storage: A });
    const p1 = t1.call();
    for (let k = 0; k < 2000 && (await t1.probe()).counts.submit < 1; k++) await new Promise((r) => setTimeout(r, 1));
    const r2 = await t2.call(); const r1 = await p1;
    await t1.close(); await t2.close();
    const ok = 1 + (r1.ok ? 1 : 0) + (r2.ok ? 1 : 0); const C = landed(lab);
    return `${ok > C ? 'false-done' : 'ok'}(ok reports ${ok}, chain ${C}; tab 2: ${r2.ok ? 'done' : r2.error})`;
  }));
  row({ item: 'a2', what: 'flow f5 false done', subject: `flow@${label}`, runs: n, result: tally(res.map((r) => r.split('(')[0])) + ` — e.g. ${res[0]}`, red: res.some((r) => r.startsWith('false-done')) });
}

/** a3 portable f1: backup taken with toggle 1 open; toggle 1 lands, toggle 2 brings the state back; import the old backup. Red: the device ends on the older state. */
async function a3(M: CodeAt, label: string, n = 5) {
  const subject = t0VaultPortable(M, `vault-guard-portable~${label}`);
  const res: string[] = [];
  for (let i = 0; i < n; i++) res.push(await scene(subject, `a3-${label}-${i}`, async ({ lab, host, A }) => {
    await warm(lab, host, A);
    const S0 = stateOf(1, lab.marker) as any; const S1 = { ...S0, flag: true };
    lab.contract.circuitId = 'toggle';
    const dc = await host.open({ storage: A, cut: { point: 'after-submit', method: 'block' } }); await dc.call(); await dc.kill();
    const dx = await host.open({ storage: A }); const file = await dx.exportBackup!(); await dx.close();
    lab.chain.advance(2 * BLOCK);
    const d = await host.open({ storage: A }); const w = await startUp(lab, d);
    const r2 = await d.call();
    let verdicts: string[] = [];
    try { verdicts = (await d.importBackup!(file)).verdicts; } catch (e: any) { verdicts = [`refused: ${String(e?.message ?? e).slice(0, 60)}`]; }
    await d.recover();
    const h = await d.stateHash(); await d.close();
    const at = h === stateHash(S1) ? 'rollback' : h === stateHash(S0) ? 'ok' : 'other';
    return `${at}(start-up ${w.join('/')}, toggle 2 ${r2.ok ? 'ok' : r2.error}, import ${verdicts.join('/')})`;
  }));
  row({ item: 'a3', what: 'portable f1 carried replay A-B-A', subject: `vault-guard-portable@${label}`, runs: n, result: tally(res.map((r) => r.split('(')[0])) + ` — e.g. ${res[0]}`, red: res.some((r) => r.startsWith('rollback')) });
}

/** a4 core F1: the wallet refuses at submit (bench S3.wallet-reject.reopen at before-submit). Red: a count verdict, or the next call later than G9's 60 s. */
async function a4(M: CodeAt, label: string, n = 5) {
  const { v } = await bench(t0CallGuard(M, { name: `call-guard~${label}` }), 'S3.wallet-reject.reopen', n, { point: 'before-submit' });
  const ms = v.map((x) => x.nextChainMs);
  const late = ms.filter((x) => x === null || x > G9_MS).length;
  row({ item: 'a4', what: 'core F1 wallet Rejected at submit', subject: `call-guard@${label}`, runs: n, result: `checker ${tally(v.map((x) => x.verdict))}; next call after the cut (chain ms) ${ms.join(', ')}; over 60 s: ${late}/${n}`, red: countsRed(v) || late > 0 });
}

/** a5 core F2: the journal folder is deleted during the hand-over; the indexer is down for the rest of the call. Red: the error claims journal 'kept'. */
async function a5(M: CodeAt, label: string, n = 5) {
  const { recs, v } = await bench(t0CallGuard(M, { name: `call-guard~${label}-rmjournal`, deleteJournalAtSubmit: true }), 'S3.indexer-stop.reopen', n, { point: 'after-submit', grid: { ...G, outageCalls: 1e9 } });
  const claims = recs.map((r) => /journal=(\w+)/.exec(r.obs.cutCall?.error ?? '')?.[1] ?? 'none');
  row({ item: 'a5', what: 'core F2 journal folder deleted mid-call', subject: `call-guard@${label}`, runs: n, result: `checker ${tally(v.map((x) => x.verdict))} (the entry is gone: a loss either way, caps out); claim in the error: ${tally(claims)}`, red: claims.includes('kept') });
}

/** a6 devnet B1: the cut call landed, then the chain is re-created with the same genesis (graphql reader). Red: start-up says `dropped` for the landed call. */
async function a6(M: CodeAt, label: string, n = 5) {
  const subject = t0CallGuard(M, { name: `call-guard~${label}-graphql`, reader: 'graphql' });
  const res: string[] = [];
  for (let i = 0; i < n; i++) res.push(await scene(subject, `a6-${label}-${i}`, async ({ lab, host, A }) => {
    await warm(lab, host, A);
    const dc = await host.open({ storage: A, cut: { point: 'after-submit', method: 'block' } }); await dc.call(); await dc.kill();
    lab.chain.advance(2 * BLOCK);
    const onOld = landed(lab);
    lab.chain.restart({ keepGenesis: true });
    const d = await host.open({ storage: A }); const w = await startUp(lab, d); await d.close();
    return `${w.includes('dropped') ? 'dropped' : w.includes('foreign') ? 'foreign' : 'other'}(landed on the old chain ${onOld - 1}; start-up ${[...new Set(w)].join('/')})`;
  }));
  row({ item: 'a6', what: 'devnet B1 same genesis on re-create', subject: `call-guard@${label}`, runs: n, result: tally(res.map((r) => r.split('(')[0])) + ` — e.g. ${res[0]}`, red: res.some((r) => r.startsWith('dropped')) });
}

/** c-S2 #1690: two calls at once on one device. Red: the chain has both, the device one. */
async function concurrent(subject: LabSubject, n = 5) {
  const table = hashTable('', stateHash); void table;
  const res: string[] = [];
  for (let i = 0; i < n; i++) res.push(await scene(subject, `c2-${subject.name}-${i}`, async ({ lab, host, A }) => {
    await warm(lab, host, A);
    const t = hashTable(lab.marker, stateHash);
    const d = await host.open({ storage: A });
    const [r1, r2] = await Promise.all([d.call(), d.call()]);
    lab.chain.advance(2 * BLOCK);
    const h = await d.stateHash(); await d.close();
    const D = h === null ? 0 : t.get(h) ?? -2; const C = landed(lab);
    return `${D < C || D === -2 ? 'lost' : D > C ? 'wrong-verdict' : 'ok'}(chain ${C}, device ${D}; calls ${r1.ok ? 'ok' : 'refused'}/${r2.ok ? 'ok' : 'refused'})`;
  }));
  row({ item: 'c-S2', what: '#1690 concurrent calls', subject: subject.name, runs: n, result: tally(res.map((r) => r.split('(')[0])) + ` — e.g. ${res[0]}`, red: res.some((r) => !r.startsWith('ok')) });
}

/**
 * c-S3 #1690 migration: the official Level provider on a lab storage (lab/subjects/level-kv.ts backend). A scoped store in
 * use (its own salt) and unscoped legacy data (another salt) beside it; migrateToAccountScoped copies the legacy sublevel,
 * salt included, over the scoped one. Red: a record the scoped store wrote before the migration no longer reads. The
 * legacy sublevel is made by a provider whose scoped name IS the legacy name (base:<sha256(account) 32 hex>, the SDK's
 * own naming), since this SDK no longer writes unscoped data. No call-guard arm: the lab has no migration step for it.
 */
async function migration(n = 5) {
  const res: string[] = [];
  const H = (a: string) => createHash('sha256').update(a).digest('hex').substring(0, 32);
  for (let i = 0; i < n; i++) {
    const st = nodeStorage(path.join(tmp, `mig-${i}`)); const addr = hex(32);
    const base = { midnightDbName: 'lab-mig', levelFactory: kvLevelFactory(st), privateStoragePasswordProvider: () => LAB_STORE_PASSWORD } as any;
    const legacy = `ps:${H('legacy')}`;
    await levelPrivateStateProvider({ ...base, privateStateStoreName: 'ps', accountId: 'legacy' }).forContract(addr).set('old', { v: 1 });
    await levelPrivateStateProvider({ ...base, privateStateStoreName: legacy, accountId: 'acc' }).forContract(addr).set('new', { v: 2 });
    const m = await migrateToAccountScoped({ ...base, privateStateStoreName: legacy, accountId: 'acc' });
    const v = levelPrivateStateProvider({ ...base, privateStateStoreName: legacy, accountId: 'acc' }).forContract(addr);
    let got: string; try { got = JSON.stringify(await v.get('new')); } catch (e: any) { got = `unreadable: ${String(e?.message ?? e).slice(0, 70)}`; }
    res.push(`${got.startsWith('unreadable') ? 'unreadable' : 'ok'}(migrated ${m.privateStatesMigrated}; the scoped store's own record after: ${got})`);
  }
  row({ item: 'c-S3', what: '#1690 migration overwrites the salt', subject: 'official Level provider', runs: n, result: tally(res.map((r) => r.split('(')[0])) + ` — e.g. ${res[0]}`, red: res.some((r) => r.startsWith('unreadable')) });
}

const t0 = performance.now();
let pre: CodeAt | undefined, head: CodeAt | undefined;
try {
  pre = await codeAt('43c3694'); head = await codeAt('HEAD');
  say(`# T0 harness validity (TEST-DESIGN 3), ${new Date().toISOString()}, node ${process.version}`);
  say(`# pre-fix = git 43c3694 (${pre.files} files of src/flow/ui/portable/vault copied out of git), HEAD = git ${head.commit} (same way); runner fake @block`);
  say(`# checker lab/judge/check.ts (sealed, docs/gate3/SEALS.md) judges the bench-cell runs (${path.relative(process.cwd(), JSONL)}, source t0); custom scenes use the T0 rule named on each line`);
  for (const [k, f] of [['a1', a1], ['a2', a2], ['a3', a3], ['a4', a4], ['a5', a5], ['a6', a6]] as const) {
    if (!want(k)) continue;
    say(`\n## ${k}`);
    await f(pre, 'pre-fix'); await f(head, 'HEAD');
  }
  if (want('b')) {
    say('\n## b 3-arm short journal (A/B: journal written after submit returns; 3arm-RESULT.md: lost 12/12)');
    const ab = journalABSubject(stateHash);
    const f1 = await bench(ab, 'S3.kill.reopen', 10, { point: 'after-submit' });
    row({ item: 'b', what: 'A/B journal, cut after the node took it', subject: 'journal-ab', runs: 10, result: `checker ${tally(f1.v.map((x) => x.verdict))} (S3.kill.reopen at after-submit)`, red: countsRed(f1.v) });
    const f2 = await bench(ab, 'S3.kill.reopen', 10);
    row({ item: 'b', what: 'A/B journal, seeded cut time in S3', subject: 'journal-ab', runs: 10, result: `checker ${tally(f2.v.map((x) => x.verdict))} (seeded u: after-submit is the last third of S3)`, red: countsRed(f2.v) });
    const c = await bench(LAB['journal-c'], 'S3.kill.reopen', 10, { point: 'after-submit' });
    row({ item: 'b', what: 'control: journal-c (journal before the bytes leave, as 3-arm C)', subject: 'journal-c', runs: 10, result: `checker ${tally(c.v.map((x) => x.verdict))}`, red: countsRed(c.v) });
  }
  if (want('c')) {
    say('\n## c upstream scenes (docs/gate3/G6-SCENES.md, in: S1 S2 S3 S5)');
    for (const s of ['plain-sdk', 'official-best', 'call-guard']) {
      const r = await bench(LAB[s], 'S4.refresh.reopen', 10);
      row({ item: 'c-S1', what: '#807 refresh while waiting for the block', subject: s, runs: 10, result: `checker ${tally(r.v.map((x) => x.verdict))}; next call (chain ms) median ${r.v.map((x) => x.nextChainMs).filter((x) => x !== null).sort((a, b) => a! - b!)[5] ?? '-'}`, red: countsRed(r.v) });
    }
    for (const s of ['plain-sdk', 'official-best', 'call-guard']) await concurrent(LAB[s]);
    await migration();
    for (const s of ['plain-sdk', 'official-best', 'call-guard']) {
      const r = await bench(LAB[s], 'S4.indexer-stop.reopen', 10);
      row({ item: 'c-S5', what: '#1807 watch fails after submit (indexer stops)', subject: s, runs: 10, result: `checker ${tally(r.v.map((x) => x.verdict))}`, red: countsRed(r.v) });
      const w = await bench(failStoreOnce(LAB[s]), 'N.none.reopen', 5);
      row({ item: 'c-S5', what: '#1807 store write fails after the block', subject: `${s}~store-fail`, runs: 5, result: `checker ${tally(w.v.map((x) => x.verdict))}`, red: countsRed(w.v) });
    }
  }
  if (want('d')) {
    say('\n## d L4 broken guards on the bench grid (146 cells x 1 run, seeded run 1; checker red = asserted subject: double / wrong-verdict anywhere, lost / stuck in caps)');
    for (const m of [undefined, ...LAB_MUTANTS]) {
      const copy = await loadGuardCopy(m); const label = m?.id ?? 'control';
      try {
        if (!copy.mod) { row({ item: 'd', what: m?.name ?? 'control', subject: `call-guard~${label}`, runs: 0, result: `ERROR ${copy.error}`, red: false }); continue; }
        const subject = callGuardSubject(nodeGuardEnv(copy.mod, label), `call-guard~${label}`);
        const lab = mkLab(`d-${label}`); const host = new InProcessHost(subject, lab); const table = hashTable(lab.marker, copy.mod.stateHash);
        const v: RunVerdict[] = [];
        try {
          for (const cell of CELLS) { const r = await runBenchCell({ lab, host, subject, table, grid: G, plan: plan(G, cell, 1, 1), method: 'block', source: 't0' }); appendFileSync(JSONL, JSON.stringify(r) + '\n'); v.push(judgeRecord(r)); }
        } finally { await host.dispose(); }
        const red = v.filter((x) => x.red);
        row({ item: 'd', what: m?.name ?? 'control: unmutated copy (checkDecision call removed)', subject: `call-guard~${label}`, runs: v.length, result: `red ${red.length}/${v.length}${red.length ? ` — ${tally(red.map((x) => x.verdict))}; e.g. ${red.slice(0, 3).map((x) => x.cell).join(', ')}` : ''}`, red: red.length > 0 });
      } finally { copy.dispose(); }
    }
    // the retry for a broken guard the grid misses: the lab's scene suite (scenes 1–27, `lab --mutants`)
    say('  -- the same broken guards on the lab scenes (node lab/cli.ts lab --mutants, 1 run per cell)');
    const { main } = await import('../../lab/cli.ts');
    const md = path.join(tmp, 'mutants'); const log0 = console.log; console.log = () => {};
    let code: number; try { code = await main(['lab', '--mutants', '--out', md, '--quiet']); } finally { console.log = log0; }
    for (const l of readFileSync(path.join(md, 'mutants.txt'), 'utf8').split('\n')) {
      const m = /^(control|M\d+|X\d+)\b.*?: red (\d+)\/(\d+)/.exec(l);
      if (m) row({ item: 'd-scenes', what: 'lab scenes 1–27', subject: `call-guard~${m[1]}`, runs: Number(m[3]), result: `red ${m[2]}/${m[3]}${l.includes(' — ') ? ` — ${l.split(' — ')[1].slice(0, 150)}` : ''}`, red: Number(m[2]) > 0 });
      else if (/^RESULT/.test(l)) say(`  ${l} (exit ${code})`);
    }
  }
} finally {
  pre?.dispose(); head?.dispose(); rmSync(tmp, { recursive: true, force: true });
}
// the checker on every bench-cell run of this file (verdicts.jsonl, cells.json, summary.txt beside runs.jsonl)
const ck = check([JSONL], { out: OUT, quiet: true });
say(`\n# checker on ${ck.runs.length} T0 bench-cell runs -> ${path.relative(process.cwd(), OUT)}/ (verdicts.jsonl, cells.json, summary.txt)`);
say(`# ${rows.length} lines, ${((performance.now() - t0) / 1000).toFixed(0)} s`);
const log = arg('--log');
if (log) { mkdirSync(path.dirname(log), { recursive: true }); writeFileSync(log, lines.join('\n') + '\n'); }
writeFileSync(path.join(OUT, 'rows.json'), JSON.stringify(rows, null, 1) + '\n');
