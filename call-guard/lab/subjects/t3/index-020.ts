// The 0.2.0 subjects for the lab CLI, beside the sealed registry ./index.ts (docs/gate3/SEALS.md pins that one, so it is not edited):
//   node lab/cli.ts lab --subject-module lab/subjects/t3/index-020.ts --subjects cg-start-020,cg-start-020-first
//   node lab/t3/smoke.ts --module lab/subjects/t3/index-020.ts --subjects cg-start-020,cg-start-020-first --cells <keys>
import { stateHash } from '../../../src/index.ts';
import type { LabSubject } from '../../engine/contract.ts';
import { subjects as registered } from '../index.ts';
import { cgStart020Subject } from './cg-start-020.ts';
import { cgStart020FirstSubject } from './cg-start-020-first.ts';

export const subjects: Record<string, LabSubject> = {
  ...registered,
  'cg-start-020': cgStart020Subject({ stateHash }),
  'cg-start-020-first': cgStart020FirstSubject({ stateHash }),
};
