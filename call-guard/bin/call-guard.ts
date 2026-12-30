#!/usr/bin/env node
// call-guard: one CLI.
//   doctor  read-only look at a device's journal, one line per entry. With --indexer, also asks the chain.
//           CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer http://host/api/v4/graphql]
//           CALL_GUARD_PASSWORD=... npx call-guard doctor --bundle --journal <dir> [--indexer <url>] [--out file.json]
//             (support/bundle.ts collectBundle: one JSON support bundle, no private state, no password)
//   audit   static look at a DApp's source (audit/cli.ts):  npx call-guard audit <folder> [--json] [--include-tests] [--notes]
//   lab     the loss tester (lab/cli.ts):                    npx call-guard lab [--runner fake|kill|tab|all] [--runs N] ...
//   code    a new recovery code for a server (start/node.ts, recoveryCode):  npx call-guard code
// audit and lab are loaded only when asked for (dynamic import), so `doctor` never loads their code.
// doctor is read-only: it never creates the folder or its salt file and never writes, renames or removes an entry.
// Settling (saving or dropping) is done by the DApp itself with guard.reconcile(): only it can open its private-state store.
// The journal is opened with FileJournalStore.open(dir, pw, { readOnly: true }) (never mkdirs, never writes the salt or a
// lock) and read with listInfo(): EntryInfo has no nextPrivateState, so no plaintext private state is ever in hand here.
import { passwordForm } from '../src/core/password.ts';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FileJournalStore, type EntryInfo } from '../src/journal.ts';
import { folderAt, saltIn } from '../src/journal/file.ts';
import { indexerChain } from '../src/chain/indexer.ts';
import { stuckReason } from '../src/core/invariants.ts';
import { isLandedMark } from '../src/core/types.ts';

const USAGE = 'usage: CALL_GUARD_PASSWORD=<journal password, 12+ chars> npx call-guard doctor --journal <dir> [--indexer <graphql url>]';
const USAGE_ALL = [
  USAGE,
  '       CALL_GUARD_PASSWORD=<journal password, 12+ chars> npx call-guard doctor --bundle --journal <dir> [--indexer <graphql url>] [--out file.json]',
  '       npx call-guard code',
  '       npx call-guard audit <folder> [--json] [--include-tests] [--notes]',
  '       npx call-guard lab [--runner fake|kill|tab|all] [--subjects a,b] [--scenes a,b] [--runs N] [--out DIR] [--quiet]  (lab --help for all)',
].join('\n');
const fail = (msg: string, code = 2): never => { console.error(`call-guard doctor: ${msg}`); process.exit(code); };

const argv = process.argv.slice(2);
const flag = (n: string) => { const i = argv.indexOf(`--${n}`); const v = i >= 0 ? argv[i + 1] : undefined; return v && !v.startsWith('--') ? v : undefined; };

// audit / lab: hand the rest of argv to their own main(); their exit code is ours.
if (argv[0] === 'code') { // on stdout alone, so that it can go straight into a secret store
  const { drawCode } = await import('../start/code.ts'); console.log(await drawCode());
  if (process.stdout.isTTY) console.error('Keep it with your secrets, not beside the backups, and give it to startCallGuardNode as recoveryCode. Whoever has it and the backups can read everything in them. It is not kept anywhere.');
} else if (argv[0] === 'audit' || argv[0] === 'lab') {
  const cmd = argv[0];
  try {
    const m = cmd === 'audit' ? await import('../audit/cli.ts') : await import('../lab/cli.ts');
    process.exitCode = await m.main(argv);
  } catch (e) { console.error(`call-guard ${cmd}: ${String((e as Error)?.message ?? e).slice(0, 300)}`); process.exitCode = cmd === 'lab' ? 4 : 1; }
} else {
if (argv.includes('--help') || argv.includes('-h') || argv.length === 0) { (argv.length ? console.log : console.error)(USAGE_ALL); process.exit(argv.length ? 0 : 2); }
const dir = flag('journal');
if (argv[0] !== 'doctor' || !dir) { console.error(argv[0] === 'doctor' ? USAGE : USAGE_ALL); process.exit(2); }
const pw = process.env.CALL_GUARD_PASSWORD;
if (!pw) fail(`set CALL_GUARD_PASSWORD to the journal password the DApp uses\n${USAGE}`);
// --bundle records a short password or a missing folder as a failed check in the bundle (that is what support needs to see).
const wantBundle = argv.includes('--bundle');
if (!wantBundle && passwordForm(pw!).length < 12) fail(`CALL_GUARD_PASSWORD is ${passwordForm(pw!).length} characters; journal passwords are at least 12. Use the same password the DApp gives FileJournalStore.`);
if (!wantBundle) { let at: string | undefined; try { at = folderAt(dir!); } catch (e) { fail(`the journal folder ${dir} could not be read (${(e as { code?: string }).code ?? 'error'})`, 1); } if (at !== 'folder') fail(`no journal folder at ${dir} (nothing was created)`); } // (I642)

const short = (s: string | undefined, n = 12) => (s ? `${s.slice(0, n)}…` : '?');
const isEmptyFile = (f: string) => { try { return readFileSync(path.join(dir!, f), 'utf8').trim() === ''; } catch { return false; } };

async function main() {
  const files = readdirSync(dir!).filter((f) => f.endsWith('.entry') && !isEmptyFile(f)); // empty = crash inside create(): none
  let entries: EntryInfo[] = [];
  let unreadable: { key: string; error: string }[] = [];
  if (saltIn(path.join(dir!, 'salt')) === null) {
    // Without the salt, or with one that is damaged, no entry can be decrypted (the read-only open refuses such a folder).
    unreadable = files.map((f) => ({ key: f.slice(0, -6), error: `the folder has no salt file${existsSync(path.join(dir!, 'salt')) ? ' that is whole' : ''}, so it cannot be decrypted` }));
  } else {
    ({ entries, unreadable } = await FileJournalStore.open(dir!, pw!, { readOnly: true }).listInfo());
  }
  console.log(`call-guard doctor: ${path.resolve(dir!)}: ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'}, ${unreadable.length} unreadable (read-only)`);
  for (const u of unreadable) console.log(`- unreadable ${short(u.key)}: ${u.error.replace(/\s+/g, ' ')}`);
  if (!entries.length && !unreadable.length) { console.log('- nothing journaled: no unsettled calls. Private state and chain agree as far as this journal knows.'); return; }

  const idx = flag('indexer');
  const chain = idx ? indexerChain(idx) : undefined;
  let here: string | undefined; let hereWhy = '';
  if (chain) { try { here = await chain.genesis(); } catch (e) { hereWhy = String((e as Error)?.message ?? e).slice(0, 80); } }
  if (chain) console.log(here ? `  indexer network: genesis ${short(here)}` : `  indexer network: unknown (${hereWhy})`);

  for (const e of entries) {
    const head = `${e.circuitId} on ${short(e.contractAddress)} (journal ${e.id.slice(0, 8)}, ${e.phase}, started ${e.createdAt}, network ${e.network ? short(e.network) : '?'})`;
    const settle = `TTL ${e.ttl ?? '?'}; run the DApp so guard.reconcile() can save or drop it`;
    let line: string;
    const stuck = stuckReason(e as any);
    if (isLandedMark(e)) {
      // I35: nothing is left to settle, whatever the indexer says; only the app can know that its user was told
      line = `saved, the app has not told the user yet: ${head}: ${e.refused ? 'the wallet said it refused this call, but it landed' : 'it landed after the page that made it was gone'} (seen ${e.landed}) and its private state is saved; once the user knows, the DApp clears it with guard.acknowledge('${e.key}', { id: '${e.id}' })`;
    } else if (stuck) {
      // I21: reconcile() can never settle it. discard refuses if the chain shows its tx landed (then resolve()).
      line = `stuck: ${head}: ${stuck}; reconcile() can never settle it. If the chain does not show it landed, the DApp removes it with guard.discard('${e.key}', { force: true, reason: '<why>' }) (its candidate private state is lost; discard refuses a landed tx: use resolve())`;
    } else if (e.phase === 'reserved' || e.phase === 'built') {
      line = `never sent: ${head}: owner pid ${e.owner?.pid ?? '?'}; dropped on reconcile once that call is gone`;
    } else if (e.network && here && e.network !== here) {
      line = `other network: ${head}: indexer is on genesis ${short(here)}; kept; the DApp can discard() it if that network is gone`;
    } else if (!chain) {
      line = `not checked: ${head}: tx ${short(e.txIds![0], 16)}; no --indexer given; ${settle}`;
    } else {
      try {
        const a = await chain.observe([...e.txIds!]);
        if (e.network && a.network && e.network !== a.network) line = `other network: ${head}: indexer is on genesis ${short(a.network)}; kept; the DApp can discard() it if that network is gone`;
        else if (a.found) line = `on chain: ${head}: tx ${short(a.found.txId, 16)} in block ${a.found.blockHeight ?? '?'}, ${a.found.status} (chain time ${a.time.toISOString()}); ${settle}`;
        else line = `not on chain: ${head}: indexer has none of its ids (chain time ${a.time.toISOString()}); ${settle}`;
      } catch (err) {
        line = `no answer: ${head}: indexer: ${String((err as Error)?.message ?? err).slice(0, 80)}; ${settle}`;
      }
    }
    console.log(`- ${line}`);
  }
}

// The package's own version: bin/ (source) or dist/bin/ (installed) -> the first package.json above named @proof-kit/call-guard.
function ownVersion(): string {
  for (const rel of ['../package.json', '../../package.json']) {
    try { const j = JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8')); if (j.name === '@proof-kit/call-guard' && j.version) return j.version; } catch { /* next */ }
  }
  return 'unknown';
}

// doctor --bundle [--out file]: the support bundle (JSON) instead of the per-entry lines. Same read-only open.
async function bundle() {
  const { collectBundle } = await import('../support/bundle.ts');
  const b = await collectBundle({ journalDir: dir!, password: pw!, indexer: flag('indexer') });
  // support/bundle.ts reads ../package.json beside itself; from dist/support/ that misses, so fill the version from here.
  if (b.version.callGuard === 'unknown') b.version.callGuard = ownVersion();
  const text = JSON.stringify(b, null, 2) + '\n';
  const out = flag('out');
  if (argv.includes('--out') && !out) fail(`--out needs a file name\n${USAGE_ALL}`);
  if (out) { writeFileSync(out, text); console.log(`call-guard doctor --bundle: wrote ${path.resolve(out)} (${b.entriesNotRead !== undefined ? `the journal was not read: ${b.entriesNotRead}` : `${b.entries.length} entr${b.entries.length === 1 ? 'y' : 'ies'}`}; no private state, no password)`); }
  else process.stdout.write(text);
}

try { await (wantBundle ? bundle() : main()); } catch (e) { fail(String((e as Error)?.message ?? e).slice(0, 200), 1); }
}
