// M6 pre-test, NOT A LACE TEST: the committed static page (test/lace/dist) in real Chromium (Playwright), wallet = the
// connector-shaped stub (stub/stub-connector.js -> stub/connector-daemon.ts = testkit DAppConnectorWalletAdapter over
// the local devnet). Proves the page logic and the connector wiring before the user runs the same page with Lace.
//   docker compose -f test/devnet/devnet.yml -f test/devnet/devnet.override.yml up -d
//   node test/lace/stub/connector-daemon.ts &      (wait for "stub connector daemon on :7788")
//   node test/lace/pretest.ts                        (PROVER=http to skip getProvingProvider; LOG=path for the log)
// Cases (same as the checklist): 5 normal; 3 tab closed right after approval -> reopen -> stored; 1 reject -> released;
// 1 approval window left open + tab closed -> reopen -> dropped, next call works; 1 two-tab -> one passes; export JSON.
import fs from 'node:fs';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const here = path.dirname(new URL(import.meta.url).pathname);
const T0 = Date.now();
const out: string[] = [];
const log = (...a: unknown[]) => { const l = `${((Date.now() - T0) / 1000).toFixed(1).padStart(7)}s ${a.join(' ')}`; console.log(l); out.push(l); };
const verdicts: string[] = [];
const check = (name: string, ok: boolean, detail: string) => { const l = `${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`; verdicts.push(l); log(l); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mode = (m: object) => fetch('http://127.0.0.1:7788/mode', { method: 'POST', body: JSON.stringify(m) }).then((r) => r.json());
if (!(await fetch('http://127.0.0.1:7788/mode', { method: 'POST', body: '{}' }).then((r) => r.ok, () => false))) throw new Error('start test/lace/stub/connector-daemon.ts first');
await mode({ balance: 'approve', delayMs: 1500 });

const server: any = await serve(0);
const base = `http://localhost:${server.address().port}/?wallet=any&net=undeployed${process.env.PROVER === 'http' ? '&prover=http' : ''}`;
const profile = mkdtempSync(path.join(tmpdir(), 'lace-pretest-'));
const ctx = await chromium.launchPersistentContext(profile, { headless: true, acceptDownloads: true, args: ['--no-sandbox'] });
await ctx.addInitScript({ path: path.join(here, 'stub/stub-connector.js') });

type P = { page: any; marks: any[]; name: string };
async function open(name: string): Promise<P> {
  const page = await ctx.newPage(); const p: P = { page, marks: [], name };
  page.on('console', (m: any) => { const t = m.text(); if (t.startsWith('[page] {')) { const j = JSON.parse(t.slice(7)); p.marks.push(j); if (!['page-open'].includes(j.kind)) log(`  [${name}] ${j.kind}${j.call ? ' ' + j.call : ''}${j.outcome ? ' -> ' + j.outcome : ''}${j.error ? ' ! ' + String(j.error).slice(0, 160) : ''}${j.results ? ' ' + JSON.stringify(j.results.map((r: any) => `${r.circuit}/${r.phase}->${r.outcome}`)) : ''}`); }
    else if (t.startsWith('[page] snapshot')) p.marks.push({ kind: 'snapshot', s: JSON.parse(t.slice(16)) });
    else if (m.type() === 'error') log(`  [${name}] console.error ${t.slice(0, 300)}`); });
  page.on('pageerror', (e: any) => log(`  [${name}] PAGEERROR ${String(e).slice(0, 300)}`));
  await page.goto(base);
  await waitMark(p, 'page-open', 0, 120_000);
  return p;
}
const waitMark = async (p: P, kind: string, from: number, ms = 240_000) => { const t = Date.now(); for (;;) { const m = p.marks.slice(from).find((x) => x.kind === kind); if (m) return m; if (Date.now() - t > ms) throw new Error(`${p.name}: no ${kind} in ${ms} ms`); await sleep(100); } };
const ev = (p: P, f: string, ...a: any[]) => p.page.evaluate(([f, a]: [string, any[]]) => (window as any).cgLace[f](...a), [f, a]);
const setCase = (p: P, c: string) => p.page.selectOption('#case', c);
const snap = (p: P) => ev(p, 'snapshot');
async function connected(p: P) { const n = p.marks.length; await waitMark(p, 'reconcile', 0); return n; }

// ---- connect (first time: button) + deploy ----
let a = await open('tab1');
await a.page.click('#connect'); await waitMark(a, 'connected', 0); await waitMark(a, 'reconcile', 0);
const con = a.marks.find((m) => m.kind === 'connected');
log(`wallet ${JSON.stringify(con.wallet)}; proving: ${con.provingPath}; network ${con.networkId}`);
check('page marks the stub as not Lace', con.wallet.isLace === false && (await a.page.isVisible('#notlace')), `rdns ${con.wallet.rdns}, "not Lace" banner visible`);
await ev(a, 'deploy'); const dep = await waitMark(a, 'deployed', 0); log(`deployed ${dep.address}`);

// ---- 1. five normal calls ----
await setCase(a, 'normal');
const normal: number[] = [];
for (let i = 0; i < 5; i++) { const n = a.marks.length; await ev(a, 'call'); const s = a.marks.slice(n).find((m) => m.kind === 'saved' || m.kind === 'call-end'); const ap = a.marks.slice(n).find((m) => m.kind === 'approved');
  if (s?.kind === 'saved' && ap) normal.push(s.at - ap.at); log(`  normal ${i + 1}: ${s?.outcome} approved->saved ${ap && s ? ((s.at - ap.at) / 1000).toFixed(1) : '?'} s`); }
let s1 = await snap(a);
check('1 normal x5 stored', normal.length === 5 && s1.match === true && s1.chainUses === '5' && s1.journal.length === 0, `stored ${normal.length}/5, approved->saved ${normal.map((x) => (x / 1000).toFixed(1)).join(', ')} s, chain ${s1.chainUses} = local ${s1.localSeq}, journal ${s1.journal.length}`);

// ---- 2. tab closed right after approval x3 ----
let ok2 = 0; const det2: string[] = [];
for (let i = 0; i < 3; i++) {
  await setCase(a, 'tabclose');
  const n = a.marks.length;
  void ev(a, 'call').catch(() => {});
  await waitMark(a, 'approved', n);
  await sleep(300); // a human's reaction to the "close now" banner
  const before = a.marks.slice(n).map((m) => m.kind);
  await a.page.close(); // a real tab close (no beforeunload)
  log(`  tabclose ${i + 1}: tab closed after [${before.join(',')}]`);
  await sleep(3000);
  a = await open('tab1');            // reopen: auto-connect + reconcile
  await connected(a);
  const r = a.marks.find((m) => m.kind === 'reconcile');
  let s = await snap(a);
  for (let k = 0; k < 20 && (r?.results?.some((x: any) => x.outcome === 'pending') || s.journal.length) ; k++) { await sleep(5000); await ev(a, 'reconcile'); s = await snap(a); } // pending until the block is indexed
  const outs = a.marks.filter((m) => m.kind === 'reconcile').flatMap((m) => m.results.map((x: any) => x.outcome));
  const good = outs.includes('stored') && s.journal.length === 0 && s.match === true;
  if (good) ok2++; det2.push(`#${i + 1} closed after ${before.at(-1)}, reconcile [${outs.join(',')}], chain ${s.chainUses}=local ${s.localSeq}`);
}
check('2 tab closed right after approval -> stored', ok2 === 3, `${ok2}/3: ${det2.join('; ')}`);

// ---- 3a. reject ----
await setCase(a, 'reject'); await mode({ balance: 'reject', delayMs: 1000 });
{ const n = a.marks.length; await ev(a, 'call'); const e = a.marks.slice(n).find((m) => m.kind === 'call-end'); const s = await snap(a);
  check('3a reject -> released', !!e && e.outcome.startsWith('wallet-') && s.journal.length === 0, `outcome ${e?.outcome} (${String(e?.error).slice(0, 80)}), journal ${s.journal.length}`); }
await mode({ balance: 'approve', delayMs: 1500 });
{ await setCase(a, 'normal'); const n = a.marks.length; await ev(a, 'call'); const sv = a.marks.slice(n).find((m) => m.kind === 'saved'); check('3a next call after reject', !!sv, sv ? 'stored' : 'not stored'); }

// ---- 3b. approval window left open, tab closed ----
await setCase(a, 'abandon'); await mode({ balance: 'hang' });
let tClose = 0;
{ const n = a.marks.length; void ev(a, 'call').catch(() => {}); await waitMark(a, 'handoff', n); await sleep(500);
  await a.page.close(); tClose = Date.now(); log('  abandon: tab closed with the approval window open');
  await mode({ balance: 'approve', delayMs: 1500 }); // the stale "popup" answers nothing to a closed tab
  a = await open('tab1'); await connected(a);
  const r = a.marks.find((m) => m.kind === 'reconcile'); const s = await snap(a);
  const outs = (r?.results ?? []).map((x: any) => `${x.phase}->${x.outcome}`);
  await setCase(a, 'normal'); const n2 = a.marks.length; await ev(a, 'call'); const sv = a.marks.slice(n2).find((m) => m.kind === 'saved');
  check('3b abandoned approval window -> dropped, next call works', outs.some((o: string) => o.endsWith('dropped')) && s.journal.length === 0 && !!sv,
    `reconcile [${outs.join(',')}], journal ${s.journal.length}, next call ${sv ? 'stored' : 'NOT stored'} ${sv ? ((sv.at - tClose) / 1000).toFixed(0) + ' s after the close' : ''}`); }

// ---- 4. two tabs at once ----
{ const b = await open('tab2'); await connected(b); await setCase(a, 'twotab');
  const na = a.marks.length, nb = b.marks.length;
  await ev(a, 'callAll');
  const end = async (p: P, n: number) => { for (;;) { const m = p.marks.slice(n).find((x) => (x.kind === 'saved' || x.kind === 'call-end') && x.call); if (m) return m; await sleep(200); } };
  const [ea, eb] = await Promise.all([end(a, na), end(b, nb)]);
  const outs = [ea.outcome, eb.outcome].sort();
  const s = await snap(a);
  check('4 two tabs at once -> one passes', outs[0] === 'busy' && outs[1] === 'stored' && s.match === true, `tab1 ${ea.outcome}, tab2 ${eb.outcome}; chain ${s.chainUses} = local ${s.localSeq}`);
  await b.page.close(); }

// ---- export ----
{ const dl = a.page.waitForEvent('download'); await a.page.click('#export'); const d = await dl; const f = path.join(tmpdir(), d.suggestedFilename()); await d.saveAs(f);
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  const outsC = j.extra.calls.map((c: any) => c.outcome);
  check('export JSON', j.format === 'call-guard-support/1' && j.producer === 'browser' && j.extra.wallet.isLace === false && j.extra.calls.length >= 12 && outsC.filter((o: string) => o === 'busy').length === 1 && outsC.includes('wallet-Rejected') && j.extra.buildInfo.packageSha256?.length === 64, `${j.extra.calls.length} calls [${outsC.join(',')}], wallet ${j.extra.wallet.rdns}, package ${String(j.extra.buildInfo.packageSha256).slice(0, 12)}…, snapshot chain ${j.extra.snapshot.chainUses}, match ${j.extra.snapshot.match}`);
  fs.copyFileSync(f, path.join(tmpdir(), 'lace-pretest-export.json')); }

const fin = await snap(a);
check('end: wrong saves 0, chain = device', fin.match === true && fin.journal.length === 0, `chain ${fin.chainUses}, local ${fin.localSeq}, journal ${fin.journal.length}`);
await ctx.close(); server.close();
console.log('\n' + verdicts.join('\n'));
const txt = `NOT A LACE TEST: connector-shaped stub (testkit DAppConnectorWalletAdapter over local devnet), Chromium ${chromium.name()}, page test/lace/dist\n\n` + out.join('\n') + '\n\n' + verdicts.join('\n') + '\n';
fs.writeFileSync(process.env.LOG ?? path.join(tmpdir(), 'lace-pretest.txt'), txt);
process.exit(verdicts.some((v) => v.startsWith('FAIL')) ? 1 : 0);
