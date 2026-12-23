// T3 (RQ3 = G3') subject module for the lab CLI (--subject-module lab/subjects/t3/index.ts). The arms:
//   B0 plain-sdk   built in                     B3 journal-c   lab/subjects (registered)
//   B4 obr         sealed official-best-real, src unchanged (./obr.ts)
//   B5 diy1..diy5  the T2 direct implementations, src unchanged (./diy.ts); only the T2b-eligible ones are counted
//   CG cg-start    the pinned package's start path (./cg-start.ts), from lab/subjects/t3/node_modules
// (./cg.ts is rc2's README wiring, kept for the record of the first T3; it is not an arm any more.)
// stateHash is the lab's measurement of the device value (the same function for every arm).
import { stateHash } from '../../../src/index.ts';
import type { LabSubject } from '../../engine/contract.ts';
import { obrSubject } from './obr.ts';
import { cgStartSubject } from './cg-start.ts';
import { DIYS, diySubject } from './diy.ts';
import { subjects as registered } from '../index.ts';

export const subjects: Record<string, LabSubject> = {
  ...registered,
  obr: obrSubject({ stateHash }),
  ...Object.fromEntries(DIYS.map((n) => [n, diySubject(n, { stateHash })])),
  'cg-start': cgStartSubject({ stateHash }),
};
