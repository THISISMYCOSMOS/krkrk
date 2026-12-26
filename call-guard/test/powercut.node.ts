// What is on the disk of a Node app when the power goes (M2 of docs/NOT-DONE.md; I3, I80, I223). SIGKILL does not show it: the kernel still writes out what a dead process
// gave it. Here `dir` is on an ext4 image behind a loop device, and a power cut is a copy of that image file taken while the process stands still (SIGSTOP): only what reached
// the block device is in it. The chain and the backup folder are elsewhere. The copy is mounted and the app is started on it: the state must be what the chain has, and the
// request that was on its way must take effect once. Every other round is cut after the app was told "done", the rest at a moment inside of a request.
// The control does the same with every fsync taken away (files and Level) once the app has started: it must lose something, or the rounds show nothing.
// Needs root (mount). Not part of npm test.
//   node test/powercut.node.ts [--rounds 20] [--control 6] [--log FILE] [--seed 1] [--keep DIR: the image of a wrong round]
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { execFileSync, fork } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Level } from 'level';
import { CODE, SPEC, dirWorld, handed, openNode } from './node.fixture.ts';
import { said } from './backup-first.fixture.ts';

const HERE = fileURLToPath(import.meta.url), JOB = process.argv[2], sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const opt = (n: string) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
const votes = async (s: any) => (await s.vault.forContract(SPEC.contractAddress).get('voter'))?.votes;

if (JOB === 'app' || JOB === 'after') {
  const w = JSON.parse(process.argv[3]), tell = (m: any) => new Promise<void>((r) => process.send!(m, () => r()));
  const s = await openNode({ world: w.world, dir: w.dir }, { backupDir: w.backupDir, recoveryCode: CODE });
  if (JOB === 'app') {
    const j = await s.joinAsNew(SPEC, { votes: 0, secret: 'mine' }); assert.ok(j.ok); await tell('ready'); await new Promise((r) => process.once('message', r)); if (w.nosync) { fs.fsyncSync = () => {}; syncBuiltinESMExports(); const P: any = Level.prototype; for (const [f, at] of [['_put', 2], ['_del', 1], ['_batch', 1]] as const) { const was = P[f]; P[f] = function (...a: any[]) { a[at] = { ...a[at], sync: false }; return was.apply(this, a); }; } }
    for (let i = 1; i <= w.votes; i++) { await tell({ going: i }); const r = await j.contract.callTx.vote(`vote ${i}`); await tell({ told: i, said: said(r) }); } setInterval(() => {}, 1000);
  } else {
    const before = await votes(s), landed = Object.keys(dirWorld(w.world).read().landed).length, j = await s.join(SPEC); if (!j.ok) { await tell({ before, landed, join: j.advice.code }); process.exit(0); }
    const heard: string[] = []; for (let i = 0; i < 20; i++) { const r: any = await j.contract.callTx.vote(`vote ${w.votes}`); heard.push(said(r)); if (r.ok || r.status === 'already-done') break; if (!r.sendAgain) await s.recover(); await sleep(20); }
    await tell({ before, landed, heard, after: await votes(s), then: Object.keys(dirWorld(w.world).read().landed).length }); process.exit(0);
  }
} else {
  const ROUNDS = Number(opt('--rounds') ?? 20), CONTROL = Number(opt('--control') ?? 6), LOG = opt('--log'), lines: string[] = [], say = (x: string) => { console.log(x); lines.push(x); };
  let seed = Number(opt('--seed') ?? 1); const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const sh = (c: string, ...a: string[]) => execFileSync(c, a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString(), root = fs.mkdtempSync(path.join(tmpdir(), 'cg-powercut-node-')), mounts = new Set<string>(), kids = new Set<ReturnType<typeof fork>>();
  const umount = async (m: string) => { for (let i = 0; ; i++) { try { sh('umount', m); mounts.delete(m); return; } catch (e) { if (i > 40) throw e; await sleep(50); } } };
  const mount = (img: string) => { const m = `${img}.d`; fs.mkdirSync(m, { recursive: true }); sh('mount', '-o', 'loop', img, m); mounts.add(m); return m; };
  const child = (job: string, w: unknown) => { const k = fork(HERE, [job, JSON.stringify(w)], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] }), got: any[] = []; kids.add(k); let err = ''; k.stderr!.on('data', (d) => { err += d; }); k.on('message', (m) => { got.push(m); }); const end = new Promise<void>((r) => k.once('exit', () => { kids.delete(k); r(); })); return { k, got, end, async until(f: (m: any) => boolean) { const t = Date.now() + 60_000; for (;;) { const m = got.find(f); if (m) return m; assert.ok(Date.now() < t && k.exitCode === null, `${job}: ${err.slice(-600)}`); await sleep(1); } } }; };
  /** The image as the device holds it at one moment: copied until two copies are the same. */
  const cut = (img: string, to: string) => { const h = (f: string) => createHash('sha256').update(fs.readFileSync(f)).digest('hex'); let last = ''; for (let i = 0; i < 10; i++) { fs.copyFileSync(img, to); const now = h(to); if (now === last) return; last = now; } throw new Error('the image did not hold still'); };
  let bad = 0, lost = 0;
  try {
    for (const nosync of [false, true]) {
      const sum = { rounds: 0, wrong: 0, onChain: 0, open: 0 };
      for (let r = 1; r <= (nosync ? CONTROL : ROUNDS); r++) {
        const at = path.join(root, `${nosync ? 'n' : 's'}${r}`); fs.mkdirSync(at); const img = path.join(at, 'img'), then = path.join(at, 'cut'); fs.writeFileSync(img, ''); fs.truncateSync(img, 48 << 20); sh('mkfs.ext4', '-q', '-F', img);
        const n = 1 + (r % 2), w = { world: path.join(at, 'world'), dir: path.join(mount(img), 'data'), backupDir: path.join(at, 'backup'), votes: n, nosync }, inside = r % 2 === 0;
        const a = child('app', w); await a.until((m) => m === 'ready'); sh('sync', '-f', path.join(at, 'img.d')); a.k.send('go'); let ms: number;
        if (inside) { await a.until((m) => m.going === n); ms = Math.round(rnd() * 1_100); } else { const m = await a.until((x) => x.told === n); assert.equal(m.said, 'ok'); ms = [0, 40, 400][((r - 1) / 2) % 3]; }
        await sleep(ms); a.k.kill('SIGSTOP'); await sleep(5); const told = a.got.some((m) => m.told === n); cut(img, then); a.k.kill('SIGKILL'); await a.end; await umount(path.join(at, 'img.d')); fs.rmSync(img);
        if (opt('--keep')) fs.copyFileSync(then, `${then}.kept`); const b = child('after', { ...w, dir: path.join(mount(then), 'data'), nosync: false }); let x: any; try { x = await b.until((m) => 'before' in m || 'landed' in m); } catch (e: any) { x = { error: String(e.message).split('\n').find((l) => /Error|cannot|locked/.test(l))?.slice(0, 160) ?? 'it does not start' }; } b.k.kill('SIGKILL'); await b.end; await umount(path.join(at, 'cut.d'));
        const once = new Set(handed(w.world)).size === n + (told ? 1 : 0), fine = !x.error && !x.join && x.before === x.landed && x.after === x.then && (told ? x.then === n + 1 : x.then === n) && once; sum.rounds++; if (!fine) { sum.wrong++; if (opt('--keep')) fs.cpSync(at, path.join(opt('--keep')!, path.basename(at)), { recursive: true }); } if (inside && !told) { sum.open++; if (x.landed === n) sum.onChain++; }
        say(`${nosync ? 'without fsync' : 'as it is     '} round ${r}: ${n} request${n > 1 ? 's' : ''}, cut ${told ? `${ms} ms after "done"` : `${ms} ms into the last one`}: the chain has ${x.landed ?? '?'}, the device ${x.before ?? 'nothing'}; pressed again: ${x.error ?? x.join ?? x.heard.join(' | ')}: ${fine ? 'fine' : 'WRONG'}`); fs.rmSync(at, { recursive: true, force: true });
      }
      say(`${nosync ? 'CONTROL, WITHOUT fsync' : 'AS IT IS'}: ${sum.rounds} power cuts (${sum.open} inside of a request, ${sum.onChain} of them with it on the chain already), ${sum.wrong} wrong`); if (nosync) lost = sum.wrong; else bad = sum.wrong;
    }
    if (CONTROL && !lost) say('The control lost nothing: these rounds show nothing.');
  } finally { for (const k of kids) k.kill('SIGKILL'); await sleep(200); for (const m of [...mounts]) await umount(m).catch(() => {}); fs.rmSync(root, { recursive: true, force: true }); if (LOG) fs.writeFileSync(LOG, `${lines.join('\n')}\n`); }
  process.exit(bad || (CONTROL && !lost) ? 1 : 0);
}
