// The start path's backup in real Chromium (INVARIANTS I51-I53). The page is the code of docs/START.en.md as it is (both
// code blocks), with an app around it (start.page.ts): IndexedDB, Web Locks, the device secret and the file are the browser's
// own; the chain, the wallet and midnight-js are fakes. A "device" is a browser profile. Buttons are clicked, the backup file
// is really downloaded, picked in the file dialog, and the code is typed.
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/start.browser.ts [--kills 10] [--log test/logs/start-browser.txt]
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const here = path.dirname(new URL(import.meta.url).pathname), args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const KILLS = Number(opt('--kills') ?? 10), LOG = opt('--log');
const T0 = Date.now(), out: string[] = [];
const log = (s: string) => { const l = `${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s ${s}`; console.log(l); out.push(l); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-start-browser-'));

// ---- the page: docs/START.en.md, both ts blocks, nothing left out
const doc = fs.readFileSync(path.join(here, '../docs/START.en.md'), 'utf8');
const [code, save] = [...doc.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]);
assert.ok(code.includes('@proof-kit/call-guard/start') && save.includes('function saveFile'), 'the two code blocks of START.en.md');
const app = JSON.stringify(path.join(here, 'start.page.ts'));
fs.writeFileSync(path.join(root, 'page.ts'), [
  `import { providers, INDEXER_GRAPHQL_URL, contractAddress, compiledContract, show, backupNotice, showCode, freshPrivateState, sendButton, cancelButton, wire } from ${app};`,
  save, code.replace("'@proof-kit/call-guard/start'", app), 'wire(cg, { vote, onBackupButton, onRestoreButton, onNewParticipantButton });',
].join('\n'));
const b = await bundle(path.join(root, 'page.ts'));

// ---- the chain: a transaction lands LAND_MS after it was handed over, or when the test says so
const GENESIS = 'ab'.repeat(32), landed = new Map<string, number>(), waiting: { id: string; secret: string }[] = [], count = new Map<string, number>(), bodies: string[] = [];
let height = 100, hold = false, submits = 0;
const land = (t: { id: string; secret: string }) => { landed.set(t.id, ++height); count.set(t.secret, (count.get(t.secret) ?? 0) + 1); };
const release = () => { hold = false; for (const t of waiting.splice(0)) land(t); };
const hash = (h: number) => (h === 1 ? 'b1'.repeat(32) : h.toString(16).padStart(64, '0'));
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x'); res.setHeader('cache-control', 'no-store'); if (body) bodies.push(body);
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>app</title><body></body><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/loader.js' || u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(u.pathname === '/page.js' ? b.js : b.loader); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/submit') { const t = JSON.parse(body); submits++; if (hold) waiting.push(t); else setTimeout(() => land(t), 300); return res.end('{}'); }
  if (u.pathname === '/graphql') {
    const { query, variables } = JSON.parse(body); res.setHeader('content-type', 'application/json');
    const at = (o: string) => { const n = /height: (\d+)/.exec(o); return n ? Number(n[1]) : height; };
    // every block field the readers ask for (src/chain/indexer.ts, vault, portable/anchor.ts), by alias
    const data: any = {};
    for (const m of query.matchAll(/(?:(\w+)\s*:\s*)?block\s*(\(offset: \{ height: \d+ \}\))?\s*\{/g)) { const h = at(m[2] ?? ''); data[m[1] ?? 'block'] = { height: h, hash: h === 0 ? GENESIS : hash(h), timestamp: h === 1 ? 1_700_000_000_000 : Date.now() }; }
    for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; }
    return res.end(JSON.stringify({ data }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://localhost:${(server.address() as any).port}/`;

// ---- devices
interface Device { name: string; dir: string; downloads: string; proc: ReturnType<typeof spawn>; ctx: any; page: any }
const procs = new Set<ReturnType<typeof spawn>>();
process.on('exit', () => { for (const p of procs) try { p.kill('SIGKILL'); } catch { /* gone */ } });
async function boot(name: string): Promise<Device> {
  const dir = path.join(root, name), downloads = path.join(root, `${name}-downloads`); fs.mkdirSync(downloads, { recursive: true });
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--disable-background-networking', '--disable-component-update', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  procs.add(proc);
  const ws = await new Promise<string>((ok, bad) => { let err = ''; proc.stderr!.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\S+)/.exec(err); if (m) ok(m[1]); }); proc.on('exit', () => bad(new Error('chromium exited: ' + err.slice(-300)))); });
  const browser = await chromium.connectOverCDP(ws), ctx = browser.contexts()[0];
  const d: Device = { name, dir, downloads, proc, ctx, page: undefined }; d.page = await open(d); return d;
}
async function open(d: Device, query = ''): Promise<any> {
  const page = await d.ctx.newPage();
  page.on('pageerror', (e: Error) => log(`   [pageerror ${d.name}] ${e.message.slice(0, 200)}`));
  const ready = new Promise<void>((r) => page.on('console', (m: any) => { if (m.text().includes('[page] ready')) r(); }));
  await page.goto(origin + query); await ready; return page;
}
async function kill(d: Device) { const gone = new Promise((r) => (d.proc.exitCode !== null || d.proc.signalCode ? r(0) : d.proc.once('exit', r))); d.proc.kill('SIGKILL'); await gone; procs.delete(d.proc); }
/** Best effort: its helper processes may outlive a SIGKILL by a moment; the whole folder goes at the end. */
const drop = (d: Device) => { try { fs.rmSync(d.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* later */ } };
const text = (p: any, id: string): Promise<string> => p.locator(`#${id}`).textContent();
const t = (p: any, f: string) => p.evaluate((f: string) => { const x = (window as any).t[f]; return typeof x === 'function' ? x() : x; }, f);
/** Presses a button and waits until its function came back. */
async function press(p: any, id: string, wait = true) { const was = await text(p, 'done'); await p.click(`#${id}`); if (wait) await p.waitForFunction((w: string) => document.getElementById('done')!.textContent !== w, was, { timeout: 60_000 }); }
const notice = (p: any, re: RegExp | null) => p.waitForFunction((s: string | null) => { const n = document.getElementById('notice')!.textContent!; return s === null ? n === '' : new RegExp(s).test(n); }, re?.source ?? null, { timeout: 20_000 });
/** The backup button: the file the browser downloaded (kept under the name the page gave it) and the code on the screen. */
async function backup(d: Device, p = d.page): Promise<{ file: string; code: string; said: string }> {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30_000 }), press(p, 'backup')]);
  const file = path.join(d.downloads, `${fs.readdirSync(d.downloads).length}-${dl.suggestedFilename()}`); await dl.saveAs(file);
  return { file, code: await text(p, 'code'), said: await text(p, 'say') };
}
/** Picks the file in the browser's file dialog, types the code, presses Restore. */
async function restore(p: any, file: string, code: string, wait = true) {
  const dialog = p.waitForEvent('filechooser'); await p.click('#file'); await (await dialog).setFiles(file);
  await p.fill('#typed', ''); await p.type('#typed', code); await press(p, 'restore', wait);
  return wait ? text(p, 'say') : '';
}
const MISSING = /restore your backup file first; join as new only if/, NONE_YET = /There is no backup file/, STALE = /does not hold all/, RESTORED = /^The backup is restored on this device/;
const chainOf = () => [...count.values()].join('+') || '0';
let passed = 0; const ok = (s: string) => { passed++; log(`ok ${s}`); };

try {
  // 1. a new participant; the notice; one code
  const A = await boot('A');
  assert.match(await text(A.page, 'say'), MISSING); assert.equal(await text(A.page, 'notice'), '');
  assert.equal(await A.page.locator('#vote').isDisabled(), true, 'not joined: the button is off, and the sentence says why'); assert.equal(submits, 0);
  await press(A.page, 'new'); assert.match(await text(A.page, 'say'), /^You have joined/); await notice(A.page, NONE_YET);
  await press(A.page, 'vote'); assert.equal(await t(A.page, 'votes'), '1'); await notice(A.page, NONE_YET);
  const f1 = await backup(A); await notice(A.page, null);
  assert.match(f1.said, /^A backup file for the wallet account connected now was made\. Save the file, and write the recovery code down/); assert.match(f1.code, /^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/); assert.match(path.basename(f1.file), /^0-my-dapp-[0-9A-HJKMNP-TV-Z]{4}-\d{4}-\d\d-\d\d-\d{4}\.cgbackup$/);
  await press(A.page, 'vote'); await notice(A.page, STALE);
  await A.page.close(); A.page = await open(A); await notice(A.page, STALE); // kept across a reload, as is the code
  const f2 = await backup(A); await notice(A.page, null); assert.equal(f2.code, f1.code);
  ok(`1 new participant: "no backup file yet" until the first file (${fs.statSync(f1.file).size} bytes, really downloaded), "does not hold all" after the next vote, also after a reload; the second file has the same code`);

  // 2. the other device: typo, wrong file, another code, then the right ones, typed carelessly
  const B = await boot('B'); assert.match(await text(B.page, 'say'), MISSING);
  const wrongFile = path.join(root, 'holiday.jpg'); fs.writeFileSync(wrongFile, Buffer.alloc(200_000, 7));
  assert.match(await restore(B.page, wrongFile, f2.code), /^This is not a backup file/);
  const swap = f2.code[0] === 'A' ? 'B' : 'A';
  assert.match(await restore(B.page, f2.file, swap + f2.code.slice(1)), /typing mistake/); assert.equal(await t(B.page, 'votes'), 'none');
  const careless = f2.code.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l');
  assert.match(await restore(B.page, f2.file, careless), RESTORED); assert.equal(await t(B.page, 'votes'), '2'); await notice(B.page, null);
  await press(B.page, 'vote'); assert.equal(await t(B.page, 'votes'), '3'); assert.equal(chainOf(), '3', 'one participant on the chain, three votes'); await notice(B.page, STALE);
  const fB = await backup(B); assert.equal(fB.code, f2.code, 'the new device goes on with the same code'); const label = (x: string) => /my-dapp-(.{4})-/.exec(path.basename(x))![1]; assert.equal(label(fB.file), label(f2.file), 'the same four characters for the same code');
  ok('2 another device: a picture and a mistyped code are told apart, nothing is written; restored with the code typed in lower case with spaces, o and l; the next vote counts for the same person; its own file has the same code');

  // 3. the same file on the device it came from; the newer file; an older one; then both devices are used
  assert.match(await restore(A.page, f2.file, f2.code), /work together/); assert.equal(await t(A.page, 'votes'), '2');
  assert.match(await restore(A.page, fB.file, fB.code), RESTORED); assert.equal(await t(A.page, 'votes'), '3');
  assert.match(await restore(A.page, f1.file, f1.code), /newer than the backup file/); assert.equal(await t(A.page, 'votes'), '3');
  await press(A.page, 'vote'); await press(B.page, 'vote'); await press(B.page, 'vote');
  const fB2 = await backup(B); assert.match(await restore(A.page, fB2.file, fB2.code), /separate ways, so it was not overwritten/);
  assert.deepEqual([await t(A.page, 'votes'), await t(B.page, 'votes'), chainOf()], ['4', '5', '6']);
  ok('3 back on the first device: its own file "work together", the newer one is taken over, an older one changes nothing; after both devices were used, the data parted and neither is overwritten');

  // 4. the middle of a call: handed over, not in a block, backed up, the device is gone; it lands; another device finishes it
  const C = await boot('C'); const mark = count.size; await press(C.page, 'new'); await press(C.page, 'vote');
  hold = true; const n = submits; await press(C.page, 'vote', false); while (submits === n) await sleep(20); await sleep(200);
  const fC = await backup(C); assert.match(fC.said, /^A backup file for the wallet account connected now was made/);
  await kill(C); release(); await sleep(100);
  const D = await boot('D'); assert.match(await restore(D.page, fC.file, fC.code), RESTORED);
  await D.page.waitForFunction(async () => (await (window as any).t.votes()) === '2', undefined, { timeout: 30_000 });
  const mine = () => [...count.values()][mark]; assert.equal(mine(), 2);
  await press(D.page, 'vote'); assert.match(await text(D.page, 'say'), /^The request you made before is already done/); assert.deepEqual([await t(D.page, 'votes'), mine()], ['2', 2], 'nobody had heard of that vote: held once (I50)');
  await press(D.page, 'vote'); assert.deepEqual([await t(D.page, 'votes'), mine()], ['3', 3]); assert.equal(await t(D.page, 'pending'), 0);
  ok('4 a file made while a vote was on its way, then SIGKILL of that browser: the other device saves the vote once it is in a block; the first press there is held once ("already done"), the second one goes');

  // 5. two tabs
  { const p2 = await open(D); hold = true; const m = submits, was = await text(D.page, 'done'); await press(D.page, 'vote', false); while (submits === m) await sleep(20);
    assert.match(await restore(p2, fC.file, fC.code), /not finished yet/); release();
    await D.page.waitForFunction((w: string) => document.getElementById('done')!.textContent !== w, was, { timeout: 60_000 }); assert.equal(await t(D.page, 'votes'), '4');
    assert.match(await restore(p2, fC.file, fC.code), /newer than the backup file/);
    const [x, y] = [await backup(D), await backup(D, p2)]; assert.equal(x.code, y.code); assert.equal(await t(p2, 'votes'), '4'); await p2.close();
    ok('5 two tabs: no restore while the other tab sends (told to wait), then the older file changes nothing; both tabs show the same code'); }

  // 6. SIGKILL of the browser in a restore, and in a backup
  { const len = await (async () => { const E = await boot('E'); const s = performance.now(); await restore(E.page, fC.file, fC.code); const ms = performance.now() - s; await kill(E); drop(E); return ms; })();
    const seen = { before: 0, cut: 0, whole: 0 };
    for (let i = 0; i < KILLS; i++) {
      const name = `K${i}`; let K = await boot(name); await restore(K.page, fC.file, fC.code, false); await sleep((len * (i + 0.5)) / KILLS); await kill(K);
      K = await boot(name); const said = await text(K.page, 'say'), v = await t(K.page, 'votes');
      if (v === 'none') { if (MISSING.test(said)) seen.before++; else { assert.match(said, /^The restore did not finish/); seen.cut++; } } else { assert.equal(v, '2'); seen.whole++; }
      const again = await restore(K.page, fC.file, fC.code); assert.ok(RESTORED.test(again) || /work together|newer than the backup file/.test(again), again); // newer: the vote in the file was settled meanwhile
      assert.equal(await t(K.page, 'votes'), '2');
      await notice(K.page, null); await kill(K); drop(K);
    }
    ok(`6 SIGKILL ${KILLS} times within a restore (${Math.round(len)} ms): reopened, nothing was there yet ${seen.before}, told that the restore did not finish ${seen.cut}, already whole ${seen.whole}; the same file once more ends it every time`);
    let F = await boot('F'); await press(F.page, 'new'); await press(F.page, 'vote'); let codeF = '';
    for (let i = 0; i < Math.ceil(KILLS / 2); i++) {
      F.page.on('download', (dl: any) => { dl.saveAs(path.join(F.downloads, `${i}-${dl.suggestedFilename()}`)).catch(() => {}); }); await press(F.page, 'backup', false); await sleep(100 + i * 400); const shown = await text(F.page, 'code'); if (shown) { if (codeF) assert.equal(shown, codeF); codeF = shown; } await kill(F);
      F = await boot('F'); assert.equal(await t(F.page, 'votes'), '1');
    }
    const last = await backup(F); if (codeF) assert.equal(last.code, codeF, 'a code that was once on the screen stays the code');
    const files = fs.readdirSync(F.downloads).filter((x) => x.includes('.cgbackup')); await kill(F);
    const G = await boot('G'); for (const f of files) assert.match(await restore(G.page, path.join(F.downloads, f), last.code), /restored on this device|work together/); await kill(G);
    ok(`   and ${Math.ceil(KILLS / 2)} times within a backup: the data stays, a code once shown stays the code, all ${files.length} downloaded files open with it`); }

  // 7. another account; then: is the code anywhere it should not be?
  { const q = await open(A, `?account=${'d1'.repeat(32)}`); assert.match(await restore(q, fB.file, fB.code), /belongs to another wallet account/); await q.close(); }
  await A.page.close(); await B.page.close(); await sleep(500); await kill(A); await kill(B); await kill(D);
  const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.isFile() ? [path.join(dir, e.name)] : []));
  const has = (buf: Buffer, s: string) => buf.includes(s) || buf.includes(Buffer.from(s, 'utf16le'));
  const plain = (c: string) => [c, c.replaceAll('-', ''), c.toLowerCase(), c.toLowerCase().replaceAll('-', ' '), careless], codes = [...plain(f1.code), ...plain(fC.code)];
  const files = [A, B, D].flatMap((d) => [...walk(d.dir), ...walk(d.downloads)]), hits = files.filter((f) => { const buf = fs.readFileSync(f); return codes.some((c) => has(buf, c)); });
  const control = files.filter((f) => has(fs.readFileSync(f), 'my-dapp-call-guard')).length; assert.ok(control > 0, 'the scan reads the stores (their names are in them)');
  assert.deepEqual(hits.map((f) => path.relative(root, f)), [], 'files with a recovery code in plaintext');
  assert.ok(!bodies.some((x) => codes.some((c) => x.includes(c))), 'nothing the pages sent has a code in it');
  ok(`7 another account's file is refused; the codes are in plaintext in none of ${files.length} files of three profiles and their downloads (control: ${control} files name the store) and in none of ${bodies.length} requests`);
  log(`start browser: ${passed} ok (Chromium ${(chromium.executablePath() as string).match(/chromium[^/]*/)?.[0]}, chain and wallet fake)`);
} finally {
  for (const p of procs) p.kill('SIGKILL');
  server.close(); await sleep(200);
  if (!process.env.KEEP) try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temp */ }
  if (LOG) { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.writeFileSync(LOG, `$ node test/start.browser.ts --kills ${KILLS} --log ${LOG}\n${out.join('\n')}\n`); }
}
process.exit(0);
