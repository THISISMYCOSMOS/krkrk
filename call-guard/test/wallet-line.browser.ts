// The wallet's line (INVARIANTS I171) over the locks of a real browser, between tabs: the unit test has a table of its own (vault/locks.ts), and
// query() and steal are what the browser makes of them. A window has 600 ms here.
//   node test/wallet-line.browser.ts [--rounds 5]
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');
const i = process.argv.indexOf('--rounds'), ROUNDS = i > 0 ? Number(process.argv[i + 1]) : 5, HOLD = 600, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const b = await bundle(path.join(path.dirname(new URL(import.meta.url).pathname), 'wallet-line.page.ts'));
const server = http.createServer((req, res) => { const js = req.url!.endsWith('.js'); res.setHeader('content-type', js ? 'text/javascript' : 'text/html'); res.end(js ? b.js : `<!doctype html><script>globalThis.waitMs = Number(new URLSearchParams(location.search).get('w')) || undefined</script><script type="module" src="/page.js"></script>`); });
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const origin = `http://localhost:${(server.address() as any).port}/`, browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const ages: number[] = [];
  for (let round = 1; round <= ROUNDS; round++) {
    const ctx = await browser.newContext(), said: { at: number; name: string; what: string }[] = []; await ctx.exposeFunction('tell', (name: string, what: string) => { said.push({ at: performance.now(), name, what }); });
    const tab = async (w = 0) => { const p = await ctx.newPage(); await p.goto(`${origin}?w=${w}`); await p.waitForFunction('globalThis.ready'); return p; }, when = (name: string, what: string) => said.find((x) => x.name === name && x.what === what)?.at, until = async (name: string, what: string, ms = 6_000) => { for (const end = performance.now() + ms; performance.now() < end;) { if (when(name, what) !== undefined) return when(name, what)!; await sleep(5); } assert.fail(`${name} ${what}: never; ${JSON.stringify(said)}`); };
    const press = (p: any, name: string, ms: number | null) => p.evaluate(([n, m]: any) => (globalThis as any).press(n, m), [name, ms]);
    // nobody answers A; B gets its turn when A's time is up, A hears it, and B is answered. C, whose own time to wait is short, does not take B's window
    const [a, c, d] = [await tab(), await tab(), await tab(100)]; await press(a, 'A', null); await until('A', 'asked'); await press(c, 'B', 400); await press(d, 'C', 50);
    await until('B', 'answered'); await until('C', 'answered'); const [A, B, C] = ['A', 'B', 'C'].map((x) => when(x, 'asked')!); await until('A', 'passed');
    const order = B < C ? [A, B, C] : [A, C, B]; assert.ok(order[1] - order[0] >= HOLD - 60, `A had its time: ${order[1] - order[0]}`); assert.ok(order[2] - order[1] >= (B < C ? 400 : 50) - 30, `the next one was answered first: ${order[2] - order[1]}`); ages.push(Math.round(order[1] - order[0])); assert.ok(when('B', 'waits') && when('C', 'waits')); assert.equal(said.filter((x) => x.what === 'passed').length, 1);
    // a tab that is closed with its window open lets go at once
    await press(c, 'D', null); await until('D', 'asked'); await press(d, 'E', 1); await sleep(100); assert.equal(when('E', 'asked'), undefined); const t = performance.now(); await c.close(); assert.ok(await until('E', 'answered') - t < HOLD - 150, 'at once'); await ctx.close();
  }
  console.log(`ok I171 in Chromium ${browser.version()}, three tabs, ${ROUNDS} rounds: one window at a time; a window nobody answers has its ${HOLD} ms (${ages.join(', ')}), and its tab hears that it was passed; a request that has waited its time takes no younger window; a closed tab lets go at once`);
} finally { await browser.close(); server.close(); }
process.exit(0);
