// vault end criteria in real Chromium (Playwright, spawned with a persistent profile, driven over CDP), with the
// official Level provider on browser-level (IndexedDB) and the browser's Web Locks. COMPLETION-CRITERIA-V2 ① and
// CONTRACTS section 7:
//   v1    reload / tab close / renderer crash / browser SIGKILL, 20 each = 80: state and signing key equal after each
//         (plus an in-flight write cut on another key: settled, H(S) = stateHash, value before or after). META pin.
//   v2    two tabs update() 50 each -> 100 applied, generation +100 (3 rounds); control: bare Level get-then-set loses (PROBE L4)
//   race  first-write salt race: two tabs open a FRESH store and write different ids at once, 10 rounds -> 0 unreadable;
//         same with signing keys ('include') -> 0/10; controls on the bare provider (PROBE L3)
//   v3    plaintext markers in every profile file / IndexedDB record: 0 (alive, after SIGKILL, after restart); control finds them
//   PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js node test/vault.browser.ts [v1|v2|race|v3 ...]
// Logs: test/logs/vault-browser-<part>.txt
import http from 'node:http';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { bundle } from './browser-devnet/build.ts';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright/index.js');

const here = path.dirname(new URL(import.meta.url).pathname);
process.setMaxListeners(0);
const parts = process.argv.slice(2).length ? process.argv.slice(2) : ['v1', 'v2', 'race', 'v3'];
const T0 = Date.now();
let out: string[] = [];
const log = (s: string) => { const l = `${((Date.now() - T0) / 1000).toFixed(1).padStart(6)}s ${s}`; console.log(l); out.push(l); };
const flush = (part: string) => { mkdirSync(path.join(here, 'logs'), { recursive: true }); writeFileSync(path.join(here, 'logs', `vault-browser-${part}.txt`), out.join('\n') + '\n'); out = []; };
let failed = 0;
const check = (ok: boolean, msg: string) => { log(`${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) failed++; };

const b = await bundle(path.join(here, 'vault.page.ts'));
const GENESIS = 'ab'.repeat(32);
const rnd = (n: number) => randomBytes(n).toString('hex');
const M = { str: 'CGVAULT-STR-' + rnd(8), bytes: randomBytes(24), big: 8123456789012345678901n + BigInt('0x' + rnd(4)), sk: rnd(32), addr: 'c1'.repeat(32) };
let height = 100;
const server = http.createServer(async (req, res) => {
  let body = ''; for await (const c of req) body += c;
  const u = new URL(req.url!, 'http://x');
  res.setHeader('cache-control', 'no-store');
  if (u.pathname === '/') { res.setHeader('content-type', 'text/html'); return res.end('<!doctype html><title>vault</title><script type="module" src="/loader.js"></script>'); }
  if (u.pathname === '/favicon.ico') { res.statusCode = 204; return res.end(); }
  if (u.pathname === '/loader.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.loader); }
  if (u.pathname === '/page.js') { res.setHeader('content-type', 'text/javascript'); return res.end(b.js); }
  if (u.pathname.startsWith('/wasm/') && b.wasm.has(u.pathname.slice(6))) { res.setHeader('content-type', 'application/wasm'); return fs.createReadStream(b.wasm.get(u.pathname.slice(6))!).pipe(res); }
  if (u.pathname === '/m') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ str: M.str, bytes: [...M.bytes], big: M.big.toString(), sk: M.sk, addr: M.addr })); }
  if (u.pathname === '/graphql') {
    const { query } = JSON.parse(body); res.setHeader('content-type', 'application/json');
    if (/^\s*\{\s*block\(offset: \{ height: 0 \}\)/.test(query)) return res.end(JSON.stringify({ data: { block: { hash: GENESIS } } }));
    return res.end(JSON.stringify({ data: { block: { height, timestamp: Date.now(), hash: height.toString(16).padStart(64, '0') }, g: { hash: GENESIS } } }));
  }
  res.statusCode = 404; res.end();
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://localhost:${(server.address() as any).port}/`;

type B = { proc: ReturnType<typeof spawn>; browser: any; ctx: any; profile: string };
async function startBrowser(profile = mkdtempSync(path.join(tmpdir(), 'cg-vault-'))): Promise<B> {
  const proc = spawn(chromium.executablePath(), ['--headless=new', '--no-sandbox', `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  process.on('exit', () => { try { proc.kill('SIGKILL'); } catch { /* gone */ } });
  const ws = await new Promise<string>((ok, bad) => { let err = ''; proc.stderr!.on('data', (d) => { err += d; const m = /DevTools listening on (ws:\S+)/.exec(err); if (m) ok(m[1]); }); proc.on('exit', () => bad(new Error('chromium exited: ' + err.slice(-300)))); });
  const browser = await chromium.connectOverCDP(ws);
  return { proc, browser, ctx: browser.contexts()[0], profile };
}
async function kill(x: B) { if (x.proc.exitCode === null) { const gone = new Promise((r) => x.proc.once('exit', r)); x.proc.kill('SIGKILL'); await gone; } }
async function done(x: B) { await kill(x); try { rmSync(x.profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp */ } }
const ready = (page: any) => new Promise<void>((r) => { const h = (m: any) => { if (m.text().includes('[page] ready')) { page.off('console', h); r(); } }; page.on('console', h); });
async function open(x: B) {
  const page = await x.ctx.newPage();
  page.on('pageerror', (e: Error) => log(`   [pageerror] ${e.message.slice(0, 160)}`));
  const r = ready(page); await page.goto(origin); await r; return page;
}
async function reload(page: any) { const r = ready(page); await page.reload(); await r; }
const ev = (page: any, f: string, ...a: unknown[]) => page.evaluate(([f, a]: any) => { const p = f.split('.'); let o: any = (window as any).cg; for (const k of p.slice(0, -1)) o = o[k]; return o[p.at(-1)](...a); }, [f, a]);
const within = <T>(p: Promise<T>, ms = 3000) => Promise.race([p, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const A = 'a1'.repeat(32), S1 = 'b2'.repeat(32), S2 = 'd4'.repeat(32);
log(`Chromium ${chromium.executablePath().split('/').slice(-3, -2)}; parts ${parts.join(',')}`);

// ---------------------------------------------------------------- V1
if (parts.includes('v1')) {
  log('=== V1: 4 cut methods x 20; after each cut: state (key k) and signing key equal to the last acknowledged write, generation exact; in-flight write on key f cut with the tab: settled (no next mark, H(S) = stateHash), value before or after');
  {
    const x = await startBrowser(); const p = await open(x);
    const pin = await ev(p, 'metaAccepted', 'v1-pin');
    check(pin.ok && /"ok":1/.test(pin.value), `META pin: official Level 6.0.0 accepts the META address in Chromium (${pin.ok ? pin.value : pin.error})`);
    await done(x);
  }
  const methods: Record<string, (x: B, page: any) => Promise<B>> = {
    reload: async (x, page) => { await page.reload(); await page.close(); return x; },
    'tab close': async (x, page) => { await page.close(); return x; },
    'renderer crash': async (x, page) => { const crashed = new Promise((r) => page.once('crash', r)); const cdp = await x.ctx.newCDPSession(page); within(cdp.send('Page.crash').catch(() => {})); await within(crashed, 5000); return x; },
    'browser SIGKILL': async (x) => { const profile = x.profile; await kill(x); return startBrowser(profile); },
  };
  let total = 0, okAll = 0; const inflight = { before: 0, after: 0, cutMidProtocol: 0 };
  for (const [name, cut] of Object.entries(methods)) {
    let x = await startBrowser(); let ok = 0; const fails: string[] = []; let fPrev: string | null = null;
    for (let i = 1; i <= 20; i++) {
      const page = await open(x);
      const o = await ev(page, 'open', 'v1db', 'include');
      const w = await ev(page, 'set', A, 'k', i, 'acked');
      const sk = rnd(32); const ws = await ev(page, 'setSk', S1, sk);
      await ev(page, 'setNoWait', A, 'f', 100 + i);                       // in flight when the tab goes
      await sleep((i * 7) % 45);                                           // cut at different points of that write
      x = await cut(x, page);
      const p2 = await open(x);
      const o2 = await ev(p2, 'open', 'v1db', 'include');
      const k = await ev(p2, 'get', A, 'k'); const km = await ev(p2, 'meta', A, 'k'); const s = await ev(p2, 'getSk', S1);
      const fc = await ev(p2, 'consistent', A, 'f'); const fv = await ev(p2, 'get', A, 'f');
      if (fc.ok && fc.value.cutMid) inflight.cutMidProtocol++;
      const kc = await ev(p2, 'consistent', A, 'k');
      const fVal = fv.ok ? (/"n":"(\d+)n"/.exec(fv.value)?.[1] ?? null) : 'error';
      const fOk = fc.ok && (fc.value.meta ? !fc.value.next && fc.value.match : fVal === null) && (fVal === String(100 + i) || fVal === fPrev);
      if (fVal === String(100 + i)) inflight.after++; else inflight.before++;
      fPrev = fVal;
      const pass = o.ok && w.ok && ws.ok && o2.ok && k.ok && k.value === `{"n":"${i}n","tag":"acked"}` && km.ok && km.value?.generation === i && s.ok && s.value === JSON.stringify({ tag: 'schnorr', value: sk }) && kc.ok && !kc.value.next && kc.value.match && fOk;
      if (pass) ok++; else fails.push(`#${i}: open ${o.ok}/${o2.ok} k=${k.value ?? k.error} gen=${km.value?.generation} sk ${s.value === JSON.stringify({ tag: 'schnorr', value: sk })} f=${fv.value ?? fv.error} fc=${JSON.stringify(fc.value ?? fc.error)}`);
      await p2.close();
    }
    await done(x);
    total += 20; okAll += ok;
    log(`  ${name.padEnd(16)} ${ok}/20 equal${fails.length ? ' | ' + fails.slice(0, 3).join(' | ') : ''}`);
  }
  log(`  in-flight key f after the cut: ${inflight.after} had the new value, ${inflight.before} the value before (both allowed; all settled); ${inflight.cutMidProtocol} cuts left a next/provisional mark that the first access resolved`);
  check(okAll === 80 && total === 80, `V1: ${okAll}/${total} (state and signing key equal after reload / tab close / renderer crash / browser SIGKILL, 20 each)`);
  flush('v1');
}

// ---------------------------------------------------------------- V2
if (parts.includes('v2')) {
  log('=== V2: two tabs, same profile, update() 50 times each at once -> 100 applied, generation +100; control: bare Level get-then-set in two tabs (PROBE L4)');
  const x = await startBrowser(); const [p1, p2] = [await open(x), await open(x)];
  let rounds = 0;
  for (let r = 1; r <= 3; r++) {
    const db = `v2-${r}`; await ev(p1, 'open', db, 'off'); await ev(p2, 'open', db, 'off');
    await ev(p1, 'set', A, 'c', 0); const g0 = (await ev(p1, 'meta', A, 'c')).value.generation;
    const t = Date.now();
    const [e1, e2] = await Promise.all([ev(p1, 'bump', A, 'c', 50), ev(p2, 'bump', A, 'c', 50)]);
    const v = await ev(p2, 'get', A, 'c'); const g = (await ev(p2, 'meta', A, 'c')).value.generation;
    const good = e1.ok && e2.ok && v.value === '{"n":"100n","tag":""}' && g - g0 === 100 && Math.min(e1.value.end, e2.value.end) - Math.max(e1.value.start, e2.value.start) > 0;
    if (good) rounds++;
    const overlap = e1.ok && e2.ok ? Math.min(e1.value.end, e2.value.end) - Math.max(e1.value.start, e2.value.start) : -1;
    log(`  round ${r}: tab1 ${e1.ok ? 'ok' : e1.error} tab2 ${e2.ok ? 'ok' : e2.error}; value ${v.value}; generation +${g - g0}; ${Date.now() - t} ms; the two tabs' update loops overlapped ${overlap} ms`);
  }
  check(rounds === 3, `V2: ${rounds}/3 rounds with 100 of 100 updates applied and generation exactly +100`);
  let lostRounds = 0;
  for (let r = 1; r <= 3; r++) {
    const db = `v2c-${r}`; await ev(p1, 'raw.open', db); await ev(p2, 'raw.open', db);
    await ev(p1, 'raw.set', A, 'c', 0);
    const [e1, e2] = await Promise.all([ev(p1, 'raw.bump', A, 'c', 50), ev(p2, 'raw.bump', A, 'c', 50)]);
    const v = await ev(p1, 'raw.get', A, 'c'); const n = Number(/"n":"(\d+)n"/.exec(v.value)?.[1]);
    if (n < 100) lostRounds++;
    log(`  control round ${r}: errors ${e1.value}/${e2.value}; final ${n} (lost ${100 - n})`);
  }
  check(lostRounds >= 1, `V2 control: the bare provider lost updates in ${lostRounds}/3 rounds (it must lose, else the comparison shows nothing)`);
  await done(x);
  flush('v2');
}

// ---------------------------------------------------------------- races
if (parts.includes('race')) {
  log('=== first-write salt race (PROBE L3): two tabs open a FRESH store at the same moment and write DIFFERENT ids; reload both, read both');
  const x = await startBrowser(); const [p1, p2] = [await open(x), await open(x)];
  const round = async (kind: 'vault' | 'raw', what: 'state' | 'signing', i: number) => {
    const db = `race-${kind}-${what}-${i}`;
    if (kind === 'vault') {
      const go = (p: any, id: string, addr: string, hex: string) => ev(p, 'open', db, what === 'signing' ? 'include' : 'off').then((o: any) => (o.ok ? (what === 'state' ? ev(p, 'set', A, id, id === 'x' ? 1 : 2) : ev(p, 'setSk', addr, hex)) : o));
      const [w1, w2] = await Promise.all([go(p1, 'x', S1, '11'.repeat(32)), go(p2, 'y', S2, '22'.repeat(32))]);
      await Promise.all([reload(p1), reload(p2)]);
      await ev(p1, 'open', db, what === 'signing' ? 'include' : 'off');
      const [r1, r2] = what === 'state' ? [await ev(p1, 'get', A, 'x'), await ev(p1, 'get', A, 'y')] : [await ev(p1, 'getSk', S1), await ev(p1, 'getSk', S2)];
      return { ok: w1.ok && w2.ok && r1.ok && r2.ok && r1.value !== 'null' && r2.value !== 'null', detail: `${w1.ok ? 'ok' : w1.error} / ${w2.ok ? 'ok' : w2.error} -> ${r1.ok ? r1.value.slice(0, 30) : r1.error} / ${r2.ok ? r2.value.slice(0, 30) : r2.error}` };
    }
    await Promise.all([ev(p1, 'raw.open', db), ev(p2, 'raw.open', db)]);
    const [w1, w2] = what === 'state' ? await Promise.all([ev(p1, 'raw.set', A, 'x', 1), ev(p2, 'raw.set', A, 'y', 2)]) : await Promise.all([ev(p1, 'raw.setSk', S1, '11'.repeat(32)), ev(p2, 'raw.setSk', S2, '22'.repeat(32))]);
    await Promise.all([reload(p1), reload(p2)]); await ev(p1, 'raw.open', db);
    const [r1, r2] = what === 'state' ? [await ev(p1, 'raw.get', A, 'x'), await ev(p1, 'raw.get', A, 'y')] : [await ev(p1, 'raw.getSk', S1), await ev(p1, 'raw.getSk', S2)];
    return { ok: w1.ok && w2.ok && r1.ok && r2.ok && r1.value !== 'null' && r2.value !== 'null', detail: `${w1.ok ? 'ok' : w1.error} / ${w2.ok ? 'ok' : w2.error} -> ${r1.ok ? r1.value.slice(0, 30) : r1.error} / ${r2.ok ? r2.value.slice(0, 30) : r2.error}` };
  };
  const res: Record<string, number> = {};
  for (const what of ['state', 'signing'] as const) for (const kind of ['vault', 'raw'] as const) {
    let bad = 0;
    for (let i = 1; i <= 10; i++) { const r = await round(kind, what, i); if (!r.ok) bad++; if (!r.ok || i === 1) log(`  ${kind} ${what} round ${i}: ${r.detail}${r.ok ? '' : '  <- LOST/UNREADABLE'}`); }
    res[`${kind}-${what}`] = bad;
    log(`  ${kind === 'vault' ? 'vault        ' : 'bare control '} ${what.padEnd(8)} ${bad}/10 rounds with a lost or unreadable first write`);
  }
  check(res['vault-state'] === 0, `salt race, state sub-store, vault: ${res['vault-state']}/10 (bare Level control: ${res['raw-state']}/10)`);
  check(res['vault-signing'] === 0, `salt race, signing-key sub-store ('include'), vault: ${res['vault-signing']}/10 (bare Level control: ${res['raw-signing']}/10)`);
  log(`  controls: state ${res['raw-state']}/10, signing keys ${res['raw-signing']}/10 (reported as measured; PROBE-W0 L3 saw 10/10 for state)`);
  await done(x);
  flush('race');
}

// ---------------------------------------------------------------- V3
if (parts.includes('v3')) {
  log('=== V3: plaintext markers (string, 24 bytes, bigint, signing key hex) written through the vault; scan in-page IndexedDB/web storage dump and every profile file (utf8, utf16le/be, hex, base64, raw bytes) alive, after SIGKILL, after restart');
  const BYTES_HEX = M.bytes.toString('hex');
  const u16 = (s: string, be: boolean) => { const x = Buffer.from(s, 'utf16le'); return be ? x.swap16() : x; };
  const patterns: { name: string; buf: Buffer }[] = [];
  for (const [n, s] of [['str', M.str], ['bigint-dec', M.big.toString()], ['bytes-hex', BYTES_HEX], ['bytes-b64', M.bytes.toString('base64')], ['sk-hex', M.sk]] as const) {
    patterns.push({ name: `${n}/utf8`, buf: Buffer.from(s, 'utf8') }, { name: `${n}/utf16le`, buf: u16(s, false) }, { name: `${n}/utf16be`, buf: u16(s, true) });
  }
  patterns.push({ name: 'bytes/raw', buf: M.bytes }, { name: 'sk/raw', buf: Buffer.from(M.sk, 'hex') });
  const walk = (dir: string, acc: string[] = []) => { for (const n of readdirSync(dir)) { const p = path.join(dir, n); let st; try { st = statSync(p); } catch { continue; } if (st.isDirectory()) walk(p, acc); else if (st.isFile()) acc.push(p); } return acc; };
  const countIn = (hay: Buffer, needle: Buffer) => { let c = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1) { c++; i += needle.length; } return c; };
  const scanFiles = (profile: string) => { const files = walk(profile); let total = 0, bytes = 0; const hits: string[] = []; const idb = files.filter((f) => /IndexedDB|[\\/]idb[\\/]/.test(f)); for (const f of files) { let buf: Buffer; try { buf = readFileSync(f); } catch { continue; } bytes += buf.length; for (const p of patterns) { const c = countIn(buf, p.buf); if (c) { total += c; hits.push(`${path.relative(profile, f)} ${p.name} x${c}`); } } } return { files: files.length, bytes, idbFiles: idb.length, idbBytes: idb.reduce((a, f) => a + statSync(f).size, 0), total, hits }; };
  const scanText = (text: string) => { const hay = Buffer.from(text, 'utf8'); let total = 0; for (const p of patterns.filter((q) => q.name.endsWith('/utf8'))) total += countIn(hay, p.buf); return total; };
  const runOne = async (label: 'vault' | 'control') => {
    let x = await startBrowser(); const p = await open(x);
    const w = label === 'vault' ? await ev(p, 'storeMarkers', 'v3db') : await ev(p, 'storePlain');
    log(`  [${label}] wrote markers: ${JSON.stringify(w.ok ? w.value : w.error)}`);
    const d = await ev(p, 'dump'); const t = scanText(d.text);
    const alive = scanFiles(x.profile);
    log(`  [${label}] in-page dump: ${d.records} IndexedDB records (${d.summary.slice(0, 200)}) -> hits ${t}; profile files alive: ${alive.files} files / ${alive.bytes} bytes (IndexedDB ${alive.idbFiles} files / ${alive.idbBytes} bytes) -> hits ${alive.total}${alive.hits.length ? ' [' + alive.hits.slice(0, 4).join('; ') + ']' : ''}`);
    const profile = x.profile; await kill(x);
    const killed = scanFiles(profile);
    log(`  [${label}] after SIGKILL: ${killed.files} files / ${killed.bytes} bytes (IndexedDB ${killed.idbBytes} bytes) -> hits ${killed.total}${killed.hits.length ? ' [' + killed.hits.slice(0, 4).join('; ') + ']' : ''}`);
    let after = 0, back: any = null;
    if (label === 'vault') {
      x = await startBrowser(profile); const p2 = await open(x); back = await ev(p2, 'readMarkers', 'v3db');
      const d2 = await ev(p2, 'dump'); await kill(x); const c2 = scanFiles(profile); after = scanText(d2.text) + c2.total;
      log(`  [${label}] after restart: markers read back through the vault ${JSON.stringify(back.ok ? back.value : back.error)}; dump + files -> hits ${after}`);
    }
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* temp */ }
    return { w, dump: t, records: d.records, alive: alive.total, killed: killed.total, idbBytes: killed.idbBytes, after, back };
  };
  log(`  markers: ${M.str} | bytes hex ${BYTES_HEX} | bigint ${M.big} | signing key ${M.sk.slice(0, 12)}…; ${patterns.length} patterns`);
  const v = await runOne('vault'); const c = await runOne('control');
  check(v.w.ok && v.w.value.readBack && v.w.value.sk, 'V3: markers stored and read back through the vault');
  check(v.records >= 8 && v.idbBytes > 0, `V3: the store had records to inspect (${v.records} IndexedDB records, ${v.idbBytes} bytes on disk)`);
  check(v.dump + v.alive + v.killed + v.after === 0, `V3: plaintext marker hits in the vault profile = ${v.dump + v.alive + v.killed + v.after} (dump ${v.dump}, files alive ${v.alive}, after SIGKILL ${v.killed}, after restart ${v.after})`);
  check(v.back?.ok && v.back.value === true, 'V3: after restart the markers still read back (the 0 is not an empty store)');
  check(c.dump >= 1 && c.alive + c.killed >= 1, `V3 control (plaintext IndexedDB): dump hits ${c.dump}, file hits alive/after SIGKILL ${c.alive}/${c.killed} (the scanner can see them)`);
  flush('v3');
}

server.close();
console.log(failed ? `FAIL vault browser: ${failed} check(s) failed` : `ok vault browser: ${parts.join(', ')}`);
process.exit(failed ? 1 : 0);
