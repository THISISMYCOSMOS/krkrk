// The two built-in reference subjects bound to call-guard's Node entry point (public API only).
import path from 'node:path';
import * as cg from '../../../src/index.ts';
import type { LabSubject, LabStorage } from '../contract.ts';
import { plainSdkSubject } from './plain-sdk.ts';
import { callGuardSubject, type GuardEnv } from './call-guard.ts';

export const LAB_JOURNAL_PASSWORD = 'lab-journal-password-not-secret';

/** A guard env over a call-guard module with the Node entry's exports (the shipped one, or a mutated copy's). */
export function nodeGuardEnv(mod: any = cg, label?: string): GuardEnv {
  const mem = new Map<string, any>();
  return {
    createCallGuard: mod.createCallGuard, stateHash: mod.stateHash, label,
    journalFor: (s: LabStorage) => (s.dir.startsWith('mem:')
      ? (mem.get(s.id) ?? mem.set(s.id, new mod.MemoryJournalStore()).get(s.id))
      : new mod.FileJournalStore(path.join(s.dir, 'journal'), LAB_JOURNAL_PASSWORD)),
  };
}

export function builtinSubjects(): Record<string, LabSubject> {
  return { 'plain-sdk': plainSdkSubject(cg.stateHash), 'call-guard': callGuardSubject(nodeGuardEnv()) };
}
