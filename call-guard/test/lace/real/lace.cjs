// Drives the store build of Lace in a Chromium with a debugging port (README.md). Real wallet, real windows; nothing of Lace is changed.
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? '/opt/node-tools/node_modules/playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), DAEMON = 'http://127.0.0.1:7799', DAPP = process.env.DAPP ?? 'http://localhost:3000';
const PW = process.env.LACE_PW ?? 'Lace-Test-9431-devnet!'; // a throw-away wallet of a local devnet
const ask = async (p, body) => (await fetch(DAEMON + p, body === undefined ? {} : { method: 'POST', body })).json();
exports.sleep = sleep; exports.ask = ask;
const t0 = Date.now(); const lines = []; exports.lines = lines;
exports.log = (...a) => { const l = `${((Date.now() - t0) / 1000).toFixed(1).padStart(7)}s ${a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')}`; lines.push(l); console.log(l); };
exports.lace = async () => {
  const b = await chromium.connectOverCDP(process.env.CDP ?? 'http://127.0.0.1:9335'), c = b.contexts()[0];
  /** Lace's own windows that ask the person something. */
  const windows = () => c.pages().filter((p) => /#\/.*(prove|authorize|sign|unlock|transaction)/i.test(p.url()));
  /** The password sheet of a request that was abandoned stays over every later window: it is cancelled. */
  const noSheet = async (w) => { const x = w.getByTestId('authentication-prompt-button-cancel'); if (await x.isVisible().catch(() => false)) { await x.click({ timeout: 2000 }).catch(() => {}); await sleep(700); } };
  const waitWindow = async (ms = 15_000) => { for (const end = Date.now() + ms; Date.now() < end;) { const w = windows()[0]; if (w && await w.getByTestId('dapp-connector-primary-button').isVisible().catch(() => false)) { await noSheet(w); return w; } await sleep(50); } return null; };
  /** A page of the DApp, connected: window.A is Lace's ConnectedAPI. */
  const dapp = async (fresh = false) => {
    let p = fresh ? null : c.pages().find((x) => x.url().startsWith(DAPP)); if (!p) { p = await c.newPage(); await p.goto(DAPP); }
    await connect(p); return p;
  };
  const connect = async (p) => {
    await p.waitForFunction(() => Object.values(window.midnight ?? {}).some((x) => x.rdns === 'io.lace.wallet'), null, { timeout: 20_000 });
    if (await p.evaluate(() => !window.A)) {
      await p.evaluate(() => { const w = Object.values(window.midnight).find((x) => x.rdns === 'io.lace.wallet'); window.R = 'wait'; w.connect('undeployed').then((a) => { window.A = a; window.R = 'ok'; }, (e) => { window.R = { code: e.code, message: e.message }; }); });
      for (let i = 0; i < 120 && await p.evaluate(() => window.R === 'wait'); i++) { const w = windows().find((x) => /authorize/i.test(x.url())); if (w) await authorize(w); await sleep(100); }
      const r = await p.evaluate(() => window.R); if (r !== 'ok') throw new Error(`connect: ${JSON.stringify(r)}`);
    }
    await p.evaluate(() => { window.O ??= {}; });
  };
  const authorize = async (w) => { try { await noSheet(w); await w.getByTestId('dropdown-button').click({ timeout: 3000 }); await sleep(600); await w.getByTestId(`dropdown-menu-item-${process.env.LACE_ACCOUNT ?? 0}`).click(); await sleep(300); await w.getByTestId('dapp-connector-primary-button').click(); } catch { /* gone, or not ready */ } };
  /** Calls a method of the connected API and keeps what it answered under k: no waiting here. */
  const start = (p, k, method, ...args) => p.evaluate(([k, m, args]) => { window.O ??= {}; const t = performance.now(), o = window.O[k] = { pending: true }; window.A[m](...args).then((v) => { window.O[k] = { ok: true, v, ms: Math.round(performance.now() - t) }; }, (e) => { window.O[k] = { ok: false, ms: Math.round(performance.now() - t), name: e?.name, type: e?.type, code: e?.code, message: String(e?.message).slice(0, 160) }; }); }, [k, method, args]);
  const get = async (p, k) => p.evaluate((k) => window.O[k], k);
  const answer = async (p, k, ms = 60_000) => { for (const end = Date.now() + ms; Date.now() < end;) { const o = await get(p, k); if (o && !o.pending) return o; await sleep(100); } return { pending: true, ms }; };
  const brief = (o) => (o?.pending ? `no answer${o.ms ? ` in ${o.ms} ms` : ''}` : o?.ok ? `ok (${o.ms} ms)` : `${o?.type ?? o?.name}/${o?.code} "${o?.message}" (${o?.ms} ms)`);
  const approve = async (w) => { await w.getByTestId("dapp-connector-primary-button").click({ timeout: 5000 }); const i = w.locator('input[type=password]').first(); await i.waitFor({ timeout: 10_000 }); await i.fill(PW, { timeout: 5000 }); await i.press("Enter", { timeout: 5000 }).catch(() => {}); };
  const deny = (w) => w.getByTestId('dapp-connector-secondary-button').click({ timeout: 5000 });
  const landed = async (hex) => { const { ids } = await ask('/ids', hex); return ask(`/seen?id=${ids[0]}`); };
  return { b, c, windows, waitWindow, dapp, connect, start, get, answer, brief, approve, deny, landed };
};
