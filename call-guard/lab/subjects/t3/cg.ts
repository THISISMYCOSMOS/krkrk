// T3 arm CG "cg-rc2": the PINNED package @proof-kit/call-guard 0.1.1-rc2 (tgz sha256 1cbcee7e…dd182, docs/gate3/SEALS.md
// "판 고정"), installed from the tgz into lab/subjects/t3/node_modules (not the working tree's src/vault/portable).
// vault + guard + portable as the package README says (createVault over the official Level provider, createCallGuard
// with the vault's view as privateStateProvider and scope = scopeNow = vault.scope, the file journal beside it,
// portable exportBackup / importBackup over fromVault(vault) and the guard's journal). The wiring is the lab's existing
// vault-guard-portable adapter (../vault-guard-portable.ts, unchanged) with every behaviour module taken from the
// tgz through its `env` hooks; only the lab's measurement (stateHash of the device value) is the lab's own, as for
// every arm. Node entry (in-process / kill runners).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// by path: inside call-guard/ the bare name '@proof-kit/call-guard' resolves to the working tree itself (package self-reference)
import * as pkg from './node_modules/@proof-kit/call-guard/dist/src/index.js';
import * as pkgVault from './node_modules/@proof-kit/call-guard/dist/vault/index.js';
import * as pkgPortable from './node_modules/@proof-kit/call-guard/dist/portable/index.js';
import { vaultGuardPortableSubject } from '../vault-guard-portable.ts';
import type { LabStorage, LabSubject } from '../../engine/contract.ts';

/** The lab's journal password (lab/engine/reference/node.ts LAB_JOURNAL_PASSWORD; repeated so this file loads no src). */
export const LAB_JOURNAL_PASSWORD = 'lab-journal-password-not-secret';
/** Where the package was loaded from (the result file records it: must be lab/subjects/t3/node_modules). */
export const CG_PACKAGE_DIR = fileURLToPath(new URL('./node_modules/@proof-kit/call-guard/', import.meta.url));

const LOCKS = new Map<string, any>();
const locksOf = (id: string) => { let l = LOCKS.get(id); if (!l) LOCKS.set(id, (l = pkgVault.memoryLocks())); return l; };

export function cgSubject(o: { stateHash(s: unknown): string; name?: string; sdk?: (s: any) => any; ttlMarginMs?: number }): LabSubject {
  return vaultGuardPortableSubject({
    name: o.name ?? 'cg-rc2',
    createCallGuard: pkg.createCallGuard,
    stateHash: o.stateHash,
    journalFor: (s: LabStorage) => new pkg.FileJournalStore(path.join(s.dir, 'journal'), LAB_JOURNAL_PASSWORD),
    locksFor: (s: LabStorage) => locksOf(s.id),
    vault: { createVault: pkgVault.createVault as any },
    portable: { exportBackup: pkgPortable.exportBackup as any, importBackup: pkgPortable.importBackup as any, fromVault: pkgPortable.fromVault as any },
    ...(o.sdk ? { sdk: o.sdk } : {}),
  });
}
