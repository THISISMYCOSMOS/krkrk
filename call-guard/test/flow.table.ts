// F3: the flow table (flow/table.ts = flow/README.md) and a real input through every row.
// Inputs are real classes: call-guard's public errors, midnight-js 6.0.0 TxFailedError / Ledger8*Error (installed
// node_modules), DAppConnectorAPIError shapes from dapp-connector-api 4.1.0 errors.d.ts, #1746 names as plain errors.
// node test/flow.table.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TxFailedError, Ledger8UnconfirmedError, Ledger8NotStoredError } from '@midnightntwrk/midnight-js-contracts';
import { NotSentError, PendingCallError, WalletRefusedError, RefusedCallLandedError, CallNotStoredError, StaleDecisionError, CoinConflictError, JournalValueError, InvariantError, JournalUnreadableError, wasNotSent, stateHash, type SettleResult, type Outcome } from '../src/index.ts';
import { classifyError, classifyResult, ROWS, VERDICTS, createFlow, MemoryIntentStore, type Decision } from '../flow/index.ts';
import { OUTCOMES } from '../ui/core/index.ts';

const entry = { key: 'k1', id: 'e-0001', contractAddress: 'c1', privateStateId: 'ps', circuitId: 'increment', phase: 'submitted' as const, owner: { host: 'h', pid: 1, run: 'r' }, createdAt: 'x', updatedAt: 'x', txIds: ['aa'], ttl: '2026-12-19T13:00:00Z' };
const settle = (outcome: Outcome, detail = 'd'): SettleResult => ({ key: 'k1', entry: { id: 'e-0001' } as any, outcome, detail, ms: 1, journal: 'kept', ...(outcome === 'conflict' || outcome === 'undecidable' ? { storedHash: 'h1' } : {}), ...(outcome === 'pending' ? { retryAfterMs: 5_000 } : {}) });
// S8 (I35): an entry the wallet said it refused, and one of them moved aside
const refusedEntry = { ...entry, refused: '2026-12-19T12:00:00.000Z' };
const settleS8 = (outcome: Outcome, extra: Partial<SettleResult>, e: object = { id: 'e-0001', refused: refusedEntry.refused }): SettleResult => ({ ...settle(outcome), entry: e as any, ...extra });
const connector = (code: string) => Object.assign(new Error(`connector ${code}`), { type: 'DAppConnectorAPIError', code, reason: code });
const rec = (status: string) => ({ era: 'v9', status, tx: {}, txId: 'aa', txHash: 'bb', blockHeight: 3 }) as any;
const named = (name: string) => Object.assign(new Error(name), { name });

// [row, input, how it reaches flow]
const cases: [string, string, () => Decision][] = [
  ['done', 'stored (reconcile row)', () => classifyResult(settle('stored'))],
  ['done.refused-landed', 'stored row of an entry the wallet refused (S8)', () => classifyResult(settleS8('stored', { journal: 'removed' }))],
  ['done.refused-landed', 'RefusedCallLandedError (settled stored)', () => classifyError(new RefusedCallLandedError(refusedEntry, settleS8('stored', { journal: 'removed' })))],
  ['done.landed-untold', 'stored row of this intent\'s entry, reason landed-untold (I50)', () => classifyResult({ ...settle('stored'), reason: 'landed-untold' })],
  ['dropped', 'dropped (reconcile row)', () => classifyResult(settle('dropped', 'the indexer has none of its ids'))],
  ['dropped', 'CallNotStoredError dropped', () => classifyError(new CallNotStoredError(entry, 'dropped', 'gone', undefined, { journal: 'removed' }))],
  ['dropped.failed', 'dropped after FailEntirely', () => classifyResult(settle('dropped', 'landed in block 3 as FailEntirely: nothing changed'))],
  ['pending', 'pending (reconcile row)', () => classifyResult(settle('pending'))],
  ['pending', 'CallNotStoredError pending', () => classifyError(new CallNotStoredError(entry, 'pending', 'not on chain yet', 9_000))],
  ['pending', 'PendingCallError.settled pending (B1)', () => classifyError(new PendingCallError(entry, 'earlier', settle('pending')))],
  ['pending.no-wallet-answer', 'pending, reason no-wallet-answer (I49)', () => classifyResult({ ...settle('pending'), reason: 'no-wallet-answer' })],
  ['pending.hand-over-refused', 'pending, reason hand-over-refused (I47)', () => classifyResult({ ...settle('pending'), reason: 'hand-over-refused' })],
  ['pending.carried-unsent', 'pending, reason carried-unsent (I152)', () => classifyResult({ ...settle('pending'), reason: 'carried-unsent' })],
  ['pending.resent', 'pending, reason resent (I47)', () => classifyResult({ ...settle('pending'), reason: 'resent' })],
  ['pending.failed-until-ttl', 'pending FailEntirely before TTL', () => classifyResult(settle('pending', 'landed in block 3 as FailEntirely, which leaves no replay protection'))],
  ['offline', 'offline', () => classifyResult(settle('offline'))],
  ['offline', 'CallNotStoredError offline', () => classifyError(new CallNotStoredError(entry, 'offline', 'no answer'))],
  ['busy', 'busy', () => classifyResult(settle('busy'))],
  ['needs-decision.conflict', 'conflict', () => classifyResult(settle('conflict'))],
  ['needs-decision.conflict', 'PendingCallError.settled conflict', () => classifyError(new PendingCallError(entry, 'earlier', settle('conflict')))],
  ['needs-decision.double-landing', 'conflict, reason double-landing (I35 S8)', () => classifyResult({ ...settle('conflict'), reason: 'double-landing' })],
  ['needs-decision.double-landing', 'PendingCallError.settled conflict double-landing', () => classifyError(new PendingCallError(entry, 'earlier', { ...settle('conflict'), reason: 'double-landing' }))],
  ['needs-decision.undecidable', 'undecidable', () => classifyResult(settle('undecidable'))],
  ['locked.unreadable', 'unreadable row', () => classifyResult(settle('unreadable'))],
  ['locked.unreadable', 'JournalUnreadableError', () => classifyError(new JournalUnreadableError('k1', new Error('bad tag')))],
  ['foreign', 'foreign', () => classifyResult(settle('foreign'))],
  ['not-sent', 'NotSentError (foreign cause: indexer down before submit)', () => classifyError(new NotSentError('indexer down', { cause: new Error('ECONNREFUSED') }))],
  ['not-sent', 'NotSentError wrapping connector Disconnected', () => classifyError(new NotSentError('lost', { cause: connector('Disconnected') }))],
  ['not-sent.coin-conflict', 'CoinConflictError', () => classifyError(new CoinConflictError([{ other: { label: 'o', pid: 2 }, zswap: [], dust: ['d1'] }]))],
  ['not-sent.value', 'JournalValueError', () => classifyError(new JournalValueError('$.m', 'Map'))],
  ['not-sent.insufficient-funds', 'InsufficientFunds marked not sent', () => classifyError(new NotSentError('no funds', { cause: connector('InsufficientFunds') }))],
  ['not-sent.wallet-refused', 'WalletRefusedError (Rejected at submit, entry kept)', () => classifyError(new WalletRefusedError(connector('Rejected'), refusedEntry, 'kept', '2026-12-19T13:02:00.000Z', ''))],
  ['not-sent.wallet-refused', "WalletRefusedError (the app's NotSentError from submitTx)", () => classifyError(new WalletRefusedError(new NotSentError('app: not sent'), refusedEntry, 'kept', undefined, ''))],
  ['not-sent.node-refused', 'CallNotStoredError pending, reason node-refused (I110)', () => classifyError(new CallNotStoredError(refusedEntry, 'pending', 'x', undefined, { reason: 'node-refused' } as any))],
  ['not-sent.refused-until-ttl', 'pending row, reason refused-until-ttl (in its slot)', () => classifyResult(settleS8('pending', { reason: 'refused-until-ttl' }))],
  ['not-sent.wallet-rejected', 'Rejected marked not sent', () => classifyError(new NotSentError('no', { cause: connector('Rejected') }))],
  ['not-sent.wallet-rejected', 'PermissionRejected marked not sent', () => classifyError(new NotSentError('no', { cause: connector('PermissionRejected') }))],
  ['checking.stale', 'StaleDecisionError', () => classifyError(new StaleDecisionError('k1', { id: 'e' }, { id: 'f' }, 'replaced'))],
  ['checking.pending-call', 'PendingCallError without settled', () => classifyError(new PendingCallError(entry, 'lock busy'))],
  ['checking.pending-call', 'PendingCallError.settled stored', () => classifyError(new PendingCallError(entry, 'earlier', settle('stored')))],
  ['checking.after-fail', 'TxFailedError FailEntirely (midnight-js 6.0.0)', () => classifyError(new TxFailedError('call', rec('FailEntirely'), { circuitId: 'increment', privateState: { n: 1 } }))],
  ['needs-decision.fail-fallible', 'TxFailedError FailFallible', () => classifyError(new TxFailedError('call', rec('FailFallible'), { circuitId: 'increment', privateState: { n: 1 } }))],
  ['needs-decision.not-stored', '#1746 Ledger9PrivateStatesNotStoredError (name)', () => classifyError(named('Ledger9PrivateStatesNotStoredError'))],
  ['needs-decision.unconfirmed', '#1746 Ledger9SubmittedTxUnconfirmedError (name)', () => classifyError(named('Ledger9SubmittedTxUnconfirmedError'))],
  ['halted.deploy-unsettled', 'Ledger8UnconfirmedError', () => classifyError(new Ledger8UnconfirmedError('deploy', 'ab', 'sk' as any, new Error('c')))],
  ['halted.deploy-unsettled', 'Ledger8NotStoredError', () => classifyError(new Ledger8NotStoredError('deploy', 'ab', 'sk' as any, 'private-state', new Error('c')))],
  ['halted.invariant', 'InvariantError', () => classifyError(new InvariantError('I5', 'x'))],
  ['checking.unknown', 'plain Error after the hand-over', () => classifyError(new Error('ECONNRESET'))],
  ['checking.unknown', 'InsufficientFunds NOT marked not sent', () => classifyError(connector('InsufficientFunds'))],
  ['checking.unknown', 'Rejected NOT marked not sent', () => classifyError(connector('Rejected'))],
  ['checking.after-fail', 'TxFailedError of a deploy (ui: any TX_FAILED but call+FailFallible)', () => classifyError(new TxFailedError('deploy', rec('FailEntirely'), { contractAddress: 'ab' as any, signingKey: 'sk' as any }))],
  ['checking.unknown', 'thrown primitive', () => classifyError('boom')],
];

const lines: string[] = [];
let pass = 0;
const seen = new Set<string>();
for (const [row, name, f] of cases) {
  const d = f();
  assert.equal(d.row, row, `${name}: row`);
  assert.equal(d.verdict, VERDICTS[row], `${name}: verdict`);
  seen.add(row); pass++;
  lines.push(`ok  ${row.padEnd(30)} ${d.verdict.padEnd(6)} ${name}`);
}

// The flow-only rows: resume() with no journal entry (by what flow recorded of its last send), and call() on a state
// outside I26. Driven through createFlow with a stub guard.
async function noEntryRow(state: unknown, start: unknown, sent: 'maybe' | 'no' | undefined): Promise<string> {
  const stepRows: string[] = [];
  const intents = new MemoryIntentStore();
  const flow = createFlow({
    guard: { callTx: async () => { throw new NotSentError('stub: not sent'); }, reconcile: async () => [] },
    readState: async () => state, intents, maxRetries: 0, sleep: async () => {},
    onStep: (s) => { if (s.kind === 'decision' && s.from === 'no-entry') stepRows.push(s.decision.row); },
  });
  const key = flow.keyFor('c1', 'ps');
  await intents.set(key, { key, contractAddress: 'c1', privateStateId: 'ps', circuitId: 'increment', startHash: stateHash(start), createdAt: 'x', ...(sent ? { sent } : {}) });
  await flow.resume(key);
  return stepRows[0];
}
// the stored state is no evidence either way (adversarial E2E f1 / f5): only `sent` decides
for (const [row, state, start, sent, how] of [
  ['not-sent.no-entry', { n: 1n }, { n: 1n }, 'no', "resume(), no entry, sent 'no' (flow saw not-sent), state same"],
  ['not-sent.no-entry', { n: 2n }, { n: 1n }, 'no', "resume(), no entry, sent 'no', state moved (another tab's call)"],
  ['needs-decision.no-entry', { n: 1n }, { n: 1n }, 'maybe', "resume(), no entry, sent 'maybe', state same (f1: landed, settled elsewhere)"],
  ['needs-decision.no-entry', { n: 2n }, { n: 1n }, 'maybe', "resume(), no entry, sent 'maybe', state moved (f5: maybe not this call)"],
  ['needs-decision.no-entry', { n: 1n }, { n: 1n }, undefined, 'resume(), no entry, intent of an older flow (no sent field)'],
] as const) {
  const got = await noEntryRow(state, start, sent);
  assert.equal(got, row, how); seen.add(row); pass++;
  lines.push(`ok  ${row.padEnd(30)} ${VERDICTS[row].padEnd(6)} ${how}`);
}
{ // "not sent" after flow saw this send's beforeSubmit (REPORT §1: a wallet that refuses after relaying)
  let f: any;
  const intents = new MemoryIntentStore();
  f = createFlow({
    guard: { callTx: async () => { f.onEvent({ kind: 'beforeSubmit', entry: { key: f.keyFor('c1', 'ps'), id: 'e-late', createdAt: new Date().toISOString(), txIds: ['aa'] } }); throw new NotSentError('no', { cause: connector('Disconnected') }); }, reconcile: async () => [] },
    readState: async () => null, intents, maxWaits: 0, sleep: async () => {},
  });
  const r = await f.call({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'increment' });
  const row = 'checking.handed-over';
  assert.equal(r.decision?.row, row); assert.equal(r.sends, 1); assert.equal((await intents.get(f.keyFor('c1', 'ps')))?.sent, 'maybe');
  seen.add(row); pass++;
  lines.push(`ok  ${row.padEnd(30)} ${VERDICTS[row].padEnd(6)} NotSentError after this send's beforeSubmit event (flow.onEvent)`);
}
{ // S8: RefusedCallLandedError for a refused entry this intent did not record (another call's): a person decides
  const r = await createFlow({ guard: { callTx: async () => { throw new RefusedCallLandedError({ ...refusedEntry, id: 'e-other' }, settleS8('stored', { journal: 'removed' }, { id: 'e-other', refused: refusedEntry.refused })); }, reconcile: async () => [] }, readState: async () => null, sleep: async () => {} }).call({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'increment' });
  const row = 'needs-decision.refused-landed-other';
  assert.equal(r.decision?.row, row); assert.equal(r.status, 'human'); seen.add(row); pass++;
  lines.push(`ok  ${row.padEnd(30)} ${VERDICTS[row].padEnd(6)} RefusedCallLandedError of an entry the intent did not record as refused`);
}
{
  const r = await createFlow({ guard: { callTx: async () => { throw new Error('unexpected callTx'); }, reconcile: async () => [] }, readState: async () => ({ m: new Map() }) }).call({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'increment' });
  const row = 'needs-decision.not-comparable';
  assert.equal(r.decision?.row, row); assert.equal(r.sends, 0); seen.add(row); pass++;
  lines.push(`ok  ${row.padEnd(30)} ${VERDICTS[row].padEnd(6)} call() on a stored state outside I26`);
}

// every row walked; the 9 outcomes all covered
for (const r of ROWS) assert.ok(seen.has(r.row), `row ${r.row} not walked`);
for (const o of OUTCOMES) { const d = classifyResult(settle(o)); assert.ok(ROWS.some((r) => r.row === d.row && r.verdict === d.verdict), `outcome ${o}: row ${d.row} not in the table`); }
// I35: retry only on rows with no chain effect
for (const r of ROWS) if (r.verdict === 'retry') assert.ok(/^(not-sent|dropped)(\.|$)/.test(r.row), `${r.row}: retry outside not-sent / dropped`);
// CallNotStoredError is never "not sent" (so a not-sent row can never come from a handed-over call)
assert.equal(wasNotSent(new CallNotStoredError(entry, 'dropped', 'x')), false);

// The README table is this table (doc == code).
const md = readFileSync(new URL('../flow/README.md', import.meta.url), 'utf8');
const mdRows = [...md.matchAll(/^\| `([a-z.-]+)` \| (done|retry|wait|human) \|/gm)].map((m) => `${m[1]}=${m[2]}`);
assert.deepEqual(mdRows, ROWS.map((r) => `${r.row}=${r.verdict}`), 'flow/README.md table differs from flow/table.ts');

console.log(lines.join('\n'));
console.log(`\nF3: ${ROWS.length} rows in flow/table.ts = flow/README.md; ${pass} inputs, every row walked (${seen.size}/${ROWS.length}); 9 outcomes covered; retry only on not-sent/dropped (I35)`);
