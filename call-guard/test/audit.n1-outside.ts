// N1: A-silent-fresh outside the 12 DAPP-SCAN repos, on the midnight-examples apps that are not judged. battleship and
// shielded-chips are judged (G1) apps and are never scanned here. Reads only; never installs or runs the scanned code.
//   node test/audit.n1-outside.ts <midnight-examples/examples dir> --label "<header line>" [--append]
// Writes (or appends to) test/logs/audit-n1-outside.txt.
import { appendFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { audit } from '../audit/scan.ts';

const APPS = ['calculator', 'hello-world', 'leaderboard', 'private-bid', 'private-party', 'private-tip-jar', 'silent-auction', 'token-transfers', 'voting', 'zk-loan'];
const JUDGED = new Set(['battleship', 'shielded-chips']);
const dir = process.argv[2];
const label = process.argv[process.argv.indexOf('--label') + 1];
if (!dir || !process.argv.includes('--label') || !label) { console.error('usage: node test/audit.n1-outside.ts <examples dir> --label "<text>" [--append]'); process.exit(2); }
const out = path.join(path.dirname(new URL(import.meta.url).pathname), 'logs', 'audit-n1-outside.txt');
const head = (() => { try { return execFileSync('git', ['-C', dir, 'rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return '?'; } })();
const rules = (() => { try { return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return '?'; } })();
const dirty = (() => { try { return execFileSync('git', ['status', '--porcelain', '--', 'audit'], { encoding: 'utf8' }).trim() ? ' + working tree' : ''; } catch { return ''; } })();
const lines = [`## ${label}`, `# rules: call-guard ${rules}${dirty}; target: midnight-examples @${head}; ${new Date().toISOString()} node ${process.version}`];
for (const app of APPS) {
  if (JUDGED.has(app)) throw new Error(`judged app ${app} is never scanned here`);
  const d = path.join(dir, app);
  if (!existsSync(d)) { lines.push(`${app}: missing`); continue; }
  const r = audit(d);
  const facts = r.facts;
  const hits = r.findings.filter((f) => f.rule === 'A-silent-fresh' && !f.info).map((f) => `${f.file}:${f.line}`);
  lines.push(`${app}: A-silent-fresh ${hits.length}${hits.length ? '  ' + hits.join(', ') : ''}   (witnessReadsPrivateState ${facts.witnessReadsPrivateState}, privateStateRead ${facts.privateStateRead})`);
}
const text = lines.join('\n') + '\n';
if (process.argv.includes('--append')) appendFileSync(out, '\n' + text); else writeFileSync(out, text);
process.stdout.write(text);
