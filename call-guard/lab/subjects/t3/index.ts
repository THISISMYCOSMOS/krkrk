// T3 (gate 3, RQ3 = G3) subject module for the lab CLI (--subject-module lab/subjects/t3/index.ts):
//   B4 obr     = sealed official-best-real, src unchanged (./obr.ts)
//   CG cg-rc2  = pinned @proof-kit/call-guard 0.1.1-rc2 from the tgz (./cg.ts)
// B0 = plain-sdk (built in), B3 = journal-c, reference row journal-c+lock (lab/subjects, registered) are loaded by name.
// stateHash is the lab's measurement of the device value (the same function for every arm).
import { stateHash } from '../../../src/index.ts';
import type { LabSubject } from '../../engine/contract.ts';
import { obrSubject } from './obr.ts';
import { cgSubject } from './cg.ts';
import { subjects as registered } from '../index.ts';

export const subjects: Record<string, LabSubject> = {
  ...registered,
  obr: obrSubject({ stateHash }),
  'cg-rc2': cgSubject({ stateHash }),
};
