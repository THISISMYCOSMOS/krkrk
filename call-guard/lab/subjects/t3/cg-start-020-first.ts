// T3 arm CG "cg-start-020-first": call-guard 0.2.0 as docs/START.md has it for an app with a place for backups (backupStore). The person has been
// through the backup screen (setUpBackup, confirmCode) when the first join is done, so a backup is there before the scene starts. That is more
// than a scene of docs/gate3/T3-SCOPE.json gives any other arm: a result of this arm is to be told apart, never put in the row of cg-start.
import { cgStart020Subject, type CgStartEnv } from './cg-start-020.ts';

export const cgStart020FirstSubject = (env: Omit<CgStartEnv, 'first'>) => cgStart020Subject({ ...env, first: true });
