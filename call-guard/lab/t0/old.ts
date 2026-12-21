// LAB4 T0 (TEST-DESIGN 3): the code of a git commit, copied out with `git ls-tree` + `git show` (as test/upgrade.unit.ts
// does) into a temp folder that mirrors the package (call-guard/{src,flow,ui,portable,vault}) with node_modules linked,
// then imported from there. T0 runs the same lab scene on the pre-fix commit and on HEAD, both extracted the same way.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const PKG = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const git = (...a: string[]) => execFileSync('git', ['-C', PKG, ...a], { encoding: 'utf8', maxBuffer: 64 << 20 });
const DIRS = ['src', 'flow', 'ui', 'portable', 'vault'];

export interface CodeAt { ref: string; commit: string; root: string; src: any; flow: any; portable: any; vault: any; files: number; dispose(): void }

/** Copy call-guard/{src,flow,ui,portable,vault} of `ref` out of git and import their entry points. */
export async function codeAt(ref: string): Promise<CodeAt> {
  const commit = git('rev-parse', '--short', ref).trim();
  const prefix = git('rev-parse', '--show-prefix').trim(); // "call-guard/" inside the repo
  const root = mkdtempSync(path.join(tmpdir(), `cg-t0-${commit}-`));
  const pkg = path.join(root, 'call-guard');
  const files = git('ls-tree', '-r', '--full-tree', '--name-only', ref, ...DIRS.map((d) => `${prefix}${d}`)).split('\n').filter(Boolean);
  for (const f of files) {
    const out = path.join(pkg, f.slice(prefix.length));
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, execFileSync('git', ['-C', PKG, 'show', `${ref}:${f}`], { maxBuffer: 64 << 20 }));
  }
  writeFileSync(path.join(pkg, 'package.json'), git('show', `${ref}:${prefix}package.json`));
  symlinkSync(path.join(PKG, 'node_modules'), path.join(pkg, 'node_modules'));
  const imp = (p: string) => import(pathToFileURL(path.join(pkg, p)).href);
  return {
    ref, commit, root, files: files.length,
    src: await imp('src/index.ts'), flow: await imp('flow/index.ts'), portable: await imp('portable/index.ts'), vault: await imp('vault/index.ts'),
    dispose: () => rmSync(root, { recursive: true, force: true }),
  };
}
