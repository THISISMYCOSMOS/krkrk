// lab Chromium runner (method 'tab'): each device is a tab (runners/page.ts) in the browser context of its storage
// (same storage = same context = same IndexedDB and Web Locks). At the injection point the page calls labReached and
// the lab closes the tab; the next open of the same storage is a new tab in that context.
// Playwright comes from PLAYWRIGHT_PATH (e.g. /opt/node-tools/node_modules/playwright/index.js) or 'playwright'.
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import type { Dev, DeviceSpec, Host, LabRun } from '../engine/host.ts';
import type { Probe } from '../engine/proxy.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const OPS = new Set(['prove', 'balance', 'submit', 'observe', 'genesis', 'queryTx', 'now', 'era']);

export async function bundlePage(): Promise<string> {
  const r = await build({ entryPoints: [path.join(here, `page${path.extname(fileURLToPath(import.meta.url))}`)], bundle: true, platform: 'browser', format: 'esm', write: false, logLevel: 'silent', external: ['@midnightntwrk/*'] });
  return r.outputFiles[0].text;
}

export class ChromiumHost implements Host {
  readonly name = 'chromium';
  readonly method = 'tab' as const;
  readonly subjectName: string; readonly lab: LabRun;
  private n = 0;
  private browser: any; private server?: http.Server; private url = '';
  private contexts = new Map<string, any>();
  private constructor(subjectName: string, lab: LabRun) { this.subjectName = subjectName; this.lab = lab; }

  static async start(subjectName: string, lab: LabRun): Promise<ChromiumHost> {
    const h = new ChromiumHost(subjectName, lab);
    const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
    const js = await bundlePage();
    h.server = http.createServer((req, res) => {
      if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>lab</title><script type="module" src="/page.js"></script>'); }
      if (req.url === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(js); }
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
      const reachedBy = new WeakMap<any, boolean>();
      c.__reached = reachedBy;
      await c.exposeBinding('labRpc', async (_src: any, op: string, args: unknown[]) => {
        if (!OPS.has(op)) throw new Error(`no backend op ${op}`);
        return (this.lab.chain as any)[op](...args);
      });
      await c.exposeBinding('labReached', async (src: any) => { reachedBy.set(src.page, true); setTimeout(() => src.page.close().catch(() => {}), 0); return null; });
      this.contexts.set(storage, c);
    }
    return c;
  }
  private async page(storage: string) {
    const c = await this.context(storage);
    const page = await c.newPage();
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
  async wipe(storage: string) { const { page } = await this.page(storage); await page.evaluate((id: string) => (window as any).lab.wipe(id), storage); await page.close(); }
  async dispose() {
    for (const c of this.contexts.values()) await c.close().catch(() => {});
    await this.browser?.close().catch(() => {});
    await new Promise((r) => this.server ? this.server.close(r) : r(null));
  }
}
