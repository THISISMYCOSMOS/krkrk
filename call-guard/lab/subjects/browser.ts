// lab subjects, browser binding: the six of LAB-CONTRACT 1.2 + LAB3's three journal-c variants bound to call-guard's
// BROWSER entry (IndexedDB journals, Web Locks) for the @tab page (runners/page.ts). The Node binding is ./index.ts.
// No node: imports.
import * as cg from '../../src/browser.ts';
import { plainSdkSubject } from '../engine/reference/plain-sdk.ts';
import { callGuardSubject } from '../engine/reference/call-guard.ts';
import type { LabSubject } from '../engine/contract.ts';
import { memorySdkSubject } from './memory-sdk.ts';
import { journalCSubject } from './journal-c.ts';
import { journalCLevelSubject } from './journal-c-level.ts';
import { journalCLockSubject, webLock } from './journal-c-lock.ts';
import { journalCOwnReaderSubject } from './journal-c-own-reader.ts';
import { officialBestSubject } from './official-best/index.ts';
import { vaultGuardPortableSubject } from './vault-guard-portable.ts';

const PW = 'lab-journal-password-not-secret'; // = LAB_JOURNAL_PASSWORD (engine/reference/node.ts, a Node-only module)

export function browserSubjects(): Record<string, LabSubject> {
  const journalFor = (s: { dir: string }) => new cg.IndexedDbJournalStore(`${s.dir}-journal`, PW);
  return {
    'plain-sdk': plainSdkSubject(cg.stateHash),
    'memory-sdk': memorySdkSubject(cg.stateHash),
    'journal-c': journalCSubject(cg.stateHash),
    'journal-c@level': journalCLevelSubject(cg.stateHash),
    'journal-c+lock': journalCLockSubject(cg.stateHash, () => webLock),
    'journal-c@own-reader': journalCOwnReaderSubject(cg.stateHash),
    'official-best': officialBestSubject(cg.stateHash),
    'call-guard': callGuardSubject({ createCallGuard: cg.createCallGuard, stateHash: cg.stateHash, journalFor }),
    // locksFor undefined: the vault takes the page's navigator.locks (one per browser context = per device storage)
    'vault-guard-portable': vaultGuardPortableSubject({ createCallGuard: cg.createCallGuard, stateHash: cg.stateHash, journalFor, locksFor: () => undefined }),
  };
}
