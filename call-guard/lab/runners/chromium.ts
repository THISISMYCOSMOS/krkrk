// lab Chromium runner (method 'tab'): each device is a tab (runners/page.ts) in the browser context of its storage
// (same storage = same context = same IndexedDB and Web Locks). At the injection point the page calls labReached and
// the lab closes the tab; the next open of the same storage is a new tab in that context.
// The page binds every registered subject (lab/subjects/browser.ts: the six of LAB-CONTRACT 1.2) and those of a
// --subject-page module; it is bundled once per process with the wasm loader of test/browser-devnet/build.ts (the
// official Level provider and portable pull midnight-js packages whose wasm esbuild cannot load by itself).
// Playwright comes from PLAYWRIGHT_PATH (e.g. /opt/node-tools/node_modules/playwright/index.js) or 'playwright'.
import http from 'node:http';
import { createReadStream, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { encode } from '../../src/seal.ts';
import { stateKv, type Dev, type DeviceSpec, type Host, type LabRun } from '../engine/host.ts';
import { BACKEND_OPS } from '../engine/fake-chain.ts';
import type { Probe } from '../engine/proxy.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const ext = path.extname(fileURLToPath(import.meta.url));
const OPS = new Set<string>(BACKEND_OPS);

/** bigint / Uint8Array across page.evaluate (JSON-only): call-guard's codec text; the page decodes it. */
const encodeLab = (s: unknown) => encode(s);
export interface PageBundle { js: string; loader: string; wasm: Map<string, string> }
const bundles = new Map<string, Promise<PageBundle>>();
/** The tab page: runners/page.ts + the optional --subject-page module (default export LabSubject or `subjects` record). Cached per process. */
export function bundlePage(subjectPage?: string): Promise<PageBundle> {
  const k = subjectPage ?? '';
  let b = bundles.get(k);
  if (!b) {
    b = (async () => {
      const { bundle } = await import('../../test/browser-devnet/build.ts');
      const dir = mkdtempSync(path.join(tmpdir(), 'cg-lab-page-'));
      try {
        const entry = path.join(dir, 'entry.ts');
        writeFileSync(entry, [
          `import { startLabPage } from ${JSON.stringify(path.join(here, `page${ext}`))};`,
          subjectPage ? `import * as extra from ${JSON.stringify(path.resolve(subjectPage))};` : 'const extra: any = {};',
          'const m: any = extra;',
          'startLabPage(m.subjects ?? (m.default?.open ? { [m.default.name]: m.default } : Object.fromEntries(Object.values(m).filter((s: any) => s?.open).map((s: any) => [s.name, s]))));',
        ].join('\n'));
        const r = await bundle(entry);
        return { js: r.js, loader: r.loader, wasm: r.wasm };
      } finally { rmSync(dir, { recursive: true, force: true }); }
    })();
    bundles.set(k, b);
  }
  return b;
}

export class ChromiumHost implements Host {
  readonly name = 'chromium';
  readonly method = 'tab' as const;
  readonly subjectName: string; readonly lab: LabRun;
  private n = 0;
  private browser: any; private server?: http.Server; private url = '';
  private contexts = new Map<string, any>();
  private constructor(subjectName: string, lab: LabRun) { this.subjectName = subjectName; this.lab = lab; }

  static async start(subjectName: string, lab: LabRun, o: { subjectPage?: string } = {}): Promise<ChromiumHost> {
    const h = new ChromiumHost(subjectName, lab);
    const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
    const b = await bundlePage(o.subjectPage);
    h.server = http.createServer((req, res) => {
      const u = new URL(req.url!, 'http://x'); res.setHeader('cache-control', 'no-store');
      if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>lab</title><script type="module" src="/loader.js"></script>'); }
      if (u.pathname === '/loader.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.loader); }
      if (u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.js); }
      const w = u.pathname.startsWith('/wasm/') ? b.wasm.get(u.pathname.slice(6)) : undefined;
      if (w) { res.setHeader('content-type', 'application/wasm'); return createReadStream(w).pipe(res); }
      res.statusCode = 404; res.end();
    });
    await new Promise<void>((r) => h.server!.listen(0, '127.0.0.1', r));
    h.url = `http://localhost:${(h.server!.address() as any).port}/`;
    h.browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    return h;
  }
  newStorage(tag: string) { return `${this.subjectName.replace(/[^\w.-]/g, '_')}-${tag}-${++this.n}`; }

  private async context(storage: string) {
    let c = this.contexts.get(storage);
    if (!c) {
      c = await this.browser.newContext();
      const reachedBy = new WeakMap<any, Probe | true>(); // page -> its probe at the cut (it cannot be asked once closed)
      c.__reached = reachedBy;
      await c.exposeBinding('labRpc', async (_src: any, op: string, args: unknown[]) => {
        if (!OPS.has(op)) throw new Error(`no backend op ${op}`);
        return (this.lab.chain as any)[op](...args);
      });
      await c.exposeBinding('labReached', async (src: any, _point: string, probe?: Probe) => { reachedBy.set(src.page, probe ?? true); setTimeout(() => src.page.close().catch(() => {}), 0); return null; });
      this.contexts.set(storage, c);
    }
    return c;
  }
  private async page(storage: string) {
    const c = await this.context(storage);
    const page = await c.newPage();
    page.on('pageerror', (e: Error) => { if (process.env.LAB_PAGE_ERRORS) console.error(`   [pageerror ${this.subjectName}] ${String(e.message).slice(0, 160)}`); });
    const ready = new Promise<void>((r) => page.on('console', (m: any) => { if (m.text().includes('[lab] ready')) r(); }));
    await page.goto(this.url); await ready;
    return { c, page };
  }

  async open(spec: DeviceSpec): Promise<Dev> {
    const lab = this.lab;
    const { c, page } = await this.page(spec.storage);
    let closed = false; let last: Probe | undefined;
    page.once('close', () => { closed = true; });
    const ev = async (fn: string, ...args: unknown[]) => page.evaluate(([f, a]: [string, unknown[]]) => (window as any).lab[f](...a), [fn, args]);
    const scope = spec.scope ?? lab.scope;
    const has = await ev('open', { subject: this.subjectName, storage: spec.storage, scope, kvName: stateKv(scope, lab.scope), reader: spec.reader, marker: lab.marker, genesis: lab.chain.genesisHash, era: lab.chain.eraNow, contract: lab.contract, timing: lab.timing, cut: spec.cut, bench: spec.bench }) as any;
    const reached = () => !!c.__reached.get(page);
    return {
      call: async () => { try { return await ev('call') as any; } catch (e: any) { return { ok: false, error: closed || reached() ? 'lab: tab closed' : `lab: ${String(e?.message ?? e).slice(0, 100)}` }; } },
      recover: () => ev('recover') as any,
      stateHash: () => ev('stateHash') as any,
      ...(has.exportBackup ? { exportBackup: () => ev('exportBackup') as any } : {}),
      ...(has.importBackup ? { importBackup: (f: string) => ev('importBackup', f) as any } : {}),
      ...(has.resolve ? { resolve: (h) => ev('resolve', h) as any } : {}),
      ...(has.labSetState ? { labSetState: (s: unknown) => ev('labSetState', encodeLab(s)) as any } : {}),
      close: async () => { if (!closed) { await ev('close').catch(() => {}); await page.close().catch(() => {}); } },
      kill: async () => { if (!closed) last = await ev('probe').catch(() => last) as any; await page.close().catch(() => {}); },
      probe: async () => {
        if (!closed) last = await ev('probe').catch(() => last) as any;
        const at = c.__reached.get(page); if (at && at !== true) last = at;
        const p = last ?? { reached: false, counts: { prove: 0, balance: 0, submit: 0, get: 0, set: 0, indexer: 0 }, sets: 0, outage: false };
        return { ...p, reached: p.reached || reached() };
      },
      endOutage: async () => { if (!closed) await ev('endOutage'); },
      fireAfterCall: async () => { if (!closed) await ev('fireAfterCall'); },
      has,
    };
  }
  async wipe(storage: string) { const { page } = await this.page(storage); await page.evaluate((id: string) => (window as any).lab.wipe(id), storage); await page.close(); }
  async setState(storage: string, scope: string, state: unknown) {
    const { page } = await this.page(storage);
    await page.evaluate(([id, kv, psid, s]: string[]) => (window as any).lab.setState(id, kv, psid, s), [storage, stateKv(scope, this.lab.scope), this.lab.contract.privateStateId, encodeLab(state)]);
    await page.close();
  }
  async corruptJournal(storage: string) { const { page } = await this.page(storage); const n = await page.evaluate((id: string) => (window as any).lab.corruptJournal(id), storage); await page.close(); return n as number; }
  async dispose() {
    for (const c of this.contexts.values()) await c.close().catch(() => {});
    await this.browser?.close().catch(() => {});
    await new Promise((r) => this.server ? this.server.close(r) : r(null));
  }
}
