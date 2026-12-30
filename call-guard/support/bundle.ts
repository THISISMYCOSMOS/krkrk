// `doctor --bundle` producer (node). Read-only like bin/call-guard.ts doctor: opens the journal with readOnly:true and reads
// listInfo() (EntryInfo: no nextPrivateState), never writes. Wiring into bin/ is the coordinator's (see the report).
//   CALL_GUARD_PASSWORD=... node support/cli.ts --journal <dir> [--indexer <url>] [--out file.json]
import { existsSync, readFileSync, statSync, accessSync, constants } from 'node:fs';
import path from 'node:path';
import { FileJournalStore, type EntryInfo } from '../src/journal.ts';
import { indexerChain } from '../src/chain/indexer.ts';
import { buildBundle, plainAddresses, vaultSection, type VaultProbe } from './schema.ts';

export interface BundleOptions { journalDir: string; password: string; indexer?: string; vault?: VaultProbe; now?: Date; networkId?: string }

// From the source tree support/ -> ../package.json; from the built dist/support/ -> ../../package.json. The first file
// whose name is (@scope/)call-guard wins (a stray package.json in dist/ must not answer).
const pkgVersion = () => {
  for (const rel of ['../package.json', '../../package.json']) {
    try { const j = JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8')); if (/(^|\/)call-guard$/.test(String(j?.name)) && typeof j.version === 'string') return j.version as string; } catch { /* next */ }
  }
  return 'unknown';
};

export async function collectBundle(o: BundleOptions) {
  const checks: { name: string; status: 'ok' | 'warn' | 'fail' | 'unknown'; detail: string }[] = [];
  const major = Number(process.versions.node.split('.')[0]);
  checks.push({ name: 'node', status: major >= 22 ? 'ok' : 'fail', detail: `${process.versions.node} on ${process.platform}/${process.arch} (needs >=22.18)` });
  const dirOk = existsSync(o.journalDir) && statSync(o.journalDir).isDirectory();
  checks.push({ name: 'journal-folder', status: dirOk ? 'ok' : 'fail', detail: dirOk ? 'exists' : 'missing (nothing was created)' });
  checks.push({ name: 'password', status: o.password.length >= 12 ? 'ok' : 'fail', detail: `length ${o.password.length >= 12 ? '>= 12' : '< 12'}` }); // length class only
  let entries: EntryInfo[] = []; let unreadable: { key: string; error: string; retry?: true }[] = [];
  if (dirOk) {
    let w = true; try { accessSync(o.journalDir, constants.W_OK); } catch { w = false; }
    checks.push({ name: 'journal-writable', status: w ? 'ok' : 'warn', detail: w ? 'yes' : 'no (read-only folder)' });
    const hasSalt = existsSync(path.join(o.journalDir, 'salt'));
    checks.push({ name: 'journal-salt', status: hasSalt ? 'ok' : 'fail', detail: hasSalt ? 'present' : 'missing: entries cannot be decrypted' });
    if (hasSalt && o.password.length >= 12) ({ entries, unreadable } = await FileJournalStore.open(o.journalDir, o.password, { readOnly: true }).listInfo());
  }
  let genesis: string | null = null; let note: string | undefined;
  if (o.indexer) {
    try { genesis = await indexerChain(o.indexer).genesis(); checks.push({ name: 'indexer', status: 'ok', detail: 'answered' }); }
    catch (e) { note = `indexer: ${plainAddresses(String((e as Error)?.message ?? e)).slice(0, 80)}`; checks.push({ name: 'indexer', status: 'fail', detail: note }); }
  }
  const vault = await vaultSection(o.vault);
  return buildBundle({
    producer: 'cli', version: { callGuard: pkgVersion(), node: process.versions.node },
    network: { source: o.indexer ? 'indexer' : 'journal', genesis, networkId: o.networkId ?? null, indexer: o.indexer ?? null, ...(note ? { note } : {}) },
    entries, unreadable, vault, checks, now: o.now, secrets: [o.password],
  });
}
