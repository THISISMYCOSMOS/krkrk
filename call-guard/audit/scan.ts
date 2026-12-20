// Walks a folder and runs the audit rules. Reads files only: it never runs, installs or sends anything.
import { readdirSync, readFileSync, statSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { readSource, type SourceFile } from './source.ts';
import { RULES, gatherFacts, privateStateSigns, type Finding, type ProjectFacts } from './rules.ts';

export const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'coverage', '.next', '.turbo', '.cache', 'managed', 'target', '.yarn', 'vendor']);
const EXT = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const MAX_BYTES = 1_000_000;

export interface Skipped { file: string; reason: string }

export interface AuditReport {
  root: string;
  filesScanned: number;
  skipped: Skipped[];           // unreadable or too large: counted, not scanned
  findings: Finding[];          // places to check (info: false) and notes (info: true)
  facts: ProjectFacts;
  privateStateSigns: string[];
  notNeeded: boolean;           // no sign of device-held private state: point to docs/WHEN-NOT.md
  ms: number;
}

export interface ScanOptions { includeTests?: boolean; readFile?: (abs: string) => Buffer } // readFile: tests only

const isTestPath = (rel: string) => /(^|\/)(__tests__|tests?|e2e|spec)(\/|$)|\.(test|spec)\.[cm]?[jt]sx?$/.test(rel);

function walk(root: string, opts: ScanOptions, files: string[], skipped: Skipped[]) {
  const stack = [''];
  while (stack.length) {
    const relDir = stack.pop()!;
    let names: string[];
    try { names = readdirSync(path.join(root, relDir)); } catch (e) { skipped.push({ file: relDir || '.', reason: `folder unreadable: ${(e as NodeJS.ErrnoException).code ?? e}` }); continue; }
    for (const n of names.sort()) {
      const rel = relDir ? `${relDir}/${n}` : n;
      let st;
      try { st = lstatSync(path.join(root, rel)); } catch (e) { skipped.push({ file: rel, reason: `unreadable: ${(e as NodeJS.ErrnoException).code ?? e}` }); continue; }
      if (st.isSymbolicLink()) continue; // never follow links out of the folder
      if (st.isDirectory()) { if (!SKIP_DIRS.has(n)) stack.push(rel); continue; }
      if (!st.isFile() || !EXT.test(n) || /\.d\.[cm]?ts$/.test(n) || /\.min\.js$/.test(n)) continue;
      if (!opts.includeTests && isTestPath(rel)) continue;
      files.push(rel);
    }
  }
}

export function audit(rootIn: string, opts: ScanOptions = {}): AuditReport {
  const t0 = performance.now();
  const root = path.resolve(rootIn);
  if (!statSync(root).isDirectory()) throw new Error(`not a folder: ${rootIn}`);
  const rels: string[] = [];
  const skipped: Skipped[] = [];
  walk(root, opts, rels, skipped);
  const sources: SourceFile[] = [];
  for (const rel of rels) {
    try {
      const abs = path.join(root, rel);
      const size = statSync(abs).size;
      if (size > MAX_BYTES) { skipped.push({ file: rel, reason: `larger than ${MAX_BYTES} bytes` }); continue; }
      const buf = (opts.readFile ?? readFileSync)(abs);
      if (buf.includes(0)) { skipped.push({ file: rel, reason: 'binary (NUL byte)' }); continue; }
      sources.push(readSource(rel, buf.toString('utf8')));
    } catch (e) {
      skipped.push({ file: rel, reason: `unreadable: ${(e as NodeJS.ErrnoException).code ?? e}` });
    }
  }
  const facts = gatherFacts(sources);
  const findings: Finding[] = [];
  for (const f of sources) for (const r of RULES) findings.push(...r.run(f, facts));
  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.rule.localeCompare(b.rule));
  const signs = privateStateSigns(sources, findings);
  return { root, filesScanned: sources.length, skipped, findings, facts, privateStateSigns: signs, notNeeded: signs.length === 0, ms: performance.now() - t0 };
}
