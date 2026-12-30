// Docs that ship in the package (package.json "files"):
//   1. one version: package.json, package-lock.json (both places), the title and every install line (…-<version>.tgz) of
//      README.md and README.en.md (ACCEPTANCE-RC3 #5: twice the title moved on and the install line did not)
//   2. links (REPORT §4): a relative link goes to a file that is in the package too; a GitHub link into this package's folder
//      names a file that exists; a #fragment names a heading of its file. Links to other sites are not fetched.
//   3. the advice tables (docs/REFERENCE.md, docs/REFERENCE.en.md) list exactly the start path's codes (start/advice.ts), with
//      the same kind and sendAgain
//   4. the READMEs stay a first page: at most 200 lines, the same sections in both, a link to every guide in docs/, the backup
//      mark in both; the numbered limits (docs/LIMITS*.md) have no gap, and a limit number a shipped doc cites exists
//   5. every ts / js block parses, and an English block is the Korean one but for comments and sentences (ACCEPTANCE round 3: a
//      half-made edit left a line in docs/REFERENCE.en.md that sent the same request twice)
//   node test/docs.check.ts
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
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
// what an install may bring is what was tested: patch versions of the midnight-js and the ledger that are in package-lock.json (F37)
for (const k of ['peerDependencies', 'devDependencies']) for (const [name, range] of Object.entries((pkg as any)[k] as Record<string, string>)) if (/^@midnightntwrk\/(midnight-js-|testkit-js|ledger-)/.test(name)) want(range === `~${lock.packages[`node_modules/${name}`].version}`, `package.json ${k} ${name} is ${range}: only ${lock.packages[`node_modules/${name}`].version} was tested`);
for (const f of ['README.md', 'README.en.md', 'docs/REFERENCE.md', 'docs/REFERENCE.en.md']) for (const m of read(f).matchAll(/\^6\.0\.0/g)) want(false, `${f}: at ${m.index} it says ^6.0.0`);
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
const PENDING = new Set<string>();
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
  const table = (text: string) => new Map([...text.matchAll(/^\| `([a-z-]+)` \|.*\| `(auto|show)` \| (예|yes|아니요|no|–)(?: \(`[a-zA-Z]+`\))? \|$/gm)].map((m) => [m[1], `${m[2]} ${({ 예: 'yes', 아니요: 'no' } as Record<string, string>)[m[3]] ?? m[3]}`]));
  const src = [...read('start/advice.ts').matchAll(/advice: (auto|show)\('([a-z-]+)', c\)[^}]*sendAgain: (true|false)/g)].map((m) => ({ code: m[2], says: `${m[1]} ${m[3] === 'true' ? 'yes' : 'no'}` }));
  want(src.length >= 15, `start/advice.ts: only ${src.length} advice literals found, the check reads them by shape`);
  for (const f of ['docs/REFERENCE.md', 'docs/REFERENCE.en.md']) {
    const t = table(read(f));
    for (const c of ADVICE_CODES) want(t.has(c), `${f}: the advice table has no row for ${c} (start/advice.ts)`);
    for (const c of t.keys()) want((ADVICE_CODES as string[]).includes(c), `${f}: the advice table names ${c}, which start/advice.ts does not have`);
    for (const x of src) if (t.has(x.code)) want(t.get(x.code) === x.says, `${f}: the advice table says ${x.code} is ${t.get(x.code)}, start/advice.ts says ${x.says}`);
  }
}

// ---- 4. the first page and the numbered limits
{
  const heads = (text: string) => [...text.replace(/^(```|~~~)[\s\S]*?^\1/gm, '').matchAll(/^(#{2,6}) /gm)].map((m) => m[1].length).join('');
  want(heads(readmes['README.md']) === heads(readmes['README.en.md']), 'README.md and README.en.md do not have the same sections');
  for (const [f, text] of Object.entries(readmes)) {
    const n = text.trimEnd().split('\n').length, en = f.endsWith('.en.md') ? '.en' : '';
    want(n <= 200, `${f}: ${n} lines, at most 200 (move the detail to docs/)`);
    for (const d of ['START', 'TRY', 'REFERENCE', 'LIMITS', 'EVIDENCE', 'TOOLS']) want(text.includes(`](docs/${d}${en}.md`), `${f}: no link to docs/${d}${en}.md`);
    want(/<!-- BACKUP-START-PATH:[^]*?-->\n[^]+?\n<!-- \/BACKUP-START-PATH -->/.test(text), `${f}: the backup mark (BACKUP-START-PATH) is gone`);
  }
  // the number of lines that a headline or a link names is that of the first block of START
  for (const en of ['', '.en']) {
    const n = /```ts\n([\s\S]*?)```/.exec(read(`docs/START${en}.md`))![1].trimEnd().split('\n').length, says = en ? /(\d+) lines\b/ : /(\d+)줄/;
    for (const [f, near] of [[`docs/START${en}.md`, en ? /^## The code.*$/m : /^## 코드.*$/m], [`README${en}.md`, en ? /^\*\*Start here.*$/m : /^\*\*시작하기.*$/m], [`docs/REFERENCE${en}.md`, en ? /^- The full example.*$/m : /^- 전체 예시.*$/m]] as const) { const line = near.exec(read(f))?.[0] ?? '', m = says.exec(line); want(Number(m?.[1]) === n, `${f}: says ${m?.[0]} ("${line.slice(0, 60)}"), the first block of docs/START${en}.md has ${n}`); }
    want(!(en ? /\d+ lines of START/ : /START\.md의 \d+줄/).test(read(`docs/START-DETAILS${en}.md`)), `docs/START-DETAILS${en}.md names a number of lines of START`);
  }
  const numbers = (f: string) => [...read(f).matchAll(/^(\d+)\. \*\*/gm)].map((m) => Number(m[1]));
  const ko = numbers('docs/LIMITS.md'), en = numbers('docs/LIMITS.en.md');
  want(ko.length >= 30 && ko.every((n, i) => n === i + 1), `docs/LIMITS.md: the numbers are not 1..${ko.length} (at least 30)`);
  want(en.length >= 27 && en.every((n, i) => n === i + 1), `docs/LIMITS.en.md: the numbers are not 1..${en.length} (at least 27)`);
  const cited = (f: string, re: RegExp, max: number, list: string) => { for (const m of read(f).matchAll(re)) want(Number(m[1]) >= 1 && Number(m[1]) <= max, `${f}: cites limit ${m[1]}, ${list} ends at ${max}`); };
  // a bare "한계 n" / "limit n" is a number of LIMITS; "vault 한계 n" is vault/README.md's own
  for (const f of ['README.md', 'docs/REFERENCE.md', 'docs/EVIDENCE.md', 'docs/TOOLS.md', 'docs/LIMITS.md', 'DESIGN.md']) cited(f, /(?<!vault |flow )한계 (\d+)/g, ko.length, 'docs/LIMITS.md');
  for (const f of ['README.en.md', 'docs/REFERENCE.en.md', 'docs/EVIDENCE.en.md', 'docs/TOOLS.en.md', 'docs/LIMITS.en.md']) cited(f, /(?<!vault |flow )[Ll]imits? (\d+)/g, en.length, 'docs/LIMITS.en.md');
}

// ---- 5. code blocks
{
  const blocks = (f: string) => [...read(f).matchAll(/^ *```(?:ts|js|tsx|jsx|typescript|javascript)\n([\s\S]*?)^ *```/gm)].map((m) => m[1]);
  const sentence = (x: string) => (/[가-힣]|[a-z]\.'$/.test(x) ? "'…'" : x);
  const code = (s: string) => s.split('\n').map((l) => l.replace(/(^|\s)\/\/.*$/, '').replace(/\/\*.*?\*\//g, '').replace(/'[^'\n]*'/g, l.includes('console.log(') ? "'…'" : sentence).replace(/`[^`]*`/g, (x) => (x.match(/\$\{[^}]*\}/g) ?? []).join(' ')).replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  for (const f of docs) {
    for (const b of blocks(f)) {
      const bad = ts.transpileModule(b, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext } }).diagnostics ?? [];
      want(!bad.length, `${f}: a code block does not parse (${bad.map((d) => ts.flattenDiagnosticMessageText(d.messageText, ' ')).join('; ')}): ${b.split('\n')[0].slice(0, 80)}`);
    }
    const ko = f.replace(/\.en\.md$/, '.md');
    if (ko === f || !docs.includes(ko)) continue;
    const there = blocks(ko).map(code);
    for (const b of blocks(f)) want(there.includes(code(b)), `${f}: no code block of ${ko} is the same as the one that begins "${b.trim().split('\n')[0].slice(0, 80)}"`);
  }
}

if (problems.length) { for (const p of problems) console.error(`not ok ${p}`); console.error(`FAIL docs check: ${problems.length} problem(s)`); process.exit(1); }
for (const p of pending) console.log(`  pending: ${p} is not in the package`);
console.log(`ok docs check: version ${pkg.version} in package.json, package-lock.json, README.md, README.en.md; ${links} links in ${docs.length} shipped docs; ${ADVICE_CODES.length} advice codes in docs/REFERENCE.md and docs/REFERENCE.en.md; READMEs at most 200 lines with the same sections (${checks} checks)`);
