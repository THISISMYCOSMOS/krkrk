// Criterion 6 (docs/COMPLETION-CRITERIA-V6.md): eight scenes over the real Lace, five times each. test/measure/lace.ts puts up what it needs.
//   DAPP=http://localhost:3100 node test/lace/real/eight.cjs <scene> [times]
//   call: a call, approved.   refuse: refused in Lace's window, then pressed again.   locked: Lace is locked when it is pressed.   tab: the tab is closed after the approval.
//   window: Lace's window is closed without an answer.   two: pressed twice in a row.   cut: the node goes silent after the approval, and comes back.
//   newdevice: the site's storage is wiped (for the app: a new profile; the wallet stays) and the recovery code brings the state back.
// A line per round, "ROUND {json}": lost (the state is not the chain's), twice (more landed than was asked), silent (no answer, or none within LIMIT, or one without a
// sentence), falseRefusal ("refused" and the person had not refused). The contract can be used only by who holds the newest state, so a lost one shows.
const { lace, log, sleep } = require('./lace.cjs');
const LACE = process.env.LACE_ID ?? 'gafhhkghbfjjkeiendhlofajokpaflmk', PW = process.env.LACE_PW ?? 'Lace-Test-9431-devnet!', SITE = process.env.DAPP ?? 'http://localhost:3100', GATE = 'http://127.0.0.1:29945', LIMIT = 150_000;
const [, , scene, times = '5'] = process.argv, REFUSED = ['wallet-refused', 'refused-landed'];
(async () => {
  const L = await lace(), T = (p, k, ...a) => p.evaluate(([k, a]) => (typeof window.T[k] === 'function' ? window.T[k](...a) : window.T[k]), [k, a]), store = scene === 'newdevice' ? 'http://localhost:8787/backup' : undefined, o = { check: true, ...(store ? { store } : {}) };
  /** The person at Lace's windows. how: approve | deny | close, for the next window only; after that approve. */
  const me = { how: 'approve', seen: 0, stop: false }; let hand = null;
  const person = (async () => { while (!me.stop) { const x = L.windows()[0]; if (!x) { await sleep(60); continue; } if (/authorize/i.test(x.url())) { await sleep(300); if (L.windows().some((w) => /authorize/i.test(w.url()))) { try { await x.getByTestId('dropdown-button').click({ timeout: 2000 }); await sleep(500); await x.getByTestId('dropdown-menu-item-0').click({ timeout: 2000 }); await sleep(300); await x.getByTestId('dapp-connector-primary-button').click({ timeout: 2000 }); } catch { /* the page's own connect() was first */ } } continue; }
    const w = await L.waitWindow(400); if (!w) { const i = x.locator('input[type=password]').first(); if (await i.isVisible().catch(() => false)) { await i.fill(PW).catch(() => {}); await i.press('Enter').catch(() => {}); await sleep(800); } continue; } const how = me.how; me.how = 'approve'; me.seen++; if (hand) await hand(); try { if (how === 'deny') await L.deny(w); else if (how === 'close') await w.close(); else await L.approve(w); } catch { /* gone */ } await sleep(500); } })();
  const closeAll = async () => { const B = await L.b.newBrowserCDPSession(); for (const t of (await B.send('Target.getTargets')).targetInfos) if (t.url.startsWith(SITE)) await B.send('Target.closeTarget', { targetId: t.targetId }).catch(() => {}); await B.detach(); await sleep(300); };
  const open = async () => { await closeAll(); const p = await L.dapp(true); await p.waitForFunction(() => !!window.T, null, { timeout: 60_000 }); return { p, first: await T(p, 'start', o) }; };
  const kill = async () => { for (const x of L.c.pages()) if (x.url().startsWith('chrome-extension://')) await x.close(); const b = await L.b.newBrowserCDPSession(); for (const t of (await b.send('Target.getTargets')).targetInfos) if (t.type === 'service_worker' && t.url.includes(LACE)) await b.send('Target.closeTarget', { targetId: t.targetId }).catch(() => {}); await b.detach(); await sleep(1500); };
  const unlock = async () => { const x = await L.c.newPage(); await x.goto(`chrome-extension://${LACE}/expo/index.html`); const i = x.locator('input[type=password]').first(); await i.waitFor({ timeout: 9000 }).catch(() => {}); if (await i.isVisible().catch(() => false)) { await i.fill(PW); await i.press('Enter'); await sleep(4000); } return x; };
  const press = (p) => { const t = Date.now(); return Promise.race([T(p, 'press'), sleep(LIMIT).then(() => ({ ok: false, silent: true }))]).then((r) => ({ ...r, ms: Date.now() - t }), (e) => ({ ok: false, silent: true, error: String(e.message), ms: Date.now() - t })); };
  const said = (r) => (r.ok ? 'ok' : r.silent ? 'NOTHING' : `${r.status} ${r.code}`), marked = async (p, kind, ms = 90_000) => { for (const end = Date.now() + ms; Date.now() < end;) { if ((await T(p, 'log')).some((m) => m.kind === kind)) return true; await sleep(50); } return false; };
  const settled = async (p, a, ms = 240_000) => { let b; for (const end = Date.now() + ms; Date.now() < end;) { b = await T(p, 'books', a); if (b.chain === b.device && !b.open.length) return b; await T(p, 'recover'); await sleep(3000); } return b; };
  { const w = await unlock(); await sleep(3000); await w.close().catch(() => {}); } // a wallet that was just started is locked
  let bad = 0, p, a, code = '';
  ({ p } = await open()); if (store) { const s = await T(p, 'setUp'); if (!s.ok || !s.confirmed) throw new Error(`setUp: ${JSON.stringify(s)}`); code = s.code; }
  let made = await T(p, 'deploy'); if (made.status === 'already-done') made = await T(p, 'deploy'); /* one of a scene that was stopped: told now */ if (!made.ok) throw new Error(`deploy: ${JSON.stringify(made)}`); a = made.address;
  for (let n = 1; n <= Number(times); n++) {
    const was = await T(p, 'books', a), told = [], r = { scene, n, lost: 0, twice: 0, silent: 0, falseRefusal: 0 }; let most = 1, refusedByMe = false; // most: how many calls may have landed when it is over
    const hear = (x) => { told.push(`${said(x)} ${Math.round(x.ms / 1000)}s`); if (x.silent || (!x.ok && !x.text)) r.silent++; if (REFUSED.includes(x.code) && !refusedByMe) r.falseRefusal++; return x; };
    const again = async () => { most++; return hear(await press(p)); }, back = async () => { const { p: q, first } = await open(); p = q; const j = await T(p, 'join', a); if (!j.ok) throw new Error(`join: ${JSON.stringify(j)}`); told.push(`opened ${JSON.stringify(first.recovered)}`); };
    if (scene === 'call') hear(await press(p));
    else if (scene === 'refuse') { me.how = 'deny'; refusedByMe = true; const x = hear(await press(p)); if (x.ok) throw new Error('it went through'); refusedByMe = false; if (!(await again()).ok) r.silent++; most = 1; }
    else if (scene === 'locked') { await kill(); const x = hear(await press(p)); const w = await unlock(); await w.close().catch(() => {}); if (!x.ok) { if (!(await again()).ok) { await back(); await again(); } } }
    else if (scene === 'tab') { const x = press(p).catch(() => {}); if (!await marked(p, 'approved')) throw new Error('never approved'); await closeAll(); void x; await back(); await settled(p, a); await again(); }
    else if (scene === 'window') { me.how = 'close'; refusedByMe = true; const x = hear(await press(p)); refusedByMe = false; if (!x.ok) await again(); }
    else if (scene === 'two') { most = 2; const x = press(p), y = press(p); hear(await x); hear(await y); }
    else if (scene === 'cut') { hand = async () => { hand = null; await fetch(`${GATE}/silent`); }; const x = press(p); void (async () => { await sleep(45_000); await fetch(`${GATE}/back`); })(); hear(await x); await sleep(1000); await fetch(`${GATE}/back`); hand = null; await sleep(8000); await settled(p, a); await again(); }
    else if (scene === 'newdevice') { hear(await press(p)); await closeAll(); const B = await L.b.newBrowserCDPSession(), q = await L.c.newPage(); const s = await L.c.newCDPSession(q); await s.send('Storage.clearDataForOrigin', { origin: SITE, storageTypes: 'all' }); await q.close(); await B.detach(); ({ p } = await open()); const none = await T(p, 'join', a); if (none.ok) throw new Error('the storage was not wiped'); const got = await T(p, 'restore', code); told.push(`code: ${got.code}`); if (!got.ok) r.lost = 1; const j = await T(p, 'join', a); if (!j.ok) { r.lost = 1; told.push(`join ${j.code}`); } else await again(); }
    else throw new Error('call | refuse | locked | tab | window | two | cut | newdevice');
    const b = await settled(p, a), landed = b.chain - was.chain; if (b.chain !== b.device || b.open.length) r.lost = 1; if (landed > most) r.twice = 1; if (landed < 1) r.lost = 1; // every scene ends with a call that has to go through
    await T(p, 'seen').catch(() => {}); bad += r.lost + r.twice + r.silent + r.falseRefusal; console.log(`ROUND ${JSON.stringify({ ...r, landed, chain: b.chain, device: b.device, told })}`);
  }
  me.stop = true; await person; await closeAll(); log(`${scene}: ${times} round(s), ${bad} wrong, ${me.seen} windows of Lace`); process.exit(bad ? 1 : 0);
})().catch(async (e) => { await fetch(`${GATE}/back`).catch(() => {}); console.error(String(e.stack).slice(0, 900)); process.exit(2); });
