// lab @tab for the six subjects (L7: scenes 1–9 by tab close too). runners/chromium.ts bundles runners/page.ts, which
// binds only the two reference subjects and leaves @midnightntwrk/* external, so `node lab/cli.ts lab --runner tab`
// cannot run the other four. This file is the same host (one browser context per device storage, labRpc to the lab's
// chain, labReached -> the lab closes the tab) over test/lab/subjects.page.ts bundled with test/browser-devnet/build.ts
// (wasm loader), driven by the same engine (runGrid, runCell, the judge) and written with the same report code.
// Changes nothing in lab/runners/**; the CLI-side fix is named in the LABGRID report (runners/page.ts + chromium.ts).
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/lab/subjects.tab.ts [--subjects a,b] [--runs N] [--out DIR] [--quiet]
import http from 'node:http';
import fs, { mkdirSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { stateHash } from '../../src/index.ts';
import { FakeChain, hex } from '../../lab/engine/fake-chain.ts';
import { runGrid } from '../../lab/engine/grid.ts';
import { hashTable } from '../../lab/engine/scenes.ts';
import { SCENES } from '../../lab/engine/contract.ts';
import type { Dev, DeviceSpec, Host, LabRun } from '../../lab/engine/host.ts';
import type { Probe } from '../../lab/engine/proxy.ts';
import { buildReport, textGrid, toJsonl } from '../../lab/report/report.ts';
import { renderHtml } from '../../lab/report/html.ts';
import { secretsOf, scanFiles, scanText } from '../../lab/report/plaintext.ts';
import { LAB_JOURNAL_PASSWORD } from '../../lab/engine/reference/node.ts';
import { LAB_STORE_PASSWORD, LAB_BACKUP_PASSWORD } from '../../lab/subjects/level-kv.ts';
import { subjects as nodeSubjects, SUBJECT_ORDER } from '../../lab/subjects/index.ts';
import { bundle } from '../browser-devnet/build.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const OPS = new Set(['prove', 'balance', 'submit', 'observe', 'genesis', 'queryTx', 'now', 'era']);
const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const names = arg('--subjects', SUBJECT_ORDER.join(',')).split(',');
const runs = Number(arg('--runs', '1'));
const out = arg('--out', 'lab-report-tab');
const quiet = process.argv.includes('--quiet');

class TabHost implements Host {
  readonly name = 'chromium'; readonly method = 'tab' as const;
  private n = 0; private contexts = new Map<string, any>();
  readonly subjectName: string; readonly lab: LabRun; readonly browser: any; readonly url: string;
  constructor(subjectName: string, lab: LabRun, browser: any, url: string) { this.subjectName = subjectName; this.lab = lab; this.browser = browser; this.url = url; }
  newStorage(tag: string) { return `${this.subjectName.replace(/[^\w.-]/g, '_')}-${tag}-${++this.n}`; }
  private async context(storage: string) {
    let c = this.contexts.get(storage);
    if (!c) {
      c = await this.browser.newContext();
      const reachedBy = new WeakMap<any, boolean>(); c.__reached = reachedBy;
      await c.exposeBinding('labRpc', async (_src: any, op: string, args: unknown[]) => { if (!OPS.has(op)) throw new Error(`no backend op ${op}`); return (this.lab.chain as any)[op](...args); });
      await c.exposeBinding('labReached', async (src: any) => { reachedBy.set(src.page, true); setTimeout(() => src.page.close().catch(() => {}), 0); return null; });
      this.contexts.set(storage, c);
    }
    return c;
  }
  async open(spec: DeviceSpec): Promise<Dev> {
    const lab = this.lab;
    const c = await this.context(spec.storage);
    const page = await c.newPage();
    page.on('pageerror', (e: Error) => { if (!quiet) console.error(`   [pageerror ${this.subjectName}] ${String(e.message).slice(0, 160)}`); });
    const ready = new Promise<void>((r) => page.on('console', (m: any) => { if (m.text().includes('[lab] ready')) r(); }));
    await page.goto(this.url); await ready;
    let closed = false; let last: Probe | undefined;
    page.once('close', () => { closed = true; });
    const ev = async (fn: string, ...args: unknown[]) => page.evaluate(([f, a]: [string, unknown[]]) => (window as any).lab[f](...a), [fn, args]);
    const has = await ev('open', { subject: this.subjectName, storage: spec.storage, scope: spec.scope ?? lab.scope, marker: lab.marker, genesis: lab.chain.genesisHash, era: lab.chain.eraNow, contract: lab.contract, timing: lab.timing, cut: spec.cut }) as any;
    const reached = () => !!c.__reached.get(page);
    return {
      call: async () => { try { return await ev('call') as any; } catch (e: any) { return { ok: false, error: closed || reached() ? 'lab: tab closed' : `lab: ${String(e?.message ?? e).slice(0, 100)}` }; } },
      recover: () => ev('recover') as any,
      stateHash: () => ev('stateHash') as any,
      ...(has.exportBackup ? { exportBackup: () => ev('exportBackup') as any } : {}),
      ...(has.importBackup ? { importBackup: (f: string) => ev('importBackup', f) as any } : {}),
      close: async () => { if (!closed) { await ev('close').catch(() => {}); await page.close().catch(() => {}); } },
      kill: async () => { await page.close().catch(() => {}); },
      probe: async () => {
        if (!closed) last = await ev('probe').catch(() => last) as any;
        const p = last ?? { reached: false, counts: { prove: 0, balance: 0, submit: 0, get: 0, set: 0, indexer: 0 }, sets: 0, outage: false };
        return { ...p, reached: p.reached || reached() };
      },
      endOutage: async () => { if (!closed) await ev('endOutage'); },
      has,
    };
  }
  async wipe(storage: string) { const c = await this.context(storage); const page = await c.newPage(); const r = new Promise<void>((ok) => page.on('console', (m: any) => { if (m.text().includes('[lab] ready')) ok(); })); await page.goto(this.url); await r; await page.evaluate((id: string) => (window as any).lab.wipe(id), storage); await page.close(); }
  async dispose() { for (const c of this.contexts.values()) await c.close().catch(() => {}); this.contexts.clear(); }
}

const b = await bundle(path.join(here, 'subjects.page.ts'));
const server = http.createServer((req, res) => {
  const u = new URL(req.url!, 'http://x'); res.setHeader('cache-control', 'no-store');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>lab</title><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/loader.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.loader); }
  if (u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.js); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const url = `http://localhost:${(server.address() as any).port}/`;
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const root = mkdtempSync(path.join(tmpdir(), 'cg-lab-tab-'));
const lab: LabRun = { chain: new FakeChain(), marker: `LAB-MARKER-${hex(12)}`, scope: 'lab-account-a', timing: { waitMs: 1500, pollMs: 2, ttlMarginMs: 120_000 }, contract: { address: hex(32), privateStateId: 'lab-ps', circuitId: 'increment' }, root };
let code = 0;
try {
  const subjects = names.map((n) => { const s = nodeSubjects[n]; if (!s) throw new Error(`no subject ${n}`); return s; }); // caps and names; the page binds the browser entry
  const t0 = performance.now();
  const cells = await runGrid({
    subjects, methods: ['tab'], scenes: SCENES.filter((s) => s.point).map((s) => s.name), runs, lab, table: hashTable(lab.marker, stateHash),
    host: async (_m, s) => new TabHost(s.name, lab, browser, url),
    onCell: (c) => { if (!quiet) process.stdout.write(`${c.red ? 'RED ' : '    '}${c.id.padEnd(52)} ${c.result}${c.note ? `  (${c.note.slice(0, 120)})` : ''}\n`); },
  });
  const report = buildReport({ cells, subjects, runners: ['chromium'], methods: ['tab'], runs, durationMs: performance.now() - t0 });
  mkdirSync(out, { recursive: true });
  const files = { json: path.join(out, 'report.json'), html: path.join(out, 'report.html'), jsonl: path.join(out, 'runs.jsonl') };
  writeFileSync(files.jsonl, toJsonl(cells)); report.plaintext = { files: Object.values(files).map((f) => path.basename(f)), hits: 0 };
  writeFileSync(files.json, JSON.stringify(report, null, 2) + '\n'); writeFileSync(files.html, renderHtml(report));
  const secrets = secretsOf(lab.marker, stateHash, [{ name: 'journal-password', value: LAB_JOURNAL_PASSWORD }, { name: 'store-password', value: LAB_STORE_PASSWORD }, { name: 'backup-password', value: LAB_BACKUP_PASSWORD }]);
  const text = textGrid(report);
  const hits = scanFiles(Object.values(files), secrets).reduce((a, x) => a + x.hits.length, 0) + scanText(text, secrets).length;
  report.plaintext.hits = hits; writeFileSync(files.json, JSON.stringify(report, null, 2) + '\n');
  console.log(`\n${text}`);
  console.log(`report: ${files.html} (json, runs.jsonl beside it); plaintext check: ${hits} hit(s) in 3 files + terminal output`);
  code = hits ? 3 : report.summary.exitCode;
} finally {
  await browser.close().catch(() => {}); server.close(); rmSync(root, { recursive: true, force: true });
}
process.exitCode = code;
