// The code of 0.1.1-rc5 from git (commit 778248c), in a directory of its own, for tests of what it left behind and of what it can still read.
// UPGRADE_RC5_REF=<git ref>, UPGRADE_GIT_DIR=<dir>: as in test/upgrade.rc3.ts. Needs the full history (fetch-depth: 0).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), GIT_DIR = process.env.UPGRADE_GIT_DIR ?? HERE;
const git = (...a: string[]) => execFileSync('git', a, { cwd: GIT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const ref = process.env.UPGRADE_RC5_REF ?? '778248c';
try { git('cat-file', '-e', ref); } catch { console.error('the 0.1.1-rc5 commit is not in this clone (shallow checkout?). Fetch the full history (fetch-depth: 0) or set UPGRADE_RC5_REF.'); process.exit(1); }
const prefix = git('ls-tree', '--name-only', '--full-tree', ref).split('\n').includes('call-guard') ? 'call-guard/' : '';
assert.equal(JSON.parse(git('show', `${ref}:${prefix}package.json`)).version, '0.1.1-rc5');
const root = mkdtempSync(path.join(tmpdir(), 'cg-rc5-'));
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
execFileSync('sh', ['-c', `git -C "$1" archive "$2" ${['src', 'portable', 'vault', 'start', 'package.json'].join(' ')} | tar -x -C "$3"`, 'sh', prefix ? path.join(git('rev-parse', '--show-toplevel'), prefix) : git('rev-parse', '--show-toplevel'), ref, root]);
symlinkSync(path.dirname(path.dirname(createRequire(import.meta.url).resolve('memory-level/package.json'))), path.join(root, 'node_modules'));
/** A module of rc5, e.g. rc5('start/index.ts'). T: the same module here, near enough. */
export const rc5 = <T>(file: string): Promise<T> => import(pathToFileURL(path.join(root, file)).href);
