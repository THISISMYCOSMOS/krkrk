// backup: 'first' in real Chromium (INVARIANTS I160-I169, COMPLETION-CRITERIA-V6 1 and 2): IndexedDB, Web Locks, WebCrypto at 600,000 rounds, a real
// FileSystemDirectoryHandle and the store of examples/backup-store.mjs over HTTP are real; the chain, midnight-js, the wallet and the answer of the window for a folder are fakes.
//   1. what the wallet stand-in was handed against what lay at the backup's place at that moment and when it was written there; every second run is ended
//      with SIGKILL at a random moment of the press; then the device is gone, and a new one goes on with the code (window: and the folder, or the file in it)
//   folder: two browsers, a folder each, and a program between them that brings the files late and in any order (I290-I293)
//   2. the time a press takes to the hand-over with and without, also at a quarter of the CPU's speed and with a slow store; key derivations, counted
//   PLAYWRIGHT_PATH=... node test/backup-first.browser.ts [--runs 40] [--presses 30] [--seed 1] [--part store|window|folder|hand|time] [--log test/logs/backup-first-browser.txt]
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
import { backupStore } from '../examples/backup-store.mjs';
import { keyring, openBox } from '../portable/index.ts';
import { storeId } from '../start/place.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const here = path.dirname(new URL(import.meta.url).pathname), args = process.argv.slice(2), opt = (n: string) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const RUNS = Number(opt('--runs') ?? 40), PRESSES = Number(opt('--presses') ?? 30), SEED = Number(opt('--seed') ?? 1), LOG = opt('--log'), PART = opt('--part'), part = (x: string) => !PART || PART === x;
const T0 = Date.now(), out: string[] = [], log = (s: string) => { const l = `${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s ${s}`; console.log(l); out.push(l); }, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let rnd = SEED; const random = () => { rnd = (rnd * 48271) % 2147483647; return rnd / 2147483647; }; for (let i = 0; i < 5; i++) random();
const root = fs.mkdtempSync(path.join(tmpdir(), 'cg-backup-first-')), shelf = path.join(root, 'shelf');

// ---- the store: the example server on the page's own origin; it may be slow, and when each envelope was there is noted
const store = backupStore({ dir: shelf, perMinute: 1e9 }), written: { id: string; text: string; at: number }[] = []; let slow = 0;
const toStore = async (req: http.IncomingMessage, res: http.ServerResponse) => { if (slow) await sleep(slow); res.on('finish', () => { if (req.method === 'PUT' && res.statusCode === 200) { const id = req.url!.split('/').at(-1)!; written.push({ id, text: fs.readFileSync(path.join(shelf, id), 'utf8'), at: Date.now() }); } }); store.emit('request', req, res); };
const client = /```ts\n([\s\S]*?)```/.exec(fs.readFileSync(path.join(here, '../docs/BACKUP-STORE.en.md'), 'utf8'))![1].split('\n').filter((l) => !l.startsWith('import ') && !l.startsWith('const cg ')).join('\n');
fs.writeFileSync(path.join(root, 'store.ts'), `type BackupStore = import(${JSON.stringify(path.join(here, '../start/index.ts'))}).BackupStore;\n${client}\n(globalThis as any).backupStore = backupStore;\n`);
fs.writeFileSync(path.join(root, 'page.ts'), `import './store.ts';\nimport ${JSON.stringify(path.join(here, 'backup-first.page.ts'))};\n`);
const b = await bundle(path.join(root, 'page.ts'));

// ---- the chain, and what the wallet stand-in was handed: with the envelope that lay in the store at that moment, or the file the page read
interface Handed { id: string; address?: string; secret?: string; at: number; texts: string[]; fileAt?: number }
const landed = new Map<string, number>(), handed: Handed[] = [], contracts = new Set<string>(), votes = new Map<string, number>(); let height = 100;
const server = http.createServer(async (req, res) => {
  if (req.url!.startsWith('/backup/')) return toStore(req, res);
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x'); res.setHeader('cache-control', 'no-store');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>app</title><body></body><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/loader.js' || u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(u.pathname === '/page.js' ? b.js : b.loader); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/submit') {
    const t = JSON.parse(body); if (handed.some((x) => x.id === t.id)) return res.end('{}');
    handed.push({ id: t.id, address: t.address, secret: t.secret, at: Date.now(), texts: t.file ? [t.file.text] : fs.existsSync(shelf) ? fs.readdirSync(shelf).map((f) => fs.readFileSync(path.join(shelf, f), 'utf8')) : [], ...(t.file ? { fileAt: t.file.at } : {}) });
    setTimeout(() => { landed.set(t.id, ++height); if (t.address) contracts.add(t.address); if (t.secret) votes.set(t.secret, (votes.get(t.secret) ?? 0) + 1); }, 200); return res.end('{}');
  }
  if (u.pathname === '/contract') return res.end(JSON.stringify(contracts.has(JSON.parse(body))));
  if (u.pathname === '/graphql') {
    const { query, variables } = JSON.parse(body); res.setHeader('content-type', 'application/json');
    const data: any = {}, at = (o: string) => { const n = /height: (\d+)/.exec(o); return n ? Number(n[1]) : height; };
    for (const m of query.matchAll(/(?:(\w+)\s*:\s*)?block\s*(\(offset: \{ height: \d+ \}\))?\s*\{/g)) { const h = at(m[2] ?? ''); data[m[1] ?? 'block'] = { height: h, hash: h === 0 ? 'ab'.repeat(32) : h.toString(16).padStart(64, '0'), timestamp: h === 1 ? 1_700_000_000_000 : Date.now() }; }
    for (const [k, id] of Object.entries(variables ?? {})) { const h = landed.get(id as string); data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; }
    return res.end(JSON.stringify({ data }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const origin = `http://localhost:${(server.address() as any).port}/`;

// ---- devices: a browser of its own that can be killed, or a fresh profile in one that stays
const procs = new Set<ReturnType<typeof spawn>>(); process.on('exit', () => { for (const p of procs) p.kill('SIGKILL'); });
async function boot(name: string) {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${path.join(root, name)}`, '--remote-debugging-port=0', '--disable-background-networking', '--disable-component-update', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }); procs.add(proc);
  const ws = await new Promise<string>((yes, no) => { let e = ''; proc.stderr!.on('data', (d) => { e += d; const m = /DevTools listening on (ws:\S+)/.exec(e); if (m) yes(m[1]); }); proc.on('exit', () => no(new Error(e.slice(-300)))); });
  const browser = await chromium.connectOverCDP(ws);
  return { browser, ctx: browser.contexts()[0], kill: async () => { const gone = new Promise((r) => proc.once('exit', r)); proc.kill('SIGKILL'); await gone; procs.delete(proc); } };
}
const tab = async (ctx: any, q: string) => { const p = await ctx.newPage(); p.on('pageerror', (e: Error) => log(`   [pageerror] ${e.message.slice(0, 200)}`)); await p.goto(`${origin}?${q}`); await p.waitForFunction(() => (window as any).t?.ready, undefined, { timeout: 60_000 }); return p; };
const run = (p: any, f: string, ...a: unknown[]) => p.evaluate(([f, a]: [string, unknown[]]) => (window as any).t[f](...a), [f, a]);
const until = async (is: () => Promise<boolean> | boolean, what: string) => { for (let i = 0; i < 400; i++) { if (await is()) return; await sleep(25); } assert.fail(`never: ${what}`); };
const keys = keyring();
/** Is this transaction in the envelope as one that is on its way? */
const holds = async (text: string, code: string, tx: string) => { try { const { payload } = await openBox(text, code, keys); return [...payload.journal, ...(payload.deployments ?? [])].some((e) => e.txIds?.includes(tx) && (e.phase === 'submitting' || e.phase === 'submitted')); } catch { return false; } };
const pct = (x: number[], p: number) => [...x].sort((a, b) => a - b)[Math.max(0, Math.min(x.length - 1, Math.ceil(x.length * p) - 1))];

try {
  const N = await boot('new'); // new devices: a fresh profile each
  // no screen wired: told at the start, before anything is stored
  { const c = await N.browser.newContext(), p = await tab(c, 'place=unwired'); assert.equal(await run(p, 'failed'), 'app-config'); await c.close(); log('ok 1 no screen for the backup wired: the start says app-config'); }

  for (const place of (['store', 'window'] as const).filter(part)) {
    const gaps: number[] = [], sum = { runs: 0, killed: 0, went: 0, early: 0, back: 0, next: 0, once: 0, nothing: 0 }; let T = 1_000;
    for (let i = 0; i < RUNS; i++) {
      const deploy = i % 2 === 1, cut = i % 4 >= 2, name = `${place}${i}`, from = handed.length; let file: { name: string; text: string } | null = null;
      const A = cut ? await boot(name) : null, ctx = A ? A.ctx : await N.browser.newContext(), p = await tab(ctx, `place=${place}`);
      await run(p, 'begin'); const s = await run(p, 'setUp'); assert.ok(s.ok, JSON.stringify(s)); assert.equal(s.how, place); const who = (await run(p, 'held')).secret;
      const t0 = performance.now(), press = run(p, deploy ? 'deploy' : 'vote').catch(() => null);
      if (A) { await sleep(random() * T); await A.kill(); sum.killed++; if (place === 'window') { const again = await boot(name); const q = await tab(again.ctx, 'place=window&peek'); file = await run(q, 'inFile'); await again.kill(); } }
      else { const r = await press; assert.ok(r?.ok, JSON.stringify(r)); T = Math.max(300, performance.now() - t0); await sleep(1_800); if (place === 'window') file = await run(p, 'inFile'); await ctx.close(); }
      try { fs.rmSync(path.join(root, name), { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* a helper process still writes: at the end */ }
      const mine = handed.slice(from), id = await storeId('first-dapp', 'undeployed', s.code);
      for (const h of mine) { sum.went++; const text = (await Promise.all(h.texts.map(async (x) => ((await holds(x, s.code, h.id)) ? x : '')))).find(Boolean); if (!text) { sum.early++; continue; }
        const at = place === 'window' ? h.fileAt! : written.find((w) => w.id === id && w.text === text)?.at ?? Infinity; gaps.push(h.at - at); if (h.at < at) sum.early++; }
      // the device is gone; a new one, the code, and the next request
      const c = await N.browser.newContext(), q = await tab(c, `place=${place}`), byFolder = i % 3 > 0; if (file && byFolder) await run(q, 'put', file.name, file.text); const r = await run(q, 'restore', byFolder ? null : file?.text ?? null, s.code); sum.runs++;
      if (place === 'window' && !byFolder) { const f = await run(q, 'setUp'); assert.equal(f.how, 'window', JSON.stringify(f)); } // (one file brought the data: the folder is picked before the next request, or that one waits for a file by hand)
      if (r.ok && (await run(q, 'held')).secret === who) sum.back++; else log(`   ${name}: ${JSON.stringify(r)}`);
      const gone = mine.find((h) => h.address)?.address, went = mine.length;
      if (went) await until(() => mine.every((h) => landed.has(h.id)), 'in a block');
      if (gone) { await until(async () => (await run(q, 'held', gone)).key, 'the key of the new contract'); assert.equal((await run(q, 'held', gone)).votes, 0); } else if (!went) sum.nothing++;
      const at = deploy ? gone : undefined; let v = await run(q, deploy && !gone ? 'deploy' : 'vote', ...(at ? [at] : [])); if (v.status === 'already-done') { sum.once++; v = await run(q, deploy && !gone ? 'deploy' : 'vote', ...(at ? [at] : [])); }
      if (v.ok) sum.next++; else log(`   ${name}: next ${JSON.stringify(v)}`);
      if (!deploy) assert.equal((await run(q, 'held')).votes, votes.get(who) ?? 0, 'as many votes here as in the chain'); await c.close();
    }
    assert.equal(sum.early, 0); assert.equal(sum.back, sum.runs); assert.equal(sum.next, sum.runs);
    log(`ok 1 ${place}: ${sum.runs} runs (first calls and first deployments by turns, ${sum.killed} ended with SIGKILL in the press): ${sum.went} requests handed over, before their envelope was there: ${sum.early} (the envelope was there ${pct(gaps, 0)} to ${pct(gaps, 1)} ms before, median ${pct(gaps, 0.5)}); a new device ${place === 'store' ? 'with the code alone' : 'with the code and the folder, or one file'}: data back ${sum.back} of ${sum.runs}, next request done ${sum.next} of ${sum.runs} (${sum.nothing} runs died before anything went; told once that the cut-off one is done: ${sum.once})`);
  }

  if (part('folder')) { // I290-I293: two browsers, a folder each
    const rounds = Math.ceil(RUNS / 4), sum = { went: 0, stopped: 0, apart: 0, files: 0 };
    for (let i = 0; i < rounds; i++) {
      const from = handed.length, one = await tab(await N.browser.newContext(), 'place=window'), two = await tab(await N.browser.newContext(), 'place=window');
      /** Every file of the one folder comes into the other, the old states of it first or not; now and then as a copy beside it. */
      const bring = async (a: any, b: any) => { for (const f of (await run(a, 'files')).sort(() => random() - 0.5)) await run(b, 'put', random() < 0.25 ? f.name.replace('.cgbackup', ' (1).cgbackup') : f.name, f.text); };
      const vote = async (p: any) => { let r = await run(p, 'vote'); if (r.status === 'already-done') r = await run(p, 'vote'); return r; };
      await run(one, 'begin'); const s = await run(one, 'setUp'); assert.ok(s.ok, JSON.stringify(s)); const who = (await run(one, 'held')).secret; assert.ok((await vote(one)).ok); await sleep(300);
      const old = await run(one, 'files'); await bring(one, two); const back = await run(two, 'restore', null, s.code); assert.ok(back.ok, JSON.stringify(back)); assert.equal((await run(two, 'held')).votes, 1); assert.ok((await vote(two)).ok); await sleep(300);
      if (i % 2) { // nothing was brought yet: both send. Then it comes, and the person says which one goes on
        assert.ok((await vote(one)).ok); await sleep(300); await bring(two, one); await bring(one, two); let r = await run(one, 'vote'); assert.equal(r.code, 'changed-elsewhere'); r = await run(one, 'takeOver'); assert.equal(r.code, 'backup-parted', JSON.stringify(r)); r = await run(one, 'takeOver'); assert.ok(r.ok, JSON.stringify(r)); assert.ok((await vote(one)).ok); sum.apart++; sum.stopped++;
      } else { // it was brought: the first device sends nothing until it took over
        await bring(two, one); const n = handed.length; let r = await run(one, 'vote'); assert.equal(r.code, 'changed-elsewhere'); assert.equal(handed.length, n); sum.stopped++; r = await run(one, 'takeOver'); assert.ok(r.ok, JSON.stringify(r)); assert.equal((await run(one, 'held')).votes, 2);
        for (const f of old) await run(one, 'put', f.name.replace('.cgbackup', ' (old).cgbackup'), f.text); assert.ok((await vote(one)).ok, 'a copy of an old state stops nobody'); assert.equal((await run(one, 'held')).votes, 3);
      }
      await until(async () => (await run(one, 'pending')) === 0, 'over'); await sleep(1_500); const went = handed.length - from; sum.went += went; await until(() => votes.get(who) === went, 'in blocks');
      // both are gone: a third one, the folder and the code
      const three = await tab(await N.browser.newContext(), 'place=window'); await bring(one, three); const r = await run(three, 'restore', null, s.code); assert.ok(r.ok, JSON.stringify(r)); assert.equal((await run(three, 'held')).votes, i % 2 ? went - 1 : went); sum.files += (await run(three, 'files')).length; // (of two that went apart the person kept one)
      for (const p of [one, two, three]) await p.context().close();
    }
    log(`ok 1 a folder each for two browsers, ${rounds} rounds: ${sum.went} requests; ${sum.stopped} times the first one was stopped before the wallet once the file of the other had come, ${sum.apart} times both had sent before that and the person chose; a third browser has everything from the folder (${sum.files} files)`);
  }

  if (part('hand')) { // files by hand: nothing goes before there is one
    let before = 0, after = 0; const n = Math.ceil(RUNS / 2), c = await N.browser.newContext();
    const p = await tab(c, 'place=hand'); await run(p, 'begin');
    for (let i = 0; i < n; i++) { const k = handed.length, r = await run(p, 'vote'); assert.equal(r.code, 'backup-first'); before += handed.length - k; }
    const s = await run(p, 'setUp'); assert.ok(s.ok && s.file); const k = handed.length; assert.ok((await run(p, 'vote')).ok); after += handed.length - k; assert.equal(before, 0); assert.equal(after, 1); await c.close();
    log(`ok 1 a file by hand: ${n} presses before there was one: ${before} handed over; the first after it goes`);
  }

  // ---- 2: time and derivations
  const measure = async (place: string, o: { cpu?: number; slow?: number } = {}) => {
    const c = await N.browser.newContext(), p = await tab(c, `place=${place}`); await run(p, 'begin'); if (place !== 'remind') assert.ok((await run(p, 'setUp')).ok); await run(p, 'vote'); await run(p, 'took'); await sleep(300);
    if (o.cpu) await (await c.newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: o.cpu }); slow = o.slow ?? 0;
    for (let i = 0; i < PRESSES; i++) { const r = await run(p, 'vote'); assert.ok(r.ok && !r.backup, JSON.stringify(r)); await sleep(50); } slow = 0;
    const x: number[] = await run(p, 'took'); assert.equal(x.length, PRESSES); await c.close(); return x;
  };
  if (part('time')) for (const cpu of [1, 4]) {
    const off = await measure('remind', { cpu }), base = pct(off, 0.5);
    for (const [place, wait] of [['store', 0], ['store', 150], ['window', 0]] as const) {
      const on = (await measure(place, { cpu, slow: wait })).map((x) => x - base), [m, p95] = [pct(on, 0.5), pct(on, 0.95)];
      log(`ok 2 press to hand-over, CPU ${cpu === 1 ? 'as it is' : 'at a quarter'}: ${base.toFixed(0)} ms without (median of ${PRESSES}); ${place}${wait ? ` that answers after ${wait} ms` : ''} adds ${m.toFixed(0)} ms (median), ${p95.toFixed(0)} ms (95 %)`);
      if (process.env.MEASURE) continue; // (test/measure/c02.ts judges, and wants every number)
      if (cpu === 1) assert.ok(m <= 500 && p95 <= 1_500, `${m} ${p95}`); else assert.ok(p95 <= 3_000, `${p95}`);
    }
  }
  if (part('time')) { const say = (x: { rounds: number; ms: number }[]) => `${x.length}${x.length ? ` (${x.map((d) => `${d.rounds / 1000}k ${d.ms} ms`).join(', ')})` : ''}`, c = await N.browser.newContext(); let p = await tab(c, 'place=store'); await run(p, 'begin'); const start = await run(p, 'derived');
    const s = await run(p, 'setUp'); await sleep(500); const set = await run(p, 'derived'); await run(p, 'vote'); await sleep(500); const first = await run(p, 'derived'); await run(p, 'vote'); await sleep(500); const later = await run(p, 'derived');
    await p.close(); p = await tab(c, 'place=store'); await sleep(500); const again = await run(p, 'derived'); await run(p, 'vote'); await sleep(1_800); const after = await run(p, 'derived'); const kept: string[] = await run(p, 'keys'); await c.close();
    const d = await N.browser.newContext(), q = await tab(d, 'place=store'); await sleep(300); await sleep(700); const fresh = await run(q, 'derived'); assert.ok((await run(q, 'restore', null, s.code)).ok); await sleep(500); const back = await run(q, 'derived'); assert.ok((await run(q, 'vote')).ok); await sleep(500); const next = await run(q, 'derived'); await d.close();
    assert.equal(set.length, 1); assert.equal(first.length + later.length + after.length + next.length, 0, 'no request draws a key'); assert.equal(back.length, 1); assert.ok(again.length <= start.length, 'nothing more than the stores of the vault and the journal'); assert.ok(kept.length >= 1 && kept.every((k) => !/EXTRACTABLE|EXPORTED/.test(k)), kept.join());
    log(`ok 2 key derivations: start ${say(start)}, all of them of the vault's and the journal's own stores; setUpBackup ${say(set)}; first request ${first.length}, later ${later.length}; page opened again ${say(again)}, a request then ${after.length}; a new device: start ${say(fresh)}, restore ${say(back)}, a request then ${next.length}. Keys kept in IndexedDB: ${kept.join('; ')}`); }
  log(`backup first browser: ok (Chromium ${(chromium.executablePath() as string).match(/chromium[^/]*/)?.[0]}, seed ${SEED})`);
} finally {
  for (const p of procs) p.kill('SIGKILL'); server.close(); await sleep(200);
  if (!process.env.KEEP) try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* temp */ }
  if (LOG) { fs.mkdirSync(path.dirname(LOG), { recursive: true }); fs.writeFileSync(LOG, `$ node test/backup-first.browser.ts --runs ${RUNS} --presses ${PRESSES} --seed ${SEED}${PART ? ` --part ${PART}` : ''}\n${out.join('\n')}\n`); }
}
process.exit(0);
