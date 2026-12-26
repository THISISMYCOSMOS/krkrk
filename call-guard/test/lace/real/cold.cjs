// I173, the condition for dropping the DUST check: does Lace ever say 0 DUST to a wallet that has some, right after the browser has started?
//   LAUNCH='<command that starts Chrome with the debugging port and the same profile>' PID=<of the running one> node test/lace/real/cold.cjs [starts]
// Every start: Chrome is ended and started again, the page connects at once, and the balance is asked for every 50 ms for 25 s, while the person unlocks the wallet.
const { spawn } = require('node:child_process'), { lace, log, sleep } = require('./lace.cjs');
const up = async () => { try { return (await fetch('http://127.0.0.1:9335/json/version')).ok; } catch { return false; } };
(async () => {
  let pid = Number(process.env.PID), zero = 0, asked = 0; const N = Number(process.argv[2] ?? 5), PW = process.env.LACE_PW ?? 'Lace-Test-9431-devnet!';
  for (let i = 0; i < N; i++) {
    process.kill(pid); for (let k = 0; k < 100 && await up(); k++) await sleep(100); await sleep(1500);
    const c = spawn('bash', ['-c', `exec ${process.env.LAUNCH}`], { detached: true, stdio: 'ignore' }); c.unref(); pid = c.pid; for (let k = 0; k < 200 && !await up(); k++) await sleep(100);
    const t0 = Date.now(), L = await lace(); let unlocked = 0, stop = false;
    // the wallet starts locked: whichever of its pages asks for the password gets it
    const keeper = (async () => { while (!stop) { for (const p of L.c.pages()) if (p.url().startsWith('chrome-extension://')) { const x = p.locator('input[type=password]').first(); if (await x.isVisible().catch(() => false)) { await x.fill(PW).catch(() => {}); await x.press('Enter').catch(() => {}); unlocked ||= Date.now() - t0; await sleep(500); } } await sleep(100); } })();
    let p; for (let k = 0; !p && k < 5; k++) try { p = await L.dapp(k === 0); } catch (e) { log(String(e.message).slice(0, 160)); }
    if (!p) throw new Error('not connected');
    const own = await L.c.newPage(); void own.goto('chrome-extension://gafhhkghbfjjkeiendhlofajokpaflmk/expo/index.html').catch(() => {}); // Lace's own page: the person unlocks it there
    const connected = Date.now() - t0, r = await p.evaluate(async () => { const out = [], t = performance.now(); while (performance.now() - t < 25000) { const at = performance.now(); let v; try { const d = await Promise.race([window.A.getDustBalance(), new Promise((_, n) => setTimeout(() => n(new Error('late')), 500))]); v = d.balance === 0n && d.cap === 0n ? 'ZERO' : d.balance === 0n ? 'balance 0, cap > 0' : 'some'; } catch (e) { v = `error ${e.code ?? e.message}`; } out.push([Math.round(at - t), v]); await new Promise((x) => setTimeout(x, 50)); } return out; });
    stop = true; await keeper; const runs = []; for (const [t, v] of r) if (runs.at(-1)?.[1] !== v) runs.push([t, v]); zero += r.filter((x) => x[1] === 'ZERO').length; asked += r.length;
    log(`start ${i + 1}: unlocked at ${unlocked} ms, connected at ${connected} ms; then ${runs.map(([t, v]) => `from ${t} ms ${v}`).join(', ')} (${r.length} answers)`); await L.b.close().catch(() => {});
  }
  log(`${N} starts, ${asked} answers, ${zero} x 0 DUST and cap 0; Chrome is ${pid}`); process.exit(zero ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
