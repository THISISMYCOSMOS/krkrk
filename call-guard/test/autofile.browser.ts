// I90, I290, I292, I294 in a real Chromium, with the browser's own pieces: a FileSystemDirectoryHandle kept in IndexedDB across a reload, the
// createWritable() of its files, Web Locks, WebCrypto at full key-derivation cost. The window for a folder cannot be answered by a script: the
// page answers it with a folder of the origin's own file system (test/powercut.page.ts). So the window and the permission the
// browser asks for are not tested here. Two devices and a program between them: test/backup-first.browser.ts --part folder.
//   PLAYWRIGHT_PATH=... node test/autofile.browser.ts
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');
const b = await bundle(path.join(path.dirname(new URL(import.meta.url).pathname), 'powercut.page.ts'));
const landed = new Map<string, number>(); let height = 100;
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x'); res.setHeader('cache-control', 'no-store');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>app</title><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/loader.js' || u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(u.pathname === '/page.js' ? b.js : b.loader); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/submit') { landed.set(JSON.parse(body).id, ++height); return res.end('{}'); }
  if (u.pathname === '/graphql') {
    const { query, variables } = JSON.parse(body), data: any = {}; res.setHeader('content-type', 'application/json');
    for (const m of query.matchAll(/(?:(\w+)\s*:\s*)?block\s*(\(offset: \{ height: \d+ \}\))?\s*\{/g)) { const n = /height: (\d+)/.exec(m[2] ?? ''), h = n ? Number(n[1]) : height; data[m[1] ?? 'block'] = { height: h, hash: h.toString(16).padStart(64, 'a'), timestamp: h === 1 ? 1_700_000_000_000 : Date.now() }; }
    for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; }
    return res.end(JSON.stringify({ data }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const origin = `http://localhost:${(server.address() as any).port}/`;
const browser = await chromium.launch(); const run = (p: any, f: string, ...a: unknown[]) => p.evaluate(([f, a]: [string, unknown[]]) => (window as any).t[f](...a), [f, a]);
const open = async (ctx: any, q = '?folder') => { const p = await ctx.newPage(); const errors: string[] = []; p.on('pageerror', (e: Error) => errors.push(e.message)); await p.goto(origin + q); await p.waitForFunction(() => (window as any).t?.ready, undefined, { timeout: 30_000 }).catch((e: Error) => { throw new Error(`${e.message} ${errors.join(' | ')}`); }); return p; };
const until = async (f: () => Promise<boolean>, what: string) => { for (let i = 0; i < 100; i++) { if (await f()) return; await new Promise((r) => setTimeout(r, 100)); } throw new Error(`not in 10 s: ${what}`); };
try {
  const one = await browser.newContext(); let p = await open(one);
  await run(p, 'begin'); const k = await run(p, 'keep'); assert.ok(k.ok, k.advice); assert.equal(await run(p, 'auto'), 'on');
  assert.equal(await run(p, 'vote', 0), true); await new Promise((r) => setTimeout(r, 1_000)); /* (that the page had the answer is noted a moment later: closed before that, the same vote is held once, I50) */ await p.close(); p = await open(one); assert.equal(await run(p, 'auto'), 'on', 'after a reload, without a press');
  const before = (await run(p, 'inFile')) as string; for (let i = 0; i < 5; i++) assert.equal(await run(p, 'vote', i), true);
  await until(async () => (await run(p, 'notices')).at(-1) == null, 'no notice left');
  const seen = await run(p, 'seen'), file = await run(p, 'inFile'); assert.notEqual(file, before);
  const plain = await open(await browser.newContext(), ''); await run(plain, 'begin'); for (let i = 0; i < 5; i++) await run(plain, 'vote', i);
  const mid = (x: any[]) => x.map((s) => s.ms).sort((a, b) => a - b)[2];
  console.log(`ok in Chromium: on after a reload; press to hand-over, median of 5: ${mid(seen)} ms with the folder, ${mid(await run(plain, 'seen'))} ms without (no proof in either)`);
  const [[name], ...more] = await run(p, 'files'); assert.deepEqual(more, [], 'one file, written over and over'); assert.match(name, /^cut-\w{4}-\w{12}-\w{8}\.cgbackup$/);
  const two = await open(await browser.newContext(), ''); assert.equal(await run(two, 'auto'), 'off');
  assert.equal(await run(two, 'restore', file, k.code), 'restored'); assert.equal((await run(two, 'held')).votes, 6);
  const three = await open(await browser.newContext()); assert.equal(await run(three, 'auto'), 'off'); assert.equal(await run(three, 'restore', null, k.code), 'backup-not-found');
  await run(three, 'write', name, file); assert.equal(await run(three, 'restore', null, k.code), 'restored'); assert.equal((await run(three, 'held')).votes, 6); assert.equal(await run(three, 'auto'), 'on');
  console.log('ok a browser with nothing in it restores all 6 votes with the code: from the file, and from the folder that was picked');
  await run(p, 'write', name, 'of another device'); await run(p, 'vote', 9); await until(async () => (await run(p, 'files')).length === 2, 'a file of another name'); const now = new Map((await run(p, 'files')).map((x: any) => [x[0], x[1]])); assert.equal(now.get(name), 'of another device'); now.delete(name);
  const four = await open(await browser.newContext(), ''); assert.equal(await run(four, 'restore', [...now.values()][0], k.code), 'restored'); assert.equal((await run(four, 'held')).votes, 7);
  console.log('ok what someone else put in the place of its file is left alone, and everything is in a file of another name');
  await run(p, 'gone'); assert.equal(await run(p, 'auto'), 'lost'); assert.ok((await run(p, 'keep')).ok); assert.equal(await run(p, 'auto'), 'on'); const [, again] = (await run(p, 'files'))[0];
  const five = await open(await browser.newContext(), ''); assert.equal(await run(five, 'restore', again, k.code), 'restored'); assert.equal((await run(five, 'held')).votes, 7);
  console.log('ok the folder was deleted: said, and after one press everything is in the new one');
} finally { await browser.close(); server.close(); }
