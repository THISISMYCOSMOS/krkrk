// flow public surface (MASTER-PLAN C7): error classification and safe retry on top of call-guard's public entry.
export { classifyError, classifyResult, VERDICTS, type Verdict, type Decision } from './classify.ts';
export { ROWS, STATE_VERDICTS, type Row } from './table.ts';
export { createFlow, MemoryIntentStore, FlowError, type Flow, type FlowOptions, type FlowResult, type FlowStatus, type FlowStep, type GuardLike, type Intent, type IntentStore, type FlowGuardEvent, type LockManagerLike } from './run.ts';
