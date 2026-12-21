// Shared by the C11 Playwright scenarios (screens.ts = U2, vote.ts = U3, demo.ts = U4): builds the playground, serves
// it on localhost, opens Chromium contexts in which every request that is not to this server is refused and counted
// (the page must open and run with no network), and writes a log under test/logs/.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { buildAll } from '../../../playground/build.ts';
import { serve } from '../../../playground/serve.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
export const LOGS = path.join(here, '../../logs');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

export async function harness(name: string, pages?: string[]) {
  const T0 = Date.now();
  const lines: string[] = [];
  let failed = 0, passed = 0;
  const log = (s: string) => { const l = `${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s ${s}`; console.log(l); lines.push(l); };
  const check = (ok: boolean, msg: string) => { log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (ok) passed++; else failed++; return ok; };
  if (!process.env.NO_BUILD) await buildAll(pages);
  const server = await serve();
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const outside: string[] = [];
  const pageErrors: string[] = [];
  async function context() {
    const ctx = await browser.newContext({ deviceScaleFactor: 2, viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    await ctx.route('**/*', (route: any) => {
      const u = new URL(route.request().url());
      if (u.origin === server.url || u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
      outside.push(u.href); return route.abort();
    });
    return ctx;
  }
  async function open(ctx: any, page: string, query = '') {
    const p = await ctx.newPage();
    p.on('pageerror', (e: Error) => { pageErrors.push(e.message); log(`   [pageerror] ${e.message.slice(0, 200)}`); });
    p.on('console', (m: any) => { if (m.type() === 'error') log(`   [console.error] ${m.text().slice(0, 200)}`); });
    const ready = p.waitForEvent('console', { predicate: (m: any) => /\[(demo|vote|vanilla)\] ready/.test(m.text()), timeout: 60_000 });
    await p.goto(`${server.url}/${page}/${query}`);
    await ready;
    return p;
  }
  async function finish(extra: string[] = []) {
    check(outside.length === 0, `no request left localhost (${outside.length} refused${outside.length ? ': ' + outside.slice(0, 3).join(', ') : ''})`);
    check(pageErrors.length === 0, `no uncaught page error (${pageErrors.length})`);
    log(`${failed ? 'FAILED' : 'OK'}: ${passed} passed, ${failed} failed`);
    fs.mkdirSync(LOGS, { recursive: true });
    fs.writeFileSync(path.join(LOGS, `ui-${name}.txt`), [...extra, ...lines].join('\n') + '\n');
    await browser.close(); await server.close();
    process.exit(failed ? 1 : 0);
  }
  return { log, check, context, open, finish, server, browser };
}

/** Wait until fn() (run in the page) is truthy; returns its value. */
export async function until<T>(page: any, fn: string, timeout = 20_000): Promise<T> {
  const h = await page.waitForFunction(fn, undefined, { timeout, polling: 100 });
  return h.jsonValue();
}
/** The right side's banner state, e.g. 'pending' (data-state on the StatusBanner of the device's own key). */
export const bannerState = (page: any) => page.locator('[data-side="right"] > .cg-status').getAttribute('data-state');
export async function waitBanner(page: any, state: string, timeout = 20_000) {
  try { await page.waitForSelector(`[data-side="right"] > .cg-status[data-state="${state}"]`, { timeout }); }
  catch (e) {
    const now = await page.locator('[data-side="right"] > .cg-status').getAttribute('data-copy').catch(() => '?');
    throw new Error(`banner never became ${state} (now ${now})`);
  }
}
