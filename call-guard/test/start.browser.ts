// The start path's backup in real Chromium (INVARIANTS I51-I53, I161-I166). The page is the code of docs/START.en.md as it is (both
// code blocks), with an app around it (start.page.ts): IndexedDB, Web Locks, the device secret and the file are the browser's
// own; the chain, the wallet and midnight-js are fakes. A "device" is a browser profile. Buttons are clicked, the backup file
// is really downloaded, picked in the file dialog, and the code is typed. The backup comes first there: a browser without a file
// window and an app without a store (a file by hand), then the store of examples/backup-store.mjs with the client of
// docs/BACKUP-STORE.en.md, then a file the browser writes by itself. Times and kills of those two: test/backup-first.browser.ts.
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/start.browser.ts [--kills 10] [--log test/logs/start-browser.txt]
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
import { openBox } from '../portable/index.ts';
import { bech32m } from './spelling.fixture.ts';
import { backupStore } from '../examples/backup-store.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const here = path.dirname(new URL(import.meta.url).pathname), args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const KILLS = Number(opt('--kills') ?? 10), LOG = opt('--log');
const T0 = Date.now(), out: string[] = [];
const log = (s: string) => { const l = `${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s ${s}`; console.log(l); out.push(l); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** I169: a second after a vote was told, its envelope is written once more without it. On another device before that, the next press is held once ("already done"). */
const told = async (text: () => string | Promise<string>, code: string) => { for (let i = 0; (await openBox(await text(), code)).payload.journal.length; i++) { assert.ok(i < 40, 'the told vote never left the envelope'); await sleep(200); } };
const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-start-browser-'));

// ---- the page: docs/START.en.md, both ts blocks, nothing left out
const doc = fs.readFileSync(path.join(here, '../docs/START.en.md'), 'utf8');
const [code, save] = [...doc.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]);
assert.ok(code.includes('@proof-kit/call-guard/start') && save.includes('function saveFile'), 'the two code blocks of START.en.md');
const app = JSON.stringify(path.join(here, 'start.page.ts'));
const shelf = path.join(root, 'shelf'), store = backupStore({ dir: shelf, perMinute: 10_000 }); await new Promise<void>((r) => store.listen(0, '127.0.0.1', () => r()));
const client = /```ts\n([\s\S]*?)```/.exec(fs.readFileSync(path.join(here, '../docs/BACKUP-STORE.en.md'), 'utf8'))![1].split('\n').filter((l) => !l.startsWith('import ') && !l.startsWith('const cg ')).join('\n').replace('`/backup/', `\`http://localhost:${(store.address() as any).port}/backup/`);
assert.ok(client.includes('localhost') && client.includes('const backupStore'), 'the client of BACKUP-STORE.en.md');
fs.writeFileSync(path.join(root, 'page.ts'), [
  `import { providers, wallet, INDEXER_GRAPHQL_URL, contractAddress, compiledContract, refresh, show, backupNotice, codeBox, freshPrivateState, sendButton, cancelButton, wire } from ${app};`,
  "import type { BackupStore } from '../start/index.ts';", client, '(globalThis as any).backupStore = backupStore;',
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
interface Device { name: string; query: string; /** What the person wrote down. */ code: string; asked: string[]; dir: string; downloads: string; proc: ReturnType<typeof spawn>; ctx: any; page: any }
const procs = new Set<ReturnType<typeof spawn>>();
process.on('exit', () => { for (const p of procs) try { p.kill('SIGKILL'); } catch { /* gone */ } });
async function boot(name: string, query = ''): Promise<Device> {
  const dir = path.join(root, name), downloads = path.join(root, `${name}-downloads`); fs.mkdirSync(downloads, { recursive: true });
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${dir}`, '--remote-debugging-port=0', '--disable-background-networking', '--disable-component-update', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  procs.add(proc);
  const ws = await new Promise<string>((ok, bad) => { let err = ''; proc.stderr!.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\S+)/.exec(err); if (m) ok(m[1]); }); proc.on('exit', () => bad(new Error('chromium exited: ' + err.slice(-300)))); });
  const browser = await chromium.connectOverCDP(ws), ctx = browser.contexts()[0];
  const d: Device = { name, query, code: '', asked: [], dir, downloads, proc, ctx, page: undefined }; d.page = await open(d); return d;
}
/** Which part a question asks for: 1 to 6. */
const partOf = (q: string) => ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'].findIndex((w) => q.includes(` ${w} `)) + 1;
async function open(d: Device, query = d.query): Promise<any> {
  const page = await d.ctx.newPage();
  page.on('dialog', (x: any) => { d.asked.push(x.message()); x.accept(d.code.split('-')[partOf(x.message()) - 1] ?? '').catch(() => {}); });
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
/** The code box: what it says and shows, kept as the person's note, then "I wrote it down". */
async function note(d: Device, p = d.page): Promise<string> {
  await p.waitForSelector('#codeBox:not([hidden])', { timeout: 30_000 }); d.code = await text(p, 'code'); const said = await p.locator('#codeBox p').textContent(); await p.click('#wrote'); return said;
}
/** The backup button: the file the browser downloaded (kept under the name the page gave it), what was said, and what the code box said if it came. */
async function backup(d: Device, p = d.page): Promise<{ file: string; code: string; said: string; box: string }> {
  const was = await text(p, 'done'), dl = p.waitForEvent('download', { timeout: 30_000 }); await p.click('#backup');
  await p.waitForFunction((w: string) => document.getElementById('done')!.textContent !== w || !document.getElementById('codeBox')!.hidden, was, { timeout: 60_000 });
  const box = await p.locator('#codeBox').isVisible() ? await note(d, p) : ''; await p.waitForFunction((w: string) => document.getElementById('done')!.textContent !== w, was, { timeout: 60_000 });
  const x = await dl, file = path.join(d.downloads, `${fs.readdirSync(d.downloads).length}-${x.suggestedFilename()}`); await x.saveAs(file);
  return { file, code: d.code, said: await text(p, 'say'), box };
}
/** Picks the file in the browser's file dialog (none: from the app's store), types the code, presses Restore. */
async function restore(p: any, file: string | null, code: string, wait = true) {
  if (file) { const dialog = p.waitForEvent('filechooser'); await p.click('#file'); await (await dialog).setFiles(file); }
  await p.fill('#typed', ''); await p.type('#typed', code); await press(p, 'restore', wait);
  return wait ? text(p, 'say') : '';
}
const MISSING = /restore your backup first, with the file or the recovery code; join as new only if/, NONE_YET = /There is no backup file/, FIRST = /^This request has not been sent yet\. Please (first check that you wrote the recovery code down|set up a backup first)/, STALE = /does not hold all/, RESTORED = /^The backup is restored on this device/;
/** I273: the first vote after a file that was saved by hand is held once, before the wallet: this device does not know what was done after it. */
const heldOnce = async (p: any) => { const n = submits; await press(p, 'vote'); assert.match(await text(p, 'say'), /comes from a backup made on .* press again\. You will not be asked again after that\.$/); assert.equal(submits, n, 'nothing sent before the answer'); };
const chainOf = () => [...count.values()].join('+') || '0';
/** I206: that a result was told is written down a moment after the page has it; a page closed before that starts the next one with the request as cut off. */
const written = () => sleep(1_000);
let passed = 0; const ok = (s: string) => { passed++; log(`ok ${s}`); };

try {
  // 1. a new participant; the notice; one code
  const A = await boot('A');
  assert.match(await text(A.page, 'say'), MISSING); assert.equal(await text(A.page, 'notice'), '');
  assert.equal(await A.page.locator('#vote').isDisabled(), true, 'not joined: the button is off, and the sentence says why'); assert.equal(submits, 0);
  await press(A.page, 'new'); assert.match(await text(A.page, 'say'), /^You have joined/); await notice(A.page, NONE_YET);
  await press(A.page, 'vote'); assert.match(await text(A.page, 'say'), FIRST); assert.equal(submits, 0, 'the backup comes first'); assert.equal(await t(A.page, 'votes'), '0');
  await A.page.waitForSelector('#beside:not([hidden])'); // the button beside the sentence is the backup button
  const dl1 = A.page.waitForEvent('download'), was1 = await text(A.page, 'done'); await A.page.click('#beside'); const box1 = await note(A); await A.page.waitForFunction((w: string) => document.getElementById('done')!.textContent !== w, was1);
  assert.match(box1, /write.*recovery code/i); assert.match(A.code, /^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/); assert.equal(A.asked.length, 1); assert.ok(partOf(A.asked[0]) > 0, A.asked[0]); assert.equal(await text(A.page, 'code'), '', 'not on the screen any more');
  assert.match(path.basename((await dl1).suggestedFilename()), /^my-dapp-[0-9A-HJKMNP-TV-Z]{4}-\d{4}-\d\d-\d\d-\d{4}\.cgbackup$/);
  await press(A.page, 'vote'); assert.equal(await text(A.page, 'say'), 'Done.'); assert.equal(await t(A.page, 'votes'), '1'); await notice(A.page, STALE);
  const f1 = await backup(A); await notice(A.page, null); assert.match(f1.box, /^This is the recovery code of this account\. It has not changed/, 'who forgot it sees it again here'); assert.equal(A.asked.length, 1, 'and is not asked for it again'); assert.equal(await text(A.page, 'code'), '', 'not on the screen any more'); assert.match(f1.said, /^A new backup file for the wallet account connected now was made\..* wrote down before/);
  await press(A.page, 'vote'); await notice(A.page, STALE); await written();
  await A.page.close(); A.page = await open(A); await notice(A.page, STALE); // kept across a reload, as is the code
  const f2 = await backup(A); await notice(A.page, null); assert.equal(f2.code, f1.code);
  ok(`1 new participant: the first vote is not sent; the button beside the sentence saves a file (${fs.statSync(f1.file).size} bytes, really downloaded), shows the code, hides it, asks for one part of it; then the vote goes. "does not hold all" after each vote until the next file, also after a reload`);

  // 2. the other device: typo, wrong file, another code, then the right ones, typed carelessly
  const B = await boot('B'); assert.match(await text(B.page, 'say'), MISSING);
  const wrongFile = path.join(root, 'holiday.jpg'); fs.writeFileSync(wrongFile, Buffer.alloc(200_000, 7));
  assert.match(await restore(B.page, wrongFile, f2.code), /^This is not a backup file/);
  const swap = f2.code[0] === 'A' ? 'B' : 'A';
  assert.match(await restore(B.page, f2.file, swap + f2.code.slice(1)), /typing mistake/); assert.equal(await t(B.page, 'votes'), 'none');
  const careless = f2.code.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l');
  assert.match(await restore(B.page, f2.file, careless), RESTORED); assert.equal(await t(B.page, 'votes'), '2'); await notice(B.page, null);
  await heldOnce(B.page); await press(B.page, 'vote'); assert.equal(await t(B.page, 'votes'), '3'); assert.equal(chainOf(), '3', 'one participant on the chain, three votes'); await notice(B.page, STALE);
  await written(); B.code = f2.code; const fB = await backup(B); assert.match(fB.box, /It has not changed/); assert.equal(B.asked.length, 0, 'the code was typed here: nobody is asked for it again'); const label = (x: string) => /my-dapp-(.{4})-/.exec(path.basename(x))![1]; assert.equal(label(fB.file), label(f2.file), 'the same four characters for the same code');
  ok('2 another device: a picture and a mistyped code are told apart, nothing is written; restored with the code typed in lower case with spaces, o and l; the next vote counts for the same person; its own file has the same code');

  // 3. the same file on the device it came from; the newer file; an older one; then both devices are used
  assert.match(await restore(A.page, f2.file, f2.code), /work together/); assert.equal(await t(A.page, 'votes'), '2');
  assert.match(await restore(A.page, fB.file, fB.code), RESTORED); assert.equal(await t(A.page, 'votes'), '3');
  assert.match(await restore(A.page, f1.file, f1.code), /newer than the backup file/); assert.equal(await t(A.page, 'votes'), '3');
  await heldOnce(A.page); await press(A.page, 'vote'); await press(B.page, 'vote'); await press(B.page, 'vote');
  const fB2 = await backup(B); assert.match(await restore(A.page, fB2.file, fB2.code), /separate ways, so it was not overwritten/);
  assert.deepEqual([await t(A.page, 'votes'), await t(B.page, 'votes'), chainOf()], ['4', '5', '6']);
  ok('3 back on the first device: its own file "work together", the newer one is taken over, an older one changes nothing; after both devices were used, the data parted and neither is overwritten');

  // 3b. I306: two tabs. The first one's request waits for its block, the second is opened: its button is off. The block comes: both buttons are back
  const T = await boot('T'); await press(T.page, 'new'); await backup(T); await press(T.page, 'vote'); await written();
  hold = true; const nT = submits, wasT = await text(T.page, 'done'); await press(T.page, 'vote', false); while (submits === nT) await sleep(20);
  const T2 = await open(T), offT = (p: any) => p.locator('#vote').isDisabled(); for (let i = 0; !await offT(T2); i++) { assert.ok(i < 100, 'the button of the second tab is off while the first one waits'); await sleep(50); }
  release(); await T.page.waitForFunction((w: string) => document.getElementById('done')!.textContent !== w, wasT, { timeout: 30_000 }); assert.equal(await text(T.page, 'say'), 'Done.'); const tT = Date.now(); while (await offT(T2)) { assert.ok(Date.now() - tT < 5_000, 'the second tab still has its button off 5 s after the first one said "Done."'); await sleep(20); }
  const msT = Date.now() - tT; assert.equal(await t(T2, 'votes'), '2'); await press(T2, 'vote'); assert.equal(await text(T2, 'say'), 'Done.'); assert.equal(await t(T2, 'votes'), '3'); await kill(T); drop(T);
  ok(`3b two tabs: the second one's button is back ${msT} ms after the first one said "Done.", and its own request goes`);

  // 4. the middle of a call: handed over, not in a block, backed up, the device is gone; it lands; another device finishes it
  const C = await boot('C'); const mark = count.size; await press(C.page, 'new'); await backup(C); await press(C.page, 'vote');
  hold = true; const n = submits; await press(C.page, 'vote', false); while (submits === n) await sleep(20); await sleep(200);
  const fC = await backup(C); assert.match(fC.said, /^A new backup file for the wallet account connected now was made/);
  await kill(C); release(); await sleep(100);
  const D = await boot('D'); assert.match(await restore(D.page, fC.file, fC.code), RESTORED);
  D.code = fC.code; await D.page.waitForFunction(async () => (await (window as any).t.votes()) === '2', undefined, { timeout: 30_000 });
  const mine = () => [...count.values()][mark]; assert.equal(mine(), 2);
  await press(D.page, 'vote'); assert.match(await text(D.page, 'say'), /^The request you made before is already done/); assert.deepEqual([await t(D.page, 'votes'), mine()], ['2', 2], 'nobody had heard of that vote: held once (I50)');
  await heldOnce(D.page);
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
    let F = await boot('F'); await press(F.page, 'new'); let codeF = '';
    for (let i = 0; i < Math.ceil(KILLS / 2); i++) {
      F.page.on('download', (dl: any) => { dl.saveAs(path.join(F.downloads, `${i}-${dl.suggestedFilename()}`)).catch(() => {}); }); await press(F.page, 'backup', false); await sleep(100 + i * 400); const shown = await text(F.page, 'code'); if (shown) { if (codeF) assert.equal(shown, codeF); codeF = shown; } await kill(F);
      F = await boot('F'); assert.equal(await t(F.page, 'votes'), '0'); const m = submits; await press(F.page, 'vote'); assert.match(await text(F.page, 'say'), FIRST); assert.equal(submits, m, 'a code nobody confirmed is no backup');
    }
    const last = await backup(F); assert.ok(last.box); await press(F.page, 'vote'); assert.equal(await t(F.page, 'votes'), '1'); if (codeF) assert.equal(last.code, codeF, 'a code that was once on the screen stays the code');
    const files = fs.readdirSync(F.downloads).filter((x) => x.includes('.cgbackup')); await kill(F);
    const G = await boot('G'); for (const f of files) assert.match(await restore(G.page, path.join(F.downloads, f), last.code), /restored on this device|work together/); await kill(G);
    ok(`   and ${Math.ceil(KILLS / 2)} times within a backup: the data stays, a code once shown stays the code, all ${files.length} downloaded files open with it`); }

  // 8. the app has a store: nothing to download, nothing to press again; another device with the code alone; then the first one again
  { const P = await boot('P', '?store'); const mark = count.size, votes = () => [...count.values()][mark] ?? 0, n = submits; await press(P.page, 'new'); await press(P.page, 'vote'); assert.match(await text(P.page, 'say'), FIRST); assert.equal(submits, n);
    const was = await text(P.page, 'done'); let files = 0; P.page.on('download', () => { files++; }); await P.page.click('#backup'); const box = await note(P); assert.match(box, /this code alone/i); await P.page.waitForFunction((w: string) => document.getElementById('done')!.textContent !== w, was);
    await press(P.page, 'vote'); await press(P.page, 'vote'); assert.equal(await t(P.page, 'votes'), '2'); assert.equal(votes(), 2); await notice(P.page, null); assert.equal(files, 0); assert.equal(fs.readdirSync(shelf).length, 1);
    const Q = await boot('Q', '?store'); assert.match(await text(Q.page, 'say'), /restore/i); assert.match(await restore(Q.page, null, `${P.code.slice(0, -1)}${P.code.endsWith('A') ? 'B' : 'A'}`), /typing mistake/);
    assert.match(await restore(Q.page, null, P.code.toLowerCase()), RESTORED); assert.equal(await t(Q.page, 'votes'), '2'); await press(Q.page, 'vote'); assert.equal(votes(), 3); await notice(Q.page, null);
    await told(() => fs.readFileSync(path.join(shelf, fs.readdirSync(shelf)[0]), 'utf8').replace(/^[^{]*/, ''), P.code);
    const m = submits; await press(P.page, 'vote'); assert.equal(submits, m, 'the first device sends nothing any more'); assert.match(await text(P.page, 'say'), /another device/i); await P.page.waitForSelector('#beside:not([hidden])');
    await press(P.page, 'beside'); assert.equal(await t(P.page, 'votes'), '3', 'the same button brings what the other one did'); await press(P.page, 'vote'); assert.equal(votes(), 4); assert.equal(await t(P.page, 'votes'), '4');
    const seen = fs.readFileSync(path.join(shelf, fs.readdirSync(shelf)[0]), 'latin1'); for (const no of [P.code.replaceAll('-', ''), P.code.slice(0, 9).replace('-', ''), P.code, 'votes', 'c0c0c0c0', 'a1a1a1a1']) assert.ok(!seen.includes(no), `the store sees ${no}`);
    // the store is gone: a later vote does not go either (I248), and says why; nor does the first request of somebody new
    store.closeAllConnections(); await new Promise((r) => store.close(r)); const g = submits; await press(P.page, 'vote'); assert.equal(submits, g); assert.equal(votes(), 4); assert.match(await text(P.page, 'say'), /could not be saved first/); assert.equal(await t(P.page, 'votes'), '4');
    const R = await boot('R', '?store'); const k = submits; await press(R.page, 'new'); await press(R.page, 'backup'); assert.match(await text(R.page, 'say'), /could not be reached|try again/i); await press(R.page, 'vote'); assert.equal(submits, k); assert.match(await text(R.page, 'say'), FIRST);
    await kill(P); await kill(Q); await kill(R);
    ok('8 an app with a store: the vote is not sent, the code is shown and one part asked for, then it goes; no file; another device with the code alone goes on (3 votes), the first one is told and sends nothing, one press brings it up to date; store gone: a later vote is not sent and says why, a newcomer is not let through'); }

  // 9. the browser writes into a folder by itself
  { const V = await boot('V', '?window'); const n = submits; await press(V.page, 'new'); await press(V.page, 'vote'); assert.equal(submits, n); const was = await text(V.page, 'done'); await V.page.click('#beside'); await note(V); await V.page.waitForFunction((w: string) => document.getElementById('done')!.textContent !== w, was);
    await press(V.page, 'vote'); await press(V.page, 'vote'); await notice(V.page, null); await told(() => t(V.page, 'inFile'), V.code);
    const file = path.join(root, 'written.cgbackup'); fs.writeFileSync(file, await t(V.page, 'inFile')); await kill(V);
    const W = await boot('W', '?window'); assert.match(await restore(W.page, file, V.code), RESTORED); assert.equal(await t(W.page, 'votes'), '2'); await press(W.page, 'vote'); assert.equal(await t(W.page, 'votes'), '3'); await kill(W);
    ok('9 a browser with a window for a folder: one press picks it, then the file in it is written before each vote; another device goes on with that file and the code, and is not asked (such a file holds every request)'); }

  // the same account, spelled as the wallet spells it (I232): the same store, found by a real IndexedDB start
  { const before = await t(A.page, 'votes'), q = await open(A, `?account=${bech32m('mn_shield-cpk_undeployed', 'c0'.repeat(32))}`); assert.equal(await t(q, 'votes'), before);
    await press(q, 'vote'); assert.equal(await t(q, 'votes'), String(Number(before) + 1)); await q.close(); ok('the account key in another spelling: the same private data, and a vote goes'); }

  // 7. another account; then: is the code anywhere it should not be?
  { const q = await open(A, `?account=${'d1'.repeat(32)}`); assert.match(await restore(q, fB.file, fB.code), /belongs to another account/); await q.close(); }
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
  server.close(); store.close(); await sleep(200);
  if (!process.env.KEEP) try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temp */ }
  if (LOG) { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.writeFileSync(LOG, `$ node test/start.browser.ts --kills ${KILLS} --log ${LOG}\n${out.join('\n')}\n`); }
}
process.exit(0);
