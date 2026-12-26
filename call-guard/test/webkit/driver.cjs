// As test/firefox/driver.cjs, for WebKitGTK's MiniBrowser over the classic WebDriver: only what test/browser/run.ts asks for.
//   Xvfb :77 & DISPLAY=:77 WEBKIT=<folder> PLAYWRIGHT_PATH=$PWD/test/webkit/driver.cjs node test/browser/run.ts
// One command at a time goes to the browser, so an evaluate() starts its function in the page and asks for the result again and again; the console is read the same way.
// EPHEMERAL: the session has no profile on disk, so what needs a killed and reopened browser is left out. WebKitGTK is not Safari: the engine is the same, the shell is not.
const path = require('node:path'), { EventEmitter } = require('node:events'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function connect(ws) {
  const U = ws.replace('ws:', 'http:'), raw = async (m, p, b) => { const r = await fetch(U + p, { method: m, body: b === undefined ? undefined : JSON.stringify(b) }), x = await r.json(); if (x.value?.error) throw new Error(`${p.split('/').at(-1)}: ${x.value.error}: ${String(x.value.message).slice(0, 200)}`); return x.value; };
  const s = await raw('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } } } }), S = `/session/${s.sessionId}`;
  let line = Promise.resolve(), n = 0; const turn = (f) => { const r = line.then(f, f); line = r.catch(() => {}); return r; }, first = await raw('GET', `${S}/window`), open = new Set();
  class Page extends EventEmitter {
    constructor(h) { super(); this.setMaxListeners(0); this.h = h; open.add(this); }
    on1(f) { return turn(async () => { await raw('POST', `${S}/window`, { handle: this.h }); return f(); }); }
    script(script, ...args) { return this.on1(() => raw('POST', `${S}/execute/sync`, { script, args })); }
    async up() { for (let i = 0; i < 400 && !await this.script('return !!window.cg'); i++) await sleep(25); await this.script("if (!window.__c) { window.__c = []; for (const k of ['log', 'warn', 'error']) { const was = console[k]; console[k] = (...a) => { window.__c.push(a.map(String).join(' ')); was.apply(console, a); }; } }"); this.emit('console', { text: () => '[page] ready' }); if (!this.poll) this.poll = (async () => { for (let bad = 0; open.has(this) && bad < 50; await sleep(40)) await this.drain().then(() => { bad = 0; }, () => { bad++; }); })(); }
    async drain() { for (const t of await this.script('return window.__c ? window.__c.splice(0) : []')) this.emit('console', { text: () => t }); }
    async goto(url) { await this.on1(() => raw('POST', `${S}/url`, { url })); await this.up(); }
    async reload() { await this.on1(() => raw('POST', `${S}/refresh`, {})); await this.up(); }
    async close() { open.delete(this); await this.on1(() => raw('DELETE', `${S}/window`)); this.emit('close'); }
    async evaluate(fn, arg) {
      const k = `r${++n}`; await this.script(`const k = arguments[0], a = arguments[1] === null ? undefined : JSON.parse(arguments[1]); window.__r ??= {}; Promise.resolve().then(() => (${fn})(a)).then((v) => { window.__r[k] = [1, JSON.stringify(v)]; }, (e) => { window.__r[k] = [0, String(e && e.stack || e)]; });`, k, arg === undefined ? null : JSON.stringify(arg));
      for (;;) { const r = await this.script('return (window.__r || { gone: 1 })[arguments[0]] || (window.__r ? null : "gone")', k); if (r === 'gone') throw new Error('the page went away'); if (r) { if (!r[0]) throw new Error(r[1]); return r[1] == null ? undefined : JSON.parse(r[1]); } await sleep(15); if (!open.has(this)) throw new Error('the page is closed'); }
    }
  }
  const ctx = { async newPage() { const { handle } = await turn(async () => { await raw('POST', `${S}/window`, { handle: first }); return raw('POST', `${S}/window/new`, { type: 'tab' }); }); return new Page(handle); }, newCDPSession: async () => { throw new Error('WebKit has no CDP'); } };
  return { version: () => `${s.capabilities.browserName} ${s.capabilities.browserVersion}`, contexts: () => [ctx], close: async () => { await raw('DELETE', S).catch(() => {}); } };
}
module.exports = { FIREFOX: true, EPHEMERAL: true, chromium: { executablePath: () => path.join(__dirname, 'launch.sh'), connectOverCDP: connect } };
