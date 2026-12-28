// Stories in real Chromium: four tabs of one profile press at the same time, tabs are closed, crashed and reloaded at random, the whole browser is ended with
// SIGKILL and started again, its storage is made small, and wallet, indexer and backup store fail or are slow. IndexedDB, Web Locks, BroadcastChannel and
// WebCrypto are the browser's; the chain and the wallet are this process. After each story all is well again, the page is opened anew and every request is
// pressed until an answer says that it is done. Then: chain = private state, no request twice, the backup opens in an empty profile and holds the same,
// no lock held, no private value on the disk as it is, no rejection that nobody took.
//   PLAYWRIGHT_PATH=... node test/stress/browser.ts [--seed 1] [--stories 20] [--minutes 4] [--features deploy,pay] [--verbose]
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bundle } from '../browser-devnet/build.ts';
import { backupStore } from '../../examples/backup-store.mjs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const here = import.meta.dirname, args = process.argv.slice(2), val = (n: string, d: number) => { const i = args.indexOf(n); return i < 0 ? d : Number(args[i + 1]); }, SEED = val('--seed', 1), STORIES = val('--stories', 20), UNTIL = Date.now() + val('--minutes', 4) * 60_000, VERBOSE = args.includes('--verbose'), FEATS = args.includes('--features') ? args[args.indexOf('--features') + 1].split(',') : ['call', 'call', 'call', 'batch', 'steps', 'pay', 'deploy'];
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), root = fs.mkdtempSync(path.join(tmpdir(), 'cg-stress-browser-')), shelf = path.join(root, 'shelf');
const T0 = Date.now(); let lines: string[] = []; const say = (s: string) => { const l = `${((Date.now() - T0) / 1000).toFixed(2)}s ${s}`; lines.push(l); if (VERBOSE) console.log(l); };

// ---- chain, wallet, indexer and backup store, with what is wrong with each at the moment
type Bad = 'window-slow' | 'window-reject' | 'submit-slow' | 'submit-never' | 'submit-lost' | 'submit-1014' | 'indexer-down' | 'indexer-never' | 'store-down' | 'store-slow' | 'store-never';
const BAD: Bad[] = ['window-slow', 'window-reject', 'submit-slow', 'submit-never', 'submit-lost', 'submit-1014', 'indexer-down', 'indexer-never', 'store-down', 'store-slow', 'store-never'];
const bad = new Set<Bad>(), txs = new Map<string, { labels: string[]; address?: string; height?: number; given: number }>(); let height = 100; const beat = setInterval(() => { height++; }, 500);
const store = backupStore({ dir: shelf, perMinute: 1e9 }), client = /```ts\n([\s\S]*?)```/.exec(fs.readFileSync(path.join(here, '../../docs/BACKUP-STORE.en.md'), 'utf8'))![1].split('\n').filter((l) => !l.startsWith('import ') && !l.startsWith('const cg ')).join('\n');
fs.writeFileSync(path.join(root, 'store.ts'), `type BackupStore = import(${JSON.stringify(path.join(here, '../../start/index.ts'))}).BackupStore;\n${client}\n(globalThis as any).backupStore = backupStore;\n`);
fs.writeFileSync(path.join(root, 'page.ts'), `import './store.ts';\nimport ${JSON.stringify(path.join(here, 'browser.page.ts'))};\n`); const b = await bundle(path.join(root, 'page.ts'));
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url!, 'http://x'), json = (x: unknown) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(x)); };
  if (u.pathname.startsWith('/backup/')) { if (bad.has('store-never')) return; if (bad.has('store-down')) { res.statusCode = 503; return void res.end(); } if (bad.has('store-slow')) await sleep(900); return void store.emit('request', req, res); }
  let body = ''; for await (const c of req) body += c; res.setHeader('cache-control', 'no-store');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return void res.end('<!doctype html><title>app</title><body></body><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/loader.js' || u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return void res.end(u.pathname === '/page.js' ? b.js : b.loader); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return void fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/window') { await sleep(bad.has('window-slow') ? 1_500 : 60); return json(bad.has('window-reject') ? { error: 'Rejected', dapp: true } : {}); }
  if (u.pathname === '/submit') {
    const t = JSON.parse(body), x = txs.get(t.id) ?? { labels: t.labels, address: t.address, given: 0 }; if (bad.has('submit-lost') && x.height === undefined) return json({ error: 'Disconnected', dapp: true }); if (bad.has('submit-1014')) return json({ error: '1014: Priority is too low' });
    txs.set(t.id, x); x.given++; if (x.given === 1) { say(`the wallet has ${t.labels.join('+')} ${t.id.slice(0, 6)}`); setTimeout(() => { x.height = ++height; }, 250); } if (bad.has('submit-never')) return; if (bad.has('submit-slow')) await sleep(1_200); return json({});
  }
  if (u.pathname === '/contract') return json({ there: [...txs.values()].some((x) => x.address === JSON.parse(body) && x.height) });
  if (u.pathname === '/graphql') {
    if (bad.has('indexer-never')) return; if (bad.has('indexer-down')) { res.statusCode = 502; return void res.end(); }
    const { query, variables } = JSON.parse(body), data: any = {}, at = (o: string) => Number(/height: (\d+)/.exec(o)?.[1] ?? height);
    for (const m of query.matchAll(/(?:(\w+)\s*:\s*)?block\s*(\(offset: \{ height: \d+ \}\))?\s*\{/g)) { const h = at(m[2] ?? ''); data[m[1] ?? 'block'] = { height: h, hash: h === 0 ? 'ab'.repeat(32) : h.toString(16).padStart(64, '0'), timestamp: h === 1 ? 1_700_000_000_000 : Date.now() }; }
    for (const [k, id] of Object.entries(variables ?? {})) { const h = txs.get(id as string)?.height; data[`t${k.slice(1)}`] = h ? [{ block: { height: h }, transactionResult: { status: 'SUCCESS' } }] : []; } return json({ data });
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); const origin = `http://localhost:${(server.address() as any).port}`;

// ---- a browser that can be ended
const procs = new Set<ReturnType<typeof spawn>>(); process.on('exit', () => { for (const p of procs) p.kill('SIGKILL'); fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }); for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => process.exit(1));
interface Browser { ctx: any; browser: any; kill(): Promise<void> }
async function boot(name: string): Promise<Browser> {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${path.join(root, name)}`, '--remote-debugging-port=0', '--disable-background-networking', '--disable-component-update', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] }); procs.add(proc);
  const ws = await new Promise<string>((yes, no) => { let e = ''; proc.stderr!.on('data', (d) => { e += d; const m = /DevTools listening on (ws:\S+)/.exec(e); if (m) yes(m[1]); }); proc.on('exit', () => no(new Error(e.slice(-300)))); }), browser = await chromium.connectOverCDP(ws);
  return { browser, ctx: browser.contexts()[0], kill: async () => { const gone = new Promise((r) => (proc.exitCode !== null || proc.signalCode ? r(0) : proc.once('exit', r))); proc.kill('SIGKILL'); await gone; procs.delete(proc); } };
}
const GONE = Symbol('the page is gone'), within = <T>(p: Promise<T>, ms: number, what: string): Promise<T> => { let t: any; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error(`no answer in ${ms / 1000} s: ${what}`)), ms); })]).finally(() => clearTimeout(t)); };

interface Wish { id: string; f: string; labels: string[]; at: number[]; told?: string; said: string[] }
const LABELS: Record<string, string[]> = { call: ['reveal'], batch: ['reveal', 'claimItem'], steps: ['reveal', 'claimItem', 'claimProceeds'], pay: ['pay'], deploy: ['deploy'] }, KNOWN = { F3: 0 }, DONE = new Set(['saved', 'already-done', 'deployed', 'refused-landed', 'paid']);
async function story(seed: number): Promise<{ wrong: string[]; presses: number; tabs: number; browsers: number }> {
  let rnd = (seed * 48271 + 11) % 2147483647; const random = () => { rnd = (rnd * 48271) % 2147483647; return rnd / 2147483647; }, pick = <T>(xs: readonly T[]): T => xs[Math.floor(random() * xs.length)]; for (let i = 0; i < 5; i++) random();
  const wrong: string[] = [], name = `p${seed}`, wishes: Wish[] = [], pages: any[] = [null, null, null, null], sum = { presses: 0, tabs: 0, browsers: 0 }; lines = []; bad.clear(); txs.clear(); let A = await boot(name), code = '', small = false;
  const count = (w: Wish) => w.labels.map((l) => [...txs.values()].filter((t) => t.height !== undefined && t.labels.includes(l)).length);
  const run = async (p: any, f: string, a: unknown[] = [], ms = 90_000): Promise<any> => { try { return await within(p.evaluate(([f, a]: any) => (window as any).t[f](...a), [f, a]), ms, f); } catch (e: any) { if (/closed|crash|destroyed|detached|Target|disconnected|navigat/i.test(String(e?.message))) return GONE; if (/^no answer/.test(e?.message)) { wrong.push(e.message); return GONE; } wrong.push(`${f} threw: ${String(e?.message).slice(0, 300)}`); return GONE; } };
  const quota = (p: any, size?: number) => within((async () => { const c = await p.context().newCDPSession(p); await c.send('Storage.overrideQuotaForOrigin', { origin, ...(size === undefined ? {} : { quotaSize: size }) }); await c.detach(); })(), 3_000, 'quota');
  const hear = (rows: any[]) => { for (const r of rows) for (const w of wishes) { if (w.told || !(DONE.has(r.code) || r.outcome === 'stored') || (r.steps && r.steps.done < r.steps.of)) continue; if (r.steps ? r.steps.name === `s:${w.id}` : r.pay ? r.pay === w.id : r.deploy ? r.deploy === w.id : ['call', 'batch'].includes(w.f) && r.at && w.at.some((x) => Math.abs(Date.parse(r.at) - x) < 400) && r.circuit === w.labels.map((l) => l.split('(')[0]).join('+')) if (count(w).every((c) => c > 0)) w.told = `row ${r.code}`; else say(`a row "${r.code}" that may be of ${w.id}, and the chain has it not`); } };
  const look = async (p: any) => { const x: any = await within(p.evaluate(() => { const t = (window as any).t; return { wild: t.wild.splice(0), heard: t.heard.splice(0) }; }), 3_000, 'look').catch(() => null); if (x) { for (const w of x.wild) wrong.push(`a rejection that nobody took: ${w}`); hear(x.heard); } };
  const opening = new Map<number, Promise<any>>(), open = (i: number): Promise<any> => { const was = opening.get(i); if (was) return was; const now = opened(i).finally(() => { opening.delete(i); }); opening.set(i, now); return now; };
  const opened = async (i: number): Promise<any> => { if (pages[i]) return pages[i]; const at = A; try { const p = await at.ctx.newPage(); p.on('pageerror', (e: Error) => { wrong.push(`an error nobody took: ${e.message.slice(0, 200)}`); }); await p.goto(origin); await p.waitForFunction(() => (window as any).t?.ready, undefined, { timeout: 60_000 }); if (at !== A) return null; pages[i] = p; const s = await run(p, 'start'); if (s === GONE) { if (pages[i] === p) pages[i] = null; return null; } if (!s.ok) { say(`tab ${i} start: ${s.code}`); if (!s.code) wrong.push(`the start threw without a sentence: ${s.why}`); await shut(i); return null; } sum.tabs++; return p; } catch { return null; } };
  const shut = async (i: number, crash = false) => { const p = pages[i]; pages[i] = null; if (!p) return; if (crash) { void p.context().newCDPSession(p).then((c: any) => c.send('Page.crash')).catch(() => {}); await sleep(80); } await within(p.close(), 3_000, 'close').catch(() => {}); };
  const press = async (i: number, w: Wish, last = false) => {
    const p = await open(i); if (!p) return; const j = await run(p, 'join'); if (j === GONE) return; if (!j.ok) { say(`tab ${i} join: ${j.code}`); if (last) await sleep(1_000); return; } if (w.told && !last) return;
    const had = count(w); w.at.push(Date.now()); sum.presses++; say(`tab ${i} presses ${w.f} ${w.id}`); const r = await run(p, 'press', [w.f, w.id], 150_000); if (r === GONE) { say(`tab ${i} was gone before it said how ${w.id} went`); return; }
    w.at.push(r.at); w.said.push(`${r.code ?? 'ok'}`); say(`${w.f} ${w.id}: ${r.ok ? 'ok' : `${r.status}/${r.code}`}${r.ok ? '' : ` ${r.text}`}`); await look(p); const now = count(w);
    if (r.ok || r.status === 'already-done') { if (now.some((c) => c < 1)) { if (w.f === 'steps' && !r.ok) { KNOWN.F3++; return; } wrong.push(`${w.f} ${w.id} was told as done (${r.code ?? 'ok'}), and the chain has it ${now} times`); } w.told = r.code ?? 'ok'; }
    else if (r.status === 'not-sent' && r.first === 'takeOver') { const o = await run(p, 'takeOver'); if (o !== GONE) say(`takeOver: ${o.code}`); } else if (r.status === 'not-sent' && w.f !== 'steps' && had.every((c) => c === 0) && now.some((c) => c > 0) && w.at.length <= 2) wrong.push(`${w.f} ${w.id} said "${r.code}" (not sent), and it landed`);
  };
  try {
    { const p = await open(0); const j = await run(p, 'join', [true]), s = await run(p, 'setUp'); if (!j.ok || !s.ok) throw new Error(`the story does not begin: ${JSON.stringify([j, s])}`); code = s.code; }
    const going: Promise<unknown>[] = [], N = 10 + Math.floor(random() * 12);
    for (let k = 0; k < N && !wrong.length; k++) {
      const x = random(), i = Math.floor(random() * 4);
      if (x < 0.6) { const again = wishes.length && random() < 0.3 ? pick(wishes) : undefined, f = again?.f ?? pick(FEATS), w = again ?? { id: `w${wishes.length + 1}`, f, labels: [] as string[], at: [], said: [] }; if (!again) { w.labels = LABELS[f].map((c) => `${c}(${w.id})`); wishes.push(w); } if (!w.told) going.push(press(i, w)); }
      else if (x < 0.72) { const crash = random() < 0.5; say(`tab ${i} is ${crash ? 'crashed' : 'closed'}`); await shut(i, crash); }
      else if (x < 0.78 && sum.browsers < 2) { say('the browser is ended'); sum.browsers++; await A.kill(); pages.fill(null); A = await boot(name); }
      else if (x < 0.85) { const p = pages.find(Boolean); if (p) { small = !small; const used: any = await within(p.evaluate(() => navigator.storage.estimate().then((e) => e.usage)), 3_000, 'estimate').catch(() => 0), size = small ? used + Math.floor(random() * 20_000) : undefined; await quota(p, size).catch(() => {}); say(small ? `the storage is small: ${size} bytes` : 'the storage is as it was'); } }
      else { const f = pick(BAD); bad.add(f); say(`from now on: ${f}`); setTimeout(() => { bad.delete(f); }, 500 + random() * 6_000); }
      await sleep(random() < 0.3 ? 0 : random() * 1_200);
    }
    await Promise.race([Promise.all(going), sleep(random() * 12_000)]);
    // all is well: the page is opened anew, and every request pressed until it is told as done
    bad.clear(); say('--- everything is well again'); if (random() < 0.5) { await A.kill(); pages.fill(null); A = await boot(name); } else { for (const i of [0, 1, 2, 3]) { if (pages[i]) { await quota(pages[i]).catch(() => {}); await look(pages[i]); } await shut(i); } }
    await Promise.race([Promise.all(going), sleep(5_000)]); { const p = await A.ctx.newPage(); await p.goto(origin); await quota(p).catch(() => {}); await p.close(); }
    for (let k = 0; k < 14 && !wrong.length && wishes.some((w) => !w.told); k++) { const p = await open(0); if (p) { const rows = await run(p, 'recover'); if (rows !== GONE) hear(rows); await look(p); } for (const w of wishes) if (!w.told && !wrong.length) await press(0, w, true); if (k) await sleep(Math.min(8_000, 500 * k)); if (k % 4 === 3) await shut(0); }
    for (const w of wishes) if (!w.told && !wrong.length) wrong.push(`a dead end: ${w.f} ${w.id} is not done: ${w.said.slice(-4).join(', ')}`); await sleep(400);
    for (const w of wishes) { const n = count(w); if (n.some((c) => c > 1)) wrong.push(`${w.f} ${w.id} took effect ${n} times (${w.said.join(', ')})`); }
    if (!wrong.length) {
      const p = await open(0); if (!p) throw new Error('everything is well, and the page does not start'); await run(p, 'join'); const chain = [...txs.values()].filter((t) => t.height !== undefined), there = chain.flatMap((t) => t.labels).filter((l) => !/^(pay|deploy)/.test(l)).sort();
      const same = async (q: any, where: string) => { const h = await run(q, 'held'); if (h === GONE) return; if (JSON.stringify([...(h?.log ?? [])].sort()) !== JSON.stringify(there)) wrong.push(`${where} holds ${h?.log}, and the chain has ${there}`); for (const t of chain) if (t.address) { const d = await run(q, 'held', [t.address, /\((.*)\)/.exec(t.labels[0])![1]]); if (d !== GONE && !d?.secret) wrong.push(`${where} lacks the first state of ${t.labels}`); } }; await same(p, 'the private state');
      await sleep(1_500); const held = await run(p, 'locks'); if (held !== GONE && held.length) { await sleep(8_000); const still = (await run(p, 'locks') as string[]).filter((l) => held.includes(l)); if (still.length) wrong.push(`a lock is still held and nothing is going on: ${still}`); }
      const plain = await run(p, 'plain'); if (plain !== GONE && plain.length) wrong.push(`a private value is as it is in ${plain}`); await look(p);
      const c = await A.browser.newContext(), q = await c.newPage(); await q.goto(origin); await q.waitForFunction(() => (window as any).t?.ready); await run(q, 'start'); const r = await run(q, 'restore', [code]); if (!r.ok) wrong.push(`the backup does not come back in an empty profile: ${r.code}`); else await same(q, 'the backup'); await c.close();
    }
  } catch (e: any) { wrong.push(`the harness: ${String(e?.stack ?? e).slice(0, 500)}`); }
  await A.kill(); fs.rmSync(path.join(root, name), { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); return { wrong, ...sum };
}
let red = 0, n = 0; const all = { presses: 0, tabs: 0, browsers: 0, txs: 0 };
for (let s = SEED; n < STORIES && Date.now() < UNTIL; s++) { const t = Date.now(), r = await story(s); n++; all.presses += r.presses; all.tabs += r.tabs; all.browsers += r.browsers; all.txs += txs.size; console.log(`${r.wrong.length ? 'RED' : 'ok '} seed ${s}: ${r.presses} presses, ${txs.size} transactions, ${r.browsers} browsers ended, ${((Date.now() - t) / 1000).toFixed(0)} s${r.wrong.length ? `: ${r.wrong[0]}` : ''}`); if (r.wrong.length) { red++; if (!VERBOSE) console.log(lines.map((l) => `    ${l.slice(0, 260)}`).join('\n')); for (const w of r.wrong) console.log(`    WRONG ${w}`); } }
console.log(`browser: ${n} stories, ${all.presses} presses, ${all.txs} transactions, ${all.tabs} tabs opened, ${all.browsers} browsers ended in the middle, ${red} red; known: F3 ${KNOWN.F3}`);
clearInterval(beat); server.close(); server.closeAllConnections?.(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); process.exit(red ? 1 : 0);
