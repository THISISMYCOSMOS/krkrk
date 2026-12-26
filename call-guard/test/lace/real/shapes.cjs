// What the store build of Lace really answers, word for word, scene by scene (README.md). Raw: every field of the error as the page gets it.
//   node test/lace/real/shapes.cjs <scene> [times]      appends to test/lace/real/shapes.raw.jsonl (OUT=... for another place)
// The page is a blank one: no call-guard. shapes.make.cjs makes shapes.json of the raw lines.
const { appendFileSync } = require('node:fs'), path = require('node:path'), { lace, log, ask, sleep } = require('./lace.cjs');
const OUT = process.env.OUT ?? path.join(__dirname, 'shapes.raw.jsonl');
const put = (o) => { appendFileSync(OUT, `${JSON.stringify(o)}\n`); log(o.scene, o.method, o.ok ? `ok ${JSON.stringify(o.value ?? null).slice(0, 200)}` : o.pending ? `no answer in ${o.ms} ms` : JSON.stringify(o.error).slice(0, 420), `${o.ms} ms`); };
/** Calls window.A[method] and keeps everything the page can see of the answer. */
const call = (p, method, ...args) => p.evaluate(async ([m, a, ms]) => {
  const cap = (e, d = 0) => { if (e === null || typeof e !== 'object') return { primitive: typeof e, value: String(e).slice(0, 600) }; const o = {}; for (const k of Object.getOwnPropertyNames(e)) if (k !== 'stack' && k !== 'cause') o[k] = typeof e[k] === 'object' && e[k] !== null ? JSON.parse(JSON.stringify(e[k], (q, v) => (q === 'txData' ? '<the bytes of the transaction>' : typeof v === 'bigint' ? String(v) : v)) ?? 'null') : e[k]; return { ctor: e.constructor?.name, isError: e instanceof Error, name: e.name, own: o, ...(e.cause !== undefined && d < 6 ? { cause: cap(e.cause, d + 1) } : {}) }; };
  const t = performance.now(), took = () => Math.round(performance.now() - t), late = new Promise((r) => setTimeout(() => r({ pending: true, ms }), ms));
  return Promise.race([late, (async () => { try { const v = await window.A[m](...a); return { ok: true, ms: took(), value: JSON.parse(JSON.stringify(v ?? null, (_, x) => (typeof x === 'bigint' ? `${x}n` : x))) }; } catch (e) { return { ok: false, ms: took(), error: cap(e) }; } })()]);
}, [method, args, Number(process.env.WAIT ?? 90_000)]);
module.exports = { call, put, OUT };
if (require.main === module) (async () => {
  const L = await lace(), scene = process.argv[2], N = Number(process.argv[3] ?? 3); let p;
  const hexOf = async () => { const j = await ask('/call'); if (!j.hex) throw new Error(JSON.stringify(j)); return j.hex; };
  /** balances, with the person approving (or denying, or closing) the window. */
  const balance = async (hex, how = 'approve', name = scene) => { const r = call(p, 'balanceUnsealedTransaction', hex), w = await L.waitWindow(); if (w) await (how === 'approve' ? L.approve(w) : how === 'deny' ? L.deny(w) : w.close()).catch((e) => log('window:', e.message.slice(0, 100))); const a = await r; put({ scene: name, step: 'balance', how, window: !!w, method: 'balanceUnsealedTransaction', ...a, ...(a.ok ? { value: `${a.value.tx.length / 2} bytes` } : {}) }); return a; };
  const plain = async (name, m, ...a) => { const r = await call(p, m, ...a); put({ scene: name, method: m, ...r }); return r; };
  if (process.argv[4] !== 'noconnect') p = await L.dapp();
  for (const w of L.windows()) await w.close();
  if (scene === 'balance') for (let i = 0; i < N; i++) { await plain(process.env.AS ?? scene, 'getDustBalance'); await balance(await hexOf(), process.env.HOW ?? 'approve', process.env.AS ?? scene); }
  /** Stops Lace's service worker, as the browser does with an idle one. Lace's own pages are closed first: they would wake it at once. */
  const stopWorker = async () => { for (const x of L.c.pages()) if (x.url().startsWith('chrome-extension://')) await x.close(); const b = await L.b.newBrowserCDPSession(), { targetInfos } = await b.send('Target.getTargets'), w = targetInfos.filter((x) => x.type === 'service_worker' && x.url.startsWith('chrome-extension://')); for (const x of w) await b.send('Target.closeTarget', { targetId: x.targetId }); return w.length; };
  const reading = ['getConnectionStatus', 'getConfiguration', 'getDustBalance', 'getShieldedAddresses', 'getUnshieldedAddress'], all = async (name, note = {}) => { for (const m of reading) { const r = await call(p, m); put({ scene: name, method: m, ...note, ...r }); } };
  const own = async () => { const x = await L.c.newPage(); await x.goto('chrome-extension://gafhhkghbfjjkeiendhlofajokpaflmk/expo/index.html'); return x; };
  const unlock = async (x, pw = process.env.LACE_PW ?? 'Lace-Test-9431-devnet!') => { const i = x.locator('input[type=password]').first(); if (!await i.waitFor({ timeout: 8000 }).then(() => true, () => false)) return false; await i.fill(pw); await i.press('Enter'); await sleep(3000); return true; };
  if (scene === 'worker') for (let i = 0; i < N; i++) { // the browser stopped Lace's worker between two questions: the page still holds the API it was given
    const { hex } = await ask('/call'); log('workers stopped:', await stopWorker()); await sleep(1500);
    await all('worker-restarted', { at: 'locked?' }); await balance(hex, 'approve', 'worker-restarted'); await plain('worker-restarted', 'submitTransaction', '00');
    const x = await own(); log('it asked for the password:', await unlock(x)); await all('worker-restarted, unlocked', {}); await balance(hex, 'approve', 'worker-restarted, unlocked'); await plain('worker-restarted, unlocked', 'submitTransaction', '00');
    await p.evaluate(() => { delete window.A; }); await L.connect(p); await plain('worker-restarted, connected again', 'getDustBalance'); await x.close();
  }
  const balanced = async (hex) => { const r = p.evaluate((h) => window.A.balanceUnsealedTransaction(h).then((x) => x.tx, (e) => { throw new Error(JSON.stringify({ m: e.message, c: e.cause })); }), hex), w = await L.waitWindow(); await L.approve(w); return r; };
  if (scene === 'submit') for (let i = 0; i < N; i++) { // landed; the same bytes once more; two with the same proof balanced before the first landed
    const tx = await balanced(await hexOf()); const a = await call(p, 'submitTransaction', tx); put({ scene: 'submit', method: 'submitTransaction', ...a, seen: await L.landed(tx) });
    await plain('submit, the same bytes again', 'submitTransaction', tx); put({ scene: 'after the refusal', method: 'chain', ok: true, ms: 0, value: await L.landed(tx) });
    await plain('submit, not a transaction', 'submitTransaction', '00');
    const bad = tx.slice(0, -40) + (tx.slice(-40).startsWith('0') ? '1' : '0') + tx.slice(-39); await plain('submit, one byte changed', 'submitTransaction', bad);
  }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
