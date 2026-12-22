// Docs that ship in the package (package.json "files"):
//   1. one version: package.json, package-lock.json (both places), the title and every install line (…-<version>.tgz) of
//      README.md and README.en.md (ACCEPTANCE-RC3 #5: twice the title moved on and the install line did not)
//   2. links (REPORT §4): a relative link goes to a file that is in the package too; a GitHub link into this package's folder
//      names a file that exists; a #fragment names a heading of its file. Links to other sites are not fetched.
//   3. both READMEs' advice table lists exactly the start path's codes (start/advice.ts), with the same kind and sendAgain
//   node test/docs.check.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADVICE_CODES } from '../start/advice.ts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f: string) => readFileSync(path.join(root, f), 'utf8');
const pkg = JSON.parse(read('package.json')) as { version: string; files: string[] };
const problems: string[] = [];
let checks = 0;
const want = (ok: boolean, what: string) => { checks++; if (!ok) problems.push(what); };

// ---- 1. versions
export function versionProblems(v: string, lock: any, readmes: Record<string, string>): string[] {
  const out: string[] = [];
  if (lock.version !== v) out.push(`package-lock.json version is ${lock.version}, package.json says ${v}`);
  if (lock.packages?.['']?.version !== v) out.push(`package-lock.json packages[""].version is ${lock.packages?.['']?.version}, package.json says ${v}`);
  for (const [f, text] of Object.entries(readmes)) {
    const title = /^# call-guard \(([^)]+)\)/.exec(text)?.[1];
    if (title !== v) out.push(`${f}: the title says ${title}, package.json says ${v}`);
    const tgz = [...text.matchAll(/proof-kit-call-guard-([0-9][0-9A-Za-z.-]*)\.tgz/g)].map((m) => m[1]);
    if (tgz.length < 2) out.push(`${f}: fewer than two install lines name the tgz (npm pack, npm install)`);
    for (const t of tgz) if (t !== v) out.push(`${f}: an install line names ${t}, package.json says ${v}`);
  }
  return out;
}
const readmes = { 'README.md': read('README.md'), 'README.en.md': read('README.en.md') };
const lock = JSON.parse(read('package-lock.json'));
{ const p = versionProblems(pkg.version, lock, readmes); checks++; problems.push(...p); }
for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'peerDependenciesMeta', 'engines', 'bin']) want(JSON.stringify(lock.packages[''][k]) === JSON.stringify((pkg as any)[k]), `package-lock.json packages[""].${k} differs from package.json (npm install --package-lock-only)`);
// the check itself: each place, changed alone, is found
{
  const good = { 'R.md': '# call-guard (1.2.3)\nproof-kit-call-guard-1.2.3.tgz proof-kit-call-guard-1.2.3.tgz' }; const l = { version: '1.2.3', packages: { '': { version: '1.2.3' } } };
  assert.deepEqual(versionProblems('1.2.3', l, good), []);
  assert.equal(versionProblems('1.2.3', { ...l, version: '1.2.2' }, good).length, 1);
  assert.equal(versionProblems('1.2.3', { ...l, packages: { '': { version: '1.2.2' } } }, good).length, 1);
  assert.equal(versionProblems('1.2.3', l, { 'R.md': good['R.md'].replace('(1.2.3)', '(1.2.2)') }).length, 1);
  assert.equal(versionProblems('1.2.3', l, { 'R.md': good['R.md'].replace('guard-1.2.3.tgz', 'guard-1.2.2.tgz') }).length, 1);
}

// ---- 2. links
const shipped = (f: string) => f === 'package.json' || pkg.files.some((x) => f === x);
const docs = pkg.files.filter((f) => f.endsWith('.md'));
const withoutCode = (s: string) => s.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length));
/** GitHub's heading anchors: lower case, punctuation dropped, spaces to '-', repeats numbered. */
function anchors(text: string): Set<string> {
  const seen = new Map<string, number>(); const out = new Set<string>();
  for (const m of text.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').matchAll(/^#{1,6}\s+(.+?)\s*#*$/gm)) {
    const plain = m[1].replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');
    const slug = plain.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '').replace(/ /g, '-');
    const n = seen.get(slug) ?? 0; seen.set(slug, n + 1); out.add(n ? `${slug}-${n}` : slug);
  }
  for (const m of text.matchAll(/<a (?:id|name)="([^"]+)"/g)) out.add(m[1]);
  return out;
}
/** Links known to be broken in a doc that another lane is editing now (docs/INVARIANTS.md, ACCEPTANCE-RC3 round 3): printed, not a failure. Remove a line once it is fixed. */
const PENDING = new Set(['CODEX-ASTRA-TRIAGE-2.md', 'FABLE-REVIEW-G.md', 'gate3/T3-RESULT.md', 'gate3/ACCEPT-S8.md'].map((u) => `docs/INVARIANTS.md: ${u}`));
const pending = new Set<string>();
let links = 0;
for (const doc of docs) {
  const text = read(doc);
  for (const m of withoutCode(text).matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
    const url = m[1]; links++;
    const at = `${doc}: ${url}`;
    const own = /^https:\/\/github\.com\/thisismycosmos\/krkrk\/(?:blob|tree)\/(?:claude\/project-thread-m2hx9r|main)\/call-guard\/([^#]*)(?:#(.*))?$/.exec(url);
    if (own) { want(existsSync(path.join(root, decodeURIComponent(own[1]))), `${at} -> no such file in the repository`); continue; }
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) continue;
    const [p, frag] = url.split('#');
    const target = p ? path.posix.normalize(path.posix.join(path.posix.dirname(doc), decodeURIComponent(p))) : doc;
    const there = existsSync(path.join(root, target)) && statSync(path.join(root, target)).isFile();
    want(there, `${at} -> no such file`);
    if (!there) continue;
    if (!shipped(target) && PENDING.has(at)) { pending.add(at); continue; }
    want(shipped(target), `${at} -> ${target} is not in the package (package.json "files"): link to the repository instead`);
    if (frag && target.endsWith('.md')) want(anchors(read(target)).has(decodeURIComponent(frag)), `${at} -> no heading #${frag} in ${target}`);
  }
}

// ---- 3. advice codes
{
  const table = (text: string) => new Map([...text.matchAll(/^\| `([a-z-]+)` \|.*\| `(auto|show)` \| (예|yes|아니요|no|–) \|$/gm)].map((m) => [m[1], `${m[2]} ${({ 예: 'yes', 아니요: 'no' } as Record<string, string>)[m[3]] ?? m[3]}`]));
  const src = [...read('start/advice.ts').matchAll(/advice: (auto|show)\('([a-z-]+)', c\)[^}]*sendAgain: (true|false)/g)].map((m) => ({ code: m[2], says: `${m[1]} ${m[3] === 'true' ? 'yes' : 'no'}` }));
  want(src.length >= 15, `start/advice.ts: only ${src.length} advice literals found, the check reads them by shape`);
  for (const [f, text] of Object.entries(readmes)) {
    const t = table(text);
    for (const c of ADVICE_CODES) want(t.has(c), `${f}: the advice table has no row for ${c} (start/advice.ts)`);
    for (const c of t.keys()) want((ADVICE_CODES as string[]).includes(c), `${f}: the advice table names ${c}, which start/advice.ts does not have`);
    for (const x of src) if (t.has(x.code)) want(t.get(x.code) === x.says, `${f}: the advice table says ${x.code} is ${t.get(x.code)}, start/advice.ts says ${x.says}`);
  }
}

if (problems.length) { for (const p of problems) console.error(`not ok ${p}`); console.error(`FAIL docs check: ${problems.length} problem(s)`); process.exit(1); }
for (const p of pending) console.log(`  pending: ${p} is not in the package`);
console.log(`ok docs check: version ${pkg.version} in package.json, package-lock.json, README.md, README.en.md; ${links} links in ${docs.length} shipped docs; ${ADVICE_CODES.length} advice codes in both READMEs (${checks} checks)`);
