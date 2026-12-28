// The package that criteria 4, 6, 7, 11 and 12 measure: packed once from this commit, its hash in every record (the pack is the same bytes each time), and an
// unpacked copy beside the links to the SDK of this repository, as npm would lay it out.       node test/measure/pin.ts     prints tgz, sha256 and the dist folder
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { CRITERIA, Where } from '../done.ts';
import { PKG, WORK } from './lib.ts';

export interface Pin { tgz: string; sha: string; /** The unpacked package. */ dir: string; dist: string }
export async function pin(): Promise<Pin> {
  const key = new Where(PKG).covers(CRITERIA.find((c) => c.n === 4)!.deps, 'test/pack/build.mjs').hash.slice(0, 12), home = path.join(WORK, 'pin', key), said = path.join(home, 'pin.json'), lock = `${home}.lock`; mkdirSync(path.dirname(home), { recursive: true });
  for (let i = 0; !existsSync(said); i++) {
    try { mkdirSync(lock); } catch { if (i > 240) throw new Error(`${lock} is left over`); await new Promise((r) => setTimeout(r, 500)); continue; } // another runner packs it
    try {
      rmSync(home, { recursive: true, force: true }); const out = execFileSync(process.execPath, ['test/pack/build.mjs', '--pack', home], { cwd: PKG, encoding: 'utf8' }), tgz = /^TGZ (.*)$/m.exec(out)![1], sha = /^SHA256 (\w+)$/m.exec(out)![1], mods = path.join(home, 'node_modules'), dir = path.join(mods, '@proof-kit/call-guard');
      mkdirSync(path.dirname(dir), { recursive: true }); execFileSync('tar', ['-xzf', tgz, '-C', home]); renameSync(path.join(home, 'package'), dir);
      const real = realpathSync(path.join(PKG, 'node_modules')); for (const n of readdirSync(real)) if (!n.startsWith('.') && n !== '@proof-kit') symlinkSync(path.join(real, n), path.join(mods, n), 'dir');
      writeFileSync(said, JSON.stringify({ tgz, sha, dir, dist: path.join(dir, 'dist') }));
    } finally { rmSync(lock, { recursive: true, force: true }); }
  }
  return JSON.parse(readFileSync(said, 'utf8')) as Pin;
}
if (import.meta.main) { const p = await pin(); console.log(`TGZ ${p.tgz}\nSHA256 ${p.sha}\nDIST ${p.dist}`); }
