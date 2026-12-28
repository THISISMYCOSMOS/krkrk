// What criterion 6 (and two features of criterion 5) stand on: a devnet of its own, the store build of Lace in Chromium with a new, funded wallet, the DApp page
// built from the packed call-guard, a backup store, and a gate before the node that can go silent. Nothing of the shared devnet is touched.
//   node test/measure/lace.ts up | devnet (that alone) | empty (after up: a second browser, whose wallet has nothing, on 9336) | down | status       env: LACE_HOME (/home/user/lace-n: devnet.sh, store/x = Lace unpacked)
// Ports: devnet 19944 18088 16300; the gate 29944 (POST http://127.0.0.1:29945/silent or /back); Chromium 9335; page 3100; backup store 8787, test wallet 7799. The chain and the wallet are new each time:
// a chain that stood still for two days took no transaction at all (every block HitBlockWeightLimit).
// The proof server's own log is thrown away: with -v it writes every request, about 17 MB a proof.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { PKG, WORK } from './lib.ts';

const HOME = process.env.LACE_HOME ?? '/home/user/lace-n', RUN = path.join(WORK, 'lace'), CHROME = process.env.CHROME ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), up = async (url: string) => { try { await fetch(url, { signal: AbortSignal.timeout(1500) }); return true; } catch { return false; } };
/** Everything it takes to say who answers: each part by its port. */
const PARTS: Record<string, string> = { node: 'http://127.0.0.1:19944', indexer: 'http://127.0.0.1:18088/ready', proof: 'http://127.0.0.1:16300', gate: 'http://127.0.0.1:29945/', wallet: 'http://127.0.0.1:7799/round', browser: 'http://127.0.0.1:9335/json/version', empty: 'http://127.0.0.1:9336/json/version', page: 'http://127.0.0.1:3100/', store: 'http://127.0.0.1:8787/x' };
const start = (name: string, cmd: string[], env: Record<string, string> = {}) => { const log = openSync(path.join(RUN, `${name}.log`), 'a'), p = spawn(cmd[0], cmd.slice(1), { cwd: PKG, env: { ...process.env, ...env }, detached: true, stdio: ['ignore', log, log] }); p.unref(); writeFileSync(path.join(RUN, `${name}.pid`), String(p.pid)); };
const untilUp = async (name: string, s = 90) => { for (let i = 0; i < s * 2; i++) { if (await up(PARTS[name])) return; await sleep(500); } throw new Error(`${name} did not come up: ${path.join(RUN, `${name}.log`)}`); };
export const laceVersion = (): string => JSON.parse(readFileSync(path.join(HOME, 'store/x/manifest.json'), 'utf8')).version;

export async function devnetUp(): Promise<void> {
  mkdirSync(RUN, { recursive: true });
  if (!await up(PARTS.node)) { // the lane's own script, with the proof server's log thrown away
    const f = path.join(RUN, 'devnet.sh'); writeFileSync(f, readFileSync(path.join(HOME, 'devnet.sh'), 'utf8').replace("exec midnight-proof-server -v'", "exec midnight-proof-server > /dev/null 2>&1'").replace(/B=\S+$/m, `B=${RUN}/dn`)); rmSync(path.join(RUN, 'dn'), { recursive: true, force: true }); for (const d of readdirSync(WORK)) if (d.startsWith('t3-o-')) rmSync(path.join(WORK, d), { recursive: true, force: true }); /* contracts of the chain before */ start('devnet', ['bash', f, 'up']); }
  for (const n of ['node', 'indexer', 'proof']) await untilUp(n, 150);
}
export async function laceUp(pkg: string): Promise<void> {
  await devnetUp();
  if (!await up(PARTS.gate)) start('gate', [process.execPath, 'test/measure/lace.ts', 'gate']); await untilUp('gate');
  if (!await up(PARTS.store)) start('store', [process.execPath, 'examples/backup-store.mjs'], { DIR: path.join(RUN, 'backups'), PORT: '8787', ORIGIN: 'http://localhost:3100' }); await untilUp('store');
  if (!await up(PARTS.page)) start('page', [process.execPath, 'test/lace/real/serve.ts'], { CG_PKG: pkg }); await untilUp('page');
  if (!await up(PARTS.wallet)) start('wallet', [process.execPath, 'test/lace/real/daemon.ts'], { SEED_NO: '1', INDEXER: 'http://127.0.0.1:18088/api/v4/graphql', NODE_URL: 'http://127.0.0.1:19944', PROOF: 'http://127.0.0.1:16300' }); await untilUp('wallet', 180);
  await browser('browser', 9335, 'full');
}
/** Chromium with Lace in a new profile, and a wallet made in it. */
async function browser(name: 'browser' | 'empty', port: number, wallet: 'full' | 'empty'): Promise<void> {
  if (await up(PARTS[name])) return; const prof = path.join(RUN, `profile-${name}`); rmSync(prof, { recursive: true, force: true });
  start(name, [CHROME, '--headless=new', '--no-sandbox', '--no-first-run', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, `--disable-extensions-except=${HOME}/store/x`, `--load-extension=${HOME}/store/x`, '--host-resolver-rules=MAP localhost:9944 127.0.0.1:29944, MAP localhost:8088 127.0.0.1:18088, MAP localhost:6300 127.0.0.1:16300, MAP localhost 127.0.0.1, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--window-size=1400,950', 'about:blank']); await untilUp(name);
  const o = spawnSync(process.execPath, ['test/lace/real/onboard.cjs', wallet], { cwd: PKG, encoding: 'utf8', env: { ...process.env, DAPP: 'http://localhost:3100', CDP: `http://127.0.0.1:${port}` } }); process.stdout.write(o.stdout); if (o.status) throw new Error(`no wallet: ${o.stderr}`);
}
export function laceDown(): void {
  for (const n of ['browser', 'empty', 'page', 'store', 'gate', 'wallet']) { const f = path.join(RUN, `${n}.pid`); if (existsSync(f)) { try { process.kill(-Number(readFileSync(f, 'utf8')), 'SIGKILL'); } catch { /* gone */ } rmSync(f); } }
  if (existsSync(path.join(RUN, 'devnet.pid'))) { for (const n of ['proof', 'indexer', 'node']) try { process.kill(-Number(readFileSync(path.join(RUN, 'dn', `${n}.pid`), 'utf8')), 'SIGTERM'); } catch { /* gone */ } rmSync(path.join(RUN, 'devnet.pid')); }
  for (const d of ['profile-browser', 'profile-empty', 'dn', 'backups']) try { rmSync(path.join(RUN, d), { recursive: true, force: true }); } catch { /* still mounted */ }
}
/** A relay before the node. silent: what is open stays open and nothing goes through, new connections are taken and get no answer. */
function gate(): void {
  let silent = false; const open = new Set<net.Socket>();
  net.createServer((a) => { if (silent) { open.add(a); a.on('error', () => {}); return; } const b = net.connect(19944, '127.0.0.1'); for (const s of [a, b]) { open.add(s); s.on('error', () => { a.destroy(); b.destroy(); }); s.on('close', () => { open.delete(s); a.destroy(); b.destroy(); }); } a.on('data', (d) => { if (!silent) b.write(d); }); b.on('data', (d) => { if (!silent) a.write(d); }); }).listen(29944, '127.0.0.1');
  http.createServer((q, r) => { if (q.url === '/silent') silent = true; if (q.url === '/back') { silent = false; for (const s of open) s.destroy(); } r.end(String(silent)); }).listen(29945, '127.0.0.1');
}
if (import.meta.main) {
  const [cmd] = process.argv.slice(2);
  if (cmd === 'gate') gate(); else if (cmd === 'up') { const { pin } = await import('./pin.ts'), p = await pin(); await laceUp(p.dir); console.log(`Lace ${laceVersion()}, package ${p.sha}`); } else if (cmd === 'empty') await browser('empty', 9336, 'empty'); else if (cmd === 'devnet') await devnetUp(); else if (cmd === 'down') laceDown();
  else { for (const [n, u] of Object.entries(PARTS)) console.log(n, await up(u) ? 'up' : 'down'); }
}
