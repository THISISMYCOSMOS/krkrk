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
  if (process.argv[4] !== 'noconnect' && !['connect', 'accounts'].includes(scene)) p = await L.dapp();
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
  const connectAs = async (q, net, answer) => { const r = q.evaluate(async (n) => { const e = Object.values(window.midnight).find((x) => x.rdns === 'io.lace.wallet'); window.W = { connect: (x) => e.connect(x) }; try { window.B = await window.W.connect(n); return { ok: true, value: Object.keys(window.B) }; } catch (x) { return { ok: false, error: { ctor: x.constructor?.name, isError: x instanceof Error, name: x.name, own: { type: x.type, code: x.code, reason: x.reason, message: x.message } } }; } }, net); if (answer) for (let i = 0; i < 100; i++) { const w = L.windows().find((x) => /authorize/i.test(x.url())); if (w && await w.getByTestId('dapp-connector-secondary-button').isVisible().catch(() => false)) { await (answer === 'deny' ? L.deny(w) : w.close()).catch(() => {}); break; } await sleep(100); } return Promise.race([r, sleep(30_000).then(() => ({ pending: true, ms: 30_000 }))]); };
  const site = async (url) => { const q = await L.c.newPage(); await q.goto(url); await q.waitForFunction(() => Object.values(window.midnight ?? {}).some((x) => x.rdns === 'io.lace.wallet'), null, { timeout: 20_000 }); return q; };
  if (scene === 'connect') for (let i = 0; i < N; i++) { // the network the page asks for is not the one Lace is on; the person says no, or closes the window
    const q = await site('http://localhost:3000'); for (const net of ['preview', 'mainnet', 'no-such-network']) put({ scene: `connect, ${net}`, method: 'connect', ms: 0, ...await connectAs(q, net) }); await q.close();
    for (const how of ['deny', 'close']) { const r = await site('http://127.0.0.1:3000'); put({ scene: 'connect, refused by the person', how, method: 'connect', ms: 0, ...await connectAs(r, 'undeployed', how) }); await r.close(); for (const w of L.windows()) await w.close(); }
  }
  if (scene === 'proving') for (let i = 0; i < N; i++) { // the prover the wallet lends: no keys for that circuit; garbage as the preimage
    const say = async (name, what) => { const r = await p.evaluate(async (what) => { const cap = (e, d = 0) => (e === null || typeof e !== 'object' ? { primitive: typeof e, value: String(e).slice(0, 400) } : { ctor: e.constructor?.name, isError: e instanceof Error, name: e.name, own: { ...Object.fromEntries(Object.getOwnPropertyNames(e).filter((k) => k !== 'stack' && k !== 'cause').map((k) => [k, typeof e[k] === 'object' ? JSON.parse(JSON.stringify(e[k])) : e[k]])) }, ...(e.cause !== undefined && d < 5 ? { cause: cap(e.cause, d + 1) } : {}) }); const t = performance.now(), none = async () => { throw new Error('no keys here'); }, some = async () => new Uint8Array(64); const keys = what === 'none' ? { getProverKey: none, getVerifierKey: none, getZKIR: none } : { getProverKey: some, getVerifierKey: some, getZKIR: some }; try { const v = await window.A.getProvingProvider(keys); const x = await v.prove(new Uint8Array([1, 2, 3, 4]), 'whole'); return { ok: true, ms: performance.now() - t, value: x?.length }; } catch (e) { return { ok: false, ms: Math.round(performance.now() - t), error: cap(e) }; } }, what); put({ scene: name, method: 'getProvingProvider().prove', ...r }); };
    await say('proving, no keys', 'none'); await say('proving, keys and preimage are garbage', 'garbage');
  }
  /** Settings of Lace, scrolled to an item and opened. */
  const setting = async (id) => { const x = await own(); await x.setViewportSize({ width: 1400, height: 950 }).catch(() => {}); await unlock(x, undefined).catch(() => {}); await x.getByTestId('settings-tab-btn').click(); await sleep(1500); const i = x.getByTestId(`option-list-item-${id}`); await i.scrollIntoViewIfNeeded(); await i.click(); await sleep(1500); return x; };
  const again = async () => { await p.evaluate(() => { delete window.A; }); await L.connect(p); };
  if (scene === 'removed') for (let i = 0; i < N; i++) { // the person takes the site off Lace's list while the page is open
    await again(); const { hex } = await ask('/call');
    const x = await setting('authorized-dapps'), t = await x.getByText(new URL(p.url()).origin, { exact: true }).last().boundingBox(); await x.mouse.click(1344, t.y - 2); await sleep(2000); const go = x.getByText(/^(Remove|Disconnect|Delete|Confirm|Revoke).*/).last(); if (await go.isVisible().catch(() => false)) { log('confirms:', await go.innerText()); await go.click(); await sleep(1500); } log('still on the list:', await x.getByText(new URL(p.url()).origin, { exact: true }).last().isVisible().catch(() => false)); await x.close();
    await all('site removed'); const b = await Promise.race([balance(hex, 'approve', 'site removed'), sleep(40_000)]); void b; await plain('site removed', 'submitTransaction', '00');
  }
  if (scene === 'moved') for (let i = 0; i < N; i++) { // Lace is put on another network while the page is open, and back
    await again(); const { hex } = await ask('/call'), to = async (names) => { const x = await setting('network'); for (const n of [...names, 'Confirm']) { await x.getByText(n, { exact: true }).last().click(); await sleep(900); } await sleep(4000); await x.close(); };
    await to(['Testnet', process.env.NET ?? 'Preview']); await all('wallet moved to another network'); await balance(hex, 'approve', 'wallet moved to another network'); await plain('wallet moved to another network', 'submitTransaction', '00');
    await to(['Testnet', 'Undeployed']); await all('wallet moved back');
  }
  if (scene === 'accounts') for (let i = 0; i < N; i++) { // two Midnight accounts in one wallet: whose addresses does the page get, and does the page hold what it was given?
    const who = async (q) => { const a = await call(q, 'getShieldedAddresses'), u = await call(q, 'getUnshieldedAddress'); return a.ok && u.ok ? { coin: a.value.shieldedCoinPublicKey.slice(-12), unshielded: u.value.unshieldedAddress.slice(-12) } : { error: (a.error ?? u.error)?.own?.message }; };
    /** The page connects and the person picks the nth account in the window. */
    const pick = async (q, n) => { const r = q.evaluate(async () => { const e = Object.values(window.midnight).find((x) => x.rdns === 'io.lace.wallet'); try { window.A = await e.connect('undeployed'); return true; } catch (x) { return x.message; } }); let asked = false; for (let k = 0; k < 150; k++) { const w = L.windows().find((x) => /authorize/i.test(x.url())); if (w && await w.getByTestId('dropdown-button').isVisible().catch(() => false)) { asked = true; await w.getByTestId('dropdown-button').click(); await sleep(700); await w.getByTestId(`dropdown-menu-item-${n}`).click(); await sleep(400); await w.getByTestId('dapp-connector-primary-button').click().catch(() => {}); break; } if (await Promise.race([r.then(() => true), sleep(100)])) break; } return { ok: await r, asked }; };
    const q1 = await site('http://localhost:3000'), q2 = await site('http://localhost:3000'); await q1.evaluate(() => { window.EV = []; for (const k of ['midnight#accountChanged', 'accountsChanged', 'accountChanged', 'networkChanged', 'disconnect']) window.addEventListener(k, () => { window.EV.push(k); }); });
    const c1 = await pick(q1, 0), first = await who(q1), x = await own(); await sleep(2500);
    const shown = () => x.getByTestId('account-card-account-name').allInnerTexts().catch(() => []); await x.getByTestId('pagination-next-button').click().catch((e) => log(e.message.slice(0, 80))); await sleep(2500); const afterShown = await who(q1), ui = await shown();
    const c2 = await pick(q2, 1), second = await who(q2), old = await who(q1), ev = await q1.evaluate(() => window.EV.length); await pick(q2, 0); const back = await who(q1);
    put({ scene: 'accounts', method: 'connect', ok: true, ms: 0, value: { first, asked: [c1.asked, c2.asked], 'after another account is shown in Lace': afterShown, ui, 'the other tab, account 2': second, 'the first tab then': old, 'and back': back, same: { shown: first.coin === afterShown.coin, oldTab: first.coin === old.coin }, events: ev } }); log(JSON.stringify({ first, afterShown, second, old, back, ev, ui }));
    await x.close(); await q1.close(); await q2.close();
  }
  if (scene === 'reading') await all(process.env.AS ?? 'reading');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
