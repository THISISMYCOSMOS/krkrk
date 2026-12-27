// The start path over the real Lace, for what docs/fixes/y-real.md found there (README.md). Counts what every press said; the last line of a scene is the count.
//   DAPP=http://localhost:3100 node scenes.cjs worker|picked|next|steps|refused|nodust <times> [store]
const { lace, log, sleep } = require('./lace.cjs');
const LACE = process.env.LACE_ID ?? 'gafhhkghbfjjkeiendhlofajokpaflmk', PW = process.env.LACE_PW ?? 'Lace-Test-9431-devnet!';
const [, , scene, times = '3', store = 'http://localhost:8787/backup'] = process.argv, N = Number(times), SITE = process.env.DAPP ?? 'http://localhost:3100';
(async () => {
  const L = await lace(), T = (p, k, ...a) => p.evaluate(([k, a]) => (typeof window.T[k] === 'function' ? window.T[k](...a) : window.T[k]), [k, a]);
  /** Presses what a person presses at every window but the account window: that one is `picks`. */
  const person = () => { const w = { stop: false, seen: 0, accounts: 0 }; void (async () => { while (!w.stop) { const x = L.windows()[0]; if (!x) { await sleep(60); continue; }
    if (/authorize/i.test(x.url())) { if (await x.getByTestId('dropdown-button').isVisible().catch(() => false)) { w.accounts++; try { await x.getByTestId('dropdown-button').click({ timeout: 2000 }); await sleep(500); await x.getByTestId(`dropdown-menu-item-${w.picks ?? process.env.LACE_ACCOUNT ?? 0}`).click({ timeout: 2000 }); await sleep(300); await x.getByTestId('dapp-connector-primary-button').click({ timeout: 2000 }); } catch { /* gone */ } } await sleep(300); continue; }
    const y = await L.waitWindow(400); if (!y) continue; w.seen++; try { await L.approve(y); } catch { /* gone */ } await sleep(400); } })(); return w; };
  const closeAll = async () => { const B = await L.b.newBrowserCDPSession(); for (const t of (await B.send('Target.getTargets')).targetInfos) if (t.url.startsWith(SITE)) await B.send('Target.closeTarget', { targetId: t.targetId }); for (const w of L.windows()) await w.close(); await sleep(800); };
  const open = async (o) => { await closeAll(); const p = await L.dapp(true); await p.waitForFunction(() => !!window.T); await T(p, 'start', o); return p; };
  /** The browser stops the worker of Lace: its pages are closed and the worker is ended. */
  const kill = async () => { for (const x of L.c.pages()) if (x.url().startsWith('chrome-extension://')) await x.close(); const b = await L.b.newBrowserCDPSession(); for (const t of (await b.send('Target.getTargets')).targetInfos) if (t.type === 'service_worker') await b.send('Target.closeTarget', { targetId: t.targetId }); await sleep(1200); };
  const unlock = async () => { const x = await L.c.newPage(); await x.goto(`chrome-extension://${LACE}/expo/index.html`); const i = x.locator('input[type=password]').first(); await i.waitFor({ timeout: 9000 }).catch(() => {}); if (await i.isVisible().catch(() => false)) { await i.fill(PW); await i.press('Enter'); await sleep(3500); } return x; };
  const count = {}, saw = (k) => { count[k] = (count[k] ?? 0) + 1; }, said = (r) => (r.ok ? 'ok' : `${r.status} ${r.code}${r.sendAgain ? ' again' : ''}`);
  const show = (what, r) => { log(what, said(r), r.ok ? '' : r.text, `${r.ms} ms`, r.ok ? '' : (r.error ?? '').slice(0, 200)); saw(`${what}: ${said(r)}`); return r; };
  const press = (p, ms = 120_000) => Promise.race([T(p, 'press'), sleep(ms).then(() => ({ ok: false, status: 'silent', code: `${ms / 1000} s`, ms }))]);
  const w = person();
  if (scene === 'worker') { // the worker is stopped, Lace opened again; then a press, on a page that was not told
    const p = await open({ check: true }), d = await T(p, 'deploy'); if (!d.ok) throw new Error(`deploy: ${JSON.stringify(d)}`); show('before', await press(p));
    for (let i = 0; i < N; i++) { await kill(); show('locked', await press(p)); const x = await unlock(), a = w.accounts; show('unlocked, first press', await press(p)); saw(`account windows at that press: ${w.accounts - a}`); show('unlocked, second press', await press(p)); await x.close(); }
    const b = await T(p, 'books', d.address); log('books', b); saw(`uses on the chain ${b.chain}, on this device ${b.device}, open ${b.open.length}`);
  } else if (scene === 'picked') { // the wallet has two accounts, and the person picks the other one in the window that a press opens
    const p = await open({ check: true }), d = await T(p, 'deploy'); if (!d.ok) throw new Error(`deploy: ${JSON.stringify(d)}`);
    for (let i = 0; i < N; i++) for (const pick of [1, 0]) { await kill(); const x = await unlock(); w.picks = pick; const seen = w.seen; show(pick ? 'the other account' : 'the account of this page', await press(p)); if (pick) saw(`windows to approve for the other account: ${w.seen - seen}`); await x.close(); }
    const b = await T(p, 'books', d.address); log('books', b); saw(`uses on the chain ${b.chain}, on this device ${b.device}, open ${b.open.length}`);
  } else if (scene === 'nodust') { // LACE_ACCOUNT=1, an account that has nothing. o.check: false: Lace itself says it, at the balancing; true: seen before the proof
    for (const check of [false, true]) { const p = await open({ check }); for (let i = 0; i < N; i++) { const t = Date.now(), d = await Promise.race([T(p, 'deploy'), sleep(90_000).then(() => ({ ok: false, status: 'silent', code: '90 s' }))]); show(check ? 'no DUST, the wallet given' : 'no DUST, said by Lace', { ...d, ms: Date.now() - t }); } }
  } else if (scene === 'next') { // a call right after its contract was deployed, by the same page
    const p = await open({ check: true }); for (let i = 0; i < N; i++) { const d = await T(p, 'deploy'); show('deploy', { ...d, ms: 0 }); if (d.ok) { const r = await press(p); show('a call at once', r); const b = await T(p, 'books', d.address); saw(`uses on the chain ${b.chain}, on this device ${b.device}`); } }
  } else if (scene === 'steps') { // two steps in one press, the backup in the app's store before each
    const p = await open({ store }), up = await T(p, 'setUp'); log('setUp', { ok: up.ok, code: up.code, text: up.text }); const d = await T(p, 'deploy'); if (!d.ok) throw new Error(`deploy: ${JSON.stringify(d)}`); let prev = 0;
    for (let i = 0; i < N; i++) { const y = await T(p, 'steps', `s${Date.now()}`), b = await T(p, 'books', d.address); show('steps', y); saw(`calls on the chain for the two: ${b.chain - prev}`); prev = b.chain; }
  } else if (scene === 'refused') { // one byte is changed on the way to Lace: the node refuses, and Lace drops what it said
    const p = await open({ check: true }); await p.evaluate(() => { const A = window.A; window.BAD = 0; });
    const d = await T(p, 'deploy'); if (!d.ok) throw new Error(`deploy: ${JSON.stringify(d)}`);
    for (let i = 0; i < N; i++) { await T(p, 'spoil', 1); show('one byte changed', await press(p)); await sleep(500); show('pressed again', await press(p)); const b = await T(p, 'books', d.address); log('books', b); saw(`after both: ${b.chain - i} on the chain`); }
  } else throw new Error('worker | picked | next | steps | refused | nodust');
  w.stop = true; log(`${scene} ×${N}, Lace windows ${w.seen}, account windows ${w.accounts}: ${JSON.stringify(count, null, 1)}`); process.exit(0);
})().catch((e) => { console.error(String(e.stack).slice(0, 900)); process.exit(1); });
