// The few calls of Playwright that the browser suites of this folder use, over WebDriver BiDi, so that they run in a Firefox as it is:
//   FIREFOX=<path of the firefox binary> PLAYWRIGHT_PATH=$PWD/test/firefox/driver.cjs node test/start.browser.ts
// Playwright's own Firefox is a patched one and could not be downloaded here; this drives an unpatched build (conda-forge) with a profile on disk.
// What it is not: a full driver. A call it does not know throws. One CDP call of the suites has a stand-in (Page.crash is Firefox's own
// about:crashcontent); every other one throws, and FIREFOX tells a suite to leave that part out.
const fs = require('node:fs'), path = require('node:path'), { EventEmitter } = require('node:events'), WebSocket = require('ws');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms, what) => { for (const end = Date.now() + ms; ;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error(`timeout ${ms} ms: ${what}`); await sleep(30); } };

async function connect(ws) {
  const s = new WebSocket(`${ws.replace(/\/$/, '')}/session`, { perMessageDeflate: false }), wait = new Map(), pages = new Map(); let n = 0;
  await new Promise((ok, bad) => { s.once('open', ok); s.once('error', bad); });
  const send = (method, params = {}) => new Promise((ok, bad) => { const id = ++n; wait.set(id, { ok, bad, method }); s.send(JSON.stringify({ id, method, params }), (e) => { if (e) bad(e); }); });
  s.on('error', () => {}); s.on('close', () => { for (const w of wait.values()) w.bad(new Error(`${w.method}: the browser is gone`)); wait.clear(); for (const p of pages.values()) p.emit('close'); });
  s.on('message', (raw) => { const m = JSON.parse(raw); if (m.id) { const w = wait.get(m.id); wait.delete(m.id); if (!w) return; return m.type === 'error' ? w.bad(new Error(`${w.method}: ${m.error}: ${m.message}`)) : w.ok(m.result); } event(m.method, m.params); });
  const files = new Map(); // downloads by navigation
  const event = (k, p) => {
    const page = pages.get(p.context ?? p.source?.context); if (!page) return;
    if (k === 'log.entryAdded') { if (p.type === 'javascript' && p.level === 'error') page.emit('pageerror', new Error(p.text)); else page.emit('console', { text: () => p.text ?? '', type: () => p.method ?? p.level }); }
    if (k === 'browsingContext.userPromptOpened') { const answer = async (accept, userText) => { for (let i = 0; ; i++) try { return await send('browsingContext.handleUserPrompt', { context: page.id, accept, ...(userText === undefined ? {} : { userText }) }); } catch (e) { if (i > 40 || !/no such alert/.test(e.message)) { if (process.env.FF_LOG) console.error(e.message); throw e; } await sleep(50); } }; const d = { message: () => p.message, type: () => p.type, accept: (t) => answer(true, t), dismiss: () => answer(false) }; if (page.listenerCount('dialog')) page.emit('dialog', d); else d.dismiss().catch(() => {}); }
    if (k === 'browsingContext.downloadWillBegin') { let done; const end = new Promise((r) => { done = r; }); files.set(p.navigation ?? p.url, done); page.emit('download', { suggestedFilename: () => p.suggestedFilename, saveAs: async (to) => { const e = await end; if (e.status !== 'complete') throw new Error(`download ${e.status}`); fs.copyFileSync(e.filepath, to); }, path: async () => (await end).filepath }); }
    if (k === 'browsingContext.downloadEnd') files.get(p.navigation ?? p.url)?.(p);
    if (k === 'browsingContext.contextDestroyed') { pages.delete(page.id); page.emit('close'); }
  };
  const { capabilities } = await send('session.new', { capabilities: { alwaysMatch: { unhandledPromptBehavior: { default: 'ignore', beforeUnload: 'accept', file: 'ignore' } } } });
  await send('session.subscribe', { events: ['log.entryAdded', 'browsingContext.userPromptOpened', 'browsingContext.downloadWillBegin', 'browsingContext.downloadEnd', 'browsingContext.contextDestroyed'] });

  class Page extends EventEmitter {
    constructor(id, ctx) { super(); this.setMaxListeners(0); this.id = id; this.ctx = ctx; this.keyboard = { type: (t) => this.keys(t), press: (k) => this.keys(k === 'Enter' ? '\uE007' : k) }; }
    context() { return this.ctx; }
    url() { return this.at ?? 'about:blank'; }
    async goto(url) { this.at = url; await send('browsingContext.navigate', { context: this.id, url, wait: 'complete' }); }
    async reload() { await send('browsingContext.reload', { context: this.id, wait: 'complete' }); }
    async close() { await send('browsingContext.close', { context: this.id }).catch((e) => { if (!/no such frame|is gone/.test(e.message)) throw e; }); pages.delete(this.id); }
    async bringToFront() { await send('browsingContext.activate', { context: this.id }); }
    async evaluate(fn, arg) {
      const body = typeof fn === 'function' ? `(${fn})(a)` : `(${fn})`;
      const r = await send('script.callFunction', { functionDeclaration: `async (s) => { const a = s === undefined ? undefined : JSON.parse(s); const v = await ${body}; return JSON.stringify(v); }`, awaitPromise: true, userActivation: false, target: { context: this.id }, arguments: arg === undefined ? [] : [{ type: 'string', value: JSON.stringify(arg) }] });
      if (r.type === 'exception') throw new Error(`page.evaluate: ${r.exceptionDetails.text}`); return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
    }
    waitForFunction(fn, arg, o = {}) { return until(() => this.evaluate(fn, arg).then((v) => !!v, (e) => { if (/is gone/.test(e.message)) throw e; return false; }), o.timeout ?? 30_000, `waitForFunction ${String(fn).slice(0, 100)}`); }
    waitForEvent(k, o = {}) { return new Promise((ok, bad) => { const t = setTimeout(() => { this.off(k, f); bad(new Error(`timeout: event ${k}`)); }, o.timeout ?? 30_000), f = (x) => { clearTimeout(t); ok(x); }; this.once(k, f); }); }
    waitForTimeout(ms) { return sleep(ms); }
    /** The first element of the selector (with Playwright's >> none; :visible none). */
    async find(sel, ms = 30_000, seen = true) { return until(async () => { const { nodes } = await send('browsingContext.locateNodes', { context: this.id, locator: { type: 'css', value: sel }, maxNodeCount: 1 }); if (!nodes.length) return null; if (seen && !await this.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0 && !e.disabled; }, sel)) return null; return { sharedId: nodes[0].sharedId }; }, ms, `find ${sel}`); }
    waitForSelector(sel, o = {}) { return this.find(sel, o.timeout ?? 30_000, true); }
    /** A file input is not pressed: headless Firefox says nothing of the dialog it would open. The file is given to it instead (input.setFiles). */
    async click(sel) { const element = await this.find(sel); if (await this.evaluate((s) => document.querySelector(s).type === 'file', sel)) { this.emit('filechooser', { setFiles: (f) => send('input.setFiles', { context: this.id, element, files: [f].flat() }) }); return; } await this.evaluate((s) => { document.querySelector(s).scrollIntoView({ block: 'center' }); }, sel); await send('input.performActions', { context: this.id, actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', x: 0, y: 0, origin: { type: 'element', element } }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }] }] }); }
    async keys(text) { await send('input.performActions', { context: this.id, actions: [{ type: 'key', id: 'keys', actions: [...text].flatMap((value) => [{ type: 'keyDown', value }, { type: 'keyUp', value }]) }] }); }
    async type(sel, text) { await this.click(sel); if (text) await this.keys(text); }
    async fill(sel, text) { await this.find(sel); await this.evaluate(([s, t]) => { const e = document.querySelector(s); e.focus(); e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); }, [sel, text]); }
    textContent(sel) { return this.locator(sel).textContent(); }
    locator(sel) { const is = (f) => async () => { await this.find(sel, 30_000, false); return this.evaluate(`((s) => { const e = document.querySelector(s); return ${f}; })(${JSON.stringify(sel)})`); }; return { textContent: is('e.textContent'), innerText: is('e.innerText'), inputValue: is('e.value'), isDisabled: is('!!e.disabled'), isVisible: async () => this.evaluate((s) => { const e = document.querySelector(s); return !!e && e.getClientRects().length > 0; }, sel), click: () => this.click(sel), fill: (t) => this.fill(sel, t) }; }
  }
  const context = (userContext) => { const mine = new Set(), ctx = new EventEmitter(); return Object.assign(ctx, {
    async newPage() { const { context: id } = await send('browsingContext.create', { type: 'tab', background: false, ...(userContext ? { userContext } : {}) }); const p = new Page(id, ctx); pages.set(id, p); mine.add(p); p.on('close', () => mine.delete(p)); return p; },
    pages: () => [...mine], newCDPSession: async (page) => ({ async send(m) {
      if (m === 'Page.crash') { send('browsingContext.navigate', { context: page.id, url: 'about:crashcontent', wait: 'none' }).catch(() => {}); await sleep(1500); page.emit('crash'); return; }
      throw new Error(`Firefox has no CDP (${m})`);
    } }),
    close: async () => { if (userContext) await send('browser.removeUserContext', { userContext }); else for (const p of [...mine]) await p.close(); },
  }); };
  const first = context();
  return { version: () => `${capabilities.browserName} ${capabilities.browserVersion}`, contexts: () => [first], newContext: async () => context((await send('browser.createUserContext')).userContext), close: async () => { await send('browser.close').catch(() => {}); s.close(); }, newBrowserCDPSession: async () => { throw new Error('Firefox has no CDP'); } };
}
module.exports = { FIREFOX: true, chromium: { executablePath: () => path.join(__dirname, 'launch.sh'), connectOverCDP: connect } };
