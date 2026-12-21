// lab subjects: the six of LAB-CONTRACT 1.2 / COMPLETION-CRITERIA-V2 L7 + LAB3's three journal-c variants (journal-c@level,
// journal-c+lock, journal-c@own-reader; FABLE-JUDGE-GRID 2) in one module, bound to call-guard's NODE entry,
// for --subject-module (the in-process and kill runners load it; the kill child looks each name up in `subjects`, so
// the two built-in reference subjects are re-exported here unchanged). The Chromium binding of the same six is
// ./browser.ts (the @tab page).
//   node lab/cli.ts lab --subject-module lab/subjects/index.ts --subjects plain-sdk,memory-sdk,journal-c,official-best,call-guard,vault-guard-portable
import path from 'node:path';
import * as cg from '../../src/index.ts';
import { memoryLocks, type LockManagerLike } from '../../vault/index.ts';
import { builtinSubjects, LAB_JOURNAL_PASSWORD } from '../engine/reference/node.ts';
import type { LabSubject } from '../engine/contract.ts';
import { memorySdkSubject } from './memory-sdk.ts';
import { journalCSubject } from './journal-c.ts';
import { journalCLevelSubject } from './journal-c-level.ts';
import { journalCLockSubject } from './journal-c-lock.ts';
import { fileLock } from './journal-c-lock-node.ts';
import { journalCOwnReaderSubject } from './journal-c-own-reader.ts';
import { officialBestSubject } from './official-best/index.ts';
import { vaultGuardPortableSubject } from './vault-guard-portable.ts';

export const SUBJECT_ORDER = ['plain-sdk', 'memory-sdk', 'journal-c', 'journal-c@level', 'journal-c+lock', 'journal-c@own-reader', 'official-best', 'call-guard', 'vault-guard-portable'] as const;
/** The six of LAB-CONTRACT 1.2 (L7). */
export const SIX = ['plain-sdk', 'memory-sdk', 'journal-c', 'official-best', 'call-guard', 'vault-guard-portable'] as const;

/** One LockManager per device storage in this process (a browser profile has one navigator.locks). */
const LOCKS = new Map<string, LockManagerLike>();
const locksOf = (id: string) => { let l = LOCKS.get(id); if (!l) LOCKS.set(id, (l = memoryLocks())); return l; };

const built = builtinSubjects();
export const subjects: Record<string, LabSubject> = {
  'plain-sdk': built['plain-sdk'],
  'memory-sdk': memorySdkSubject(cg.stateHash),
  'journal-c': journalCSubject(cg.stateHash),
  'journal-c@level': journalCLevelSubject(cg.stateHash),
  'journal-c+lock': journalCLockSubject(cg.stateHash, (s) => fileLock(s.dir)),
  'journal-c@own-reader': journalCOwnReaderSubject(cg.stateHash),
  'official-best': officialBestSubject(cg.stateHash),
  'call-guard': built['call-guard'],
  'vault-guard-portable': vaultGuardPortableSubject({
    createCallGuard: cg.createCallGuard, stateHash: cg.stateHash,
    journalFor: (s) => new cg.FileJournalStore(path.join(s.dir, 'journal'), LAB_JOURNAL_PASSWORD),
    locksFor: (s) => locksOf(s.id),
  }),
};
