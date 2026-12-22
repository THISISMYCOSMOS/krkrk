// Shared inputs for the ui/core tests: real call-guard events, results and errors (src/index.ts), plus the official
// midnight-js error shapes (CONTRACTS 5.5 matches them by code / name).
import { entryInfo, PendingCallError, WalletRefusedError, RefusedCallLandedError, CallNotStoredError, StaleDecisionError, NotSentError, InvariantError, JournalValueError, JournalUnreadableError, CoinConflictError, type GuardEvent, type SettleResult } from '../../src/index.ts';
import { initialCall, type CallModel, type CallState, type CallInput } from '../../ui/core/index.ts';

export const K = 'key-1';
export const H1 = 'hash-stored-1';
export const H2 = 'hash-stored-2';
export const info = (id: string, phase: 'reserved' | 'built' | 'submitting' | 'submitted' = 'submitted') =>
  entryInfo({ key: K, id, contractAddress: 'c1', privateStateId: 'ps', circuitId: 'vote', phase, txIds: ['ee01'], ttl: '2026-12-19T13:00:00.000Z', createdAt: 't', updatedAt: 't' });
/** S8 (I35): an entry the wallet said it refused; `aside`: moved out of its slot by a later call (key <slot>.r.<id>). */
export const refusedInfo = (id: string, aside = false) =>
  entryInfo({ key: aside ? `${K}.r.${id}` : K, id, contractAddress: 'c1', privateStateId: 'ps', circuitId: 'vote', phase: 'submitted', txIds: ['ee01'], ttl: '2026-12-19T13:00:00.000Z', refused: '2026-12-19T12:00:00.000Z', ...(aside ? { slot: K } : {}), createdAt: 't', updatedAt: 't' });
export const settled = (outcome: SettleResult['outcome'], id: string | null = 'A', extra: Partial<SettleResult> = {}): GuardEvent =>
  ({ kind: 'settled', entry: id === null ? { key: K } : info(id), outcome, detail: `d-${outcome}`, ms: 1, journal: outcome === 'stored' || outcome === 'dropped' ? 'removed' : 'kept', ...extra } as GuardEvent);
export const result = (outcome: SettleResult['outcome'], id: string | null = 'A', extra: Partial<SettleResult> = {}): SettleResult =>
  ({ key: K, ...(id === null ? {} : { entry: info(id) }), outcome, detail: `d-${outcome}`, ms: 1, journal: outcome === 'stored' || outcome === 'dropped' ? 'removed' : 'kept', ...extra });

export const official = {
  failEntirely: Object.assign(new Error('tx failed'), { name: 'TxFailedError', code: 'MIDNIGHT_JS_C_TX_FAILED', operation: 'call', record: { status: 'FailEntirely' } }),
  failFallible: Object.assign(new Error('tx failed'), { name: 'TxFailedError', code: 'MIDNIGHT_JS_C_TX_FAILED', operation: 'call', record: { status: 'FailFallible' } }),
  insufficientRaw: Object.assign(new Error('no funds'), { type: 'DAppConnectorAPIError', code: 'InsufficientFunds', reason: 'balance' }),
  ledger8Unconfirmed: Object.assign(new Error('deploy unconfirmed'), { name: 'Ledger8UnconfirmedError', code: 'MIDNIGHT_JS_C_LEDGER8_UNCONFIRMED' }),
  ledger8NotStored: Object.assign(new Error('deploy not stored'), { name: 'Ledger8NotStoredError', code: 'MIDNIGHT_JS_C_LEDGER8_NOT_STORED' }),
  ledger9NotStored: Object.assign(new Error('x'), { name: 'Ledger9PrivateStatesNotStoredError' }),
  ledger9Unconfirmed: Object.assign(new Error('x'), { name: 'Ledger9SubmittedTxUnconfirmedError' }),
};
export const errors = {
  notSent: new NotSentError('indexer down before submit', { cause: new Error('ECONNREFUSED') }),
  notSentFunds: new NotSentError('wallet', { cause: official.insufficientRaw }),
  notSentRejected: new NotSentError('wallet', { cause: Object.assign(new Error('no'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' }) }),
  value: new JournalValueError('$.m', 'Map'),
  coin: new CoinConflictError([{ other: { label: 'vote', pid: 1 }, zswap: ['z'], dust: [] }]),
  notStoredPending: new CallNotStoredError(info('A'), 'pending', 'not on chain yet', 60_000, { journal: 'kept', chainTime: '2026-12-19T12:00:00.000Z', settlesAfter: '2026-12-19T13:02:00.000Z' }),
  notStoredConflict: new CallNotStoredError(info('A'), 'conflict', 'changed', undefined, { journal: 'kept', storedHash: H2 }),
  pendingCall: new PendingCallError(info('A'), 'busy'),
  pendingCallSettled: new PendingCallError(info('A'), 'earlier call', { key: K, entry: info('A'), outcome: 'conflict', detail: 'c', ms: 1, journal: 'kept', storedHash: H2 }),
  pendingCallHealed: new PendingCallError(info('A'), 'earlier call', { key: K, entry: info('A'), outcome: 'stored', detail: 's', ms: 1, journal: 'kept' }),
  unreadable: new JournalUnreadableError(K, new Error('bad password')),
  stale: new StaleDecisionError(K, { id: 'A', storedHash: H1 }, { id: 'A', storedHash: H2 }, 'changed'),
  invariant: new InvariantError('I5', 'x'),
  // S8 (I35): the wallet refused at submit (entry kept as refusedEntry); a refused call that landed stops the next call
  walletRefused: new WalletRefusedError(Object.assign(new Error('user rejected'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'user' }), refusedInfo('A') as never, 'kept', '2026-12-19T13:02:00.000Z', ''),
  refusedLanded: new RefusedCallLandedError(refusedInfo('A') as never, { key: K, entry: refusedInfo('A'), outcome: 'stored', detail: 'landed in block 7; saved', ms: 1, journal: 'removed' }),
  refusedLandedPartly: new RefusedCallLandedError(refusedInfo('A') as never, { key: K, entry: refusedInfo('A'), outcome: 'undecidable', detail: 'FailFallible', ms: 1, journal: 'kept', storedHash: H2, reason: 'fail-fallible' }),
  unknown: new Error('socket hang up'),
  thrownString: 'boom' as unknown,
};

/** A model sitting in each state, as the reducer would leave it (entry 'A' unless the state has none). */
export function inState(s: CallState): CallModel {
  const m = initialCall(K);
  switch (s) {
    case 'idle': return m;
    case 'checking': return { ...m, state: s, entryId: 'A', rank: 0 };
    case 'working': return { ...m, state: s, entryId: 'A', rank: 1 };
    case 'submitting': return { ...m, state: s, entryId: 'A', rank: 2 };
    case 'waiting': return { ...m, state: s, entryId: 'A', rank: 3 };
    case 'done': return { ...m, state: s, entryId: 'A', rank: 4, closed: ['A'] };
    case 'not-sent': return { ...m, state: s, rank: 4, closed: ['A'] };
    case 'dropped': return { ...m, state: s, entryId: 'A', rank: 4, closed: ['A'] };
    case 'pending': return { ...m, state: s, entryId: 'A', rank: 4, retryAfterMs: 60_000 };
    case 'needs-decision': return { ...m, state: s, reason: 'conflict', entryId: 'A', rank: 4, seen: { id: 'A', storedHash: H1 } };
    case 'locked': return { ...m, state: s, reason: 'unreadable', rank: 4, seen: {} };
    case 'foreign': return { ...m, state: s, entryId: 'A', rank: 4, seen: { id: 'A' } };
    default: return { ...m, state: s, entryId: 'A', rank: 4 };
  }
}

/** The input columns of the state × input table. */
export const COLUMNS: readonly [string, CallInput][] = [
  ['start', { type: 'start' }],
  ['ev journal(built)', { type: 'event', event: { kind: 'journal', entry: info('A', 'built') } }],
  ['ev beforeSubmit', { type: 'event', event: { kind: 'beforeSubmit', entry: info('A', 'submitting') } }],
  ['ev submitted', { type: 'event', event: { kind: 'submitted', entry: info('A', 'submitted') } }],
  ['ev settled stored', { type: 'event', event: settled('stored') }],
  ['ev settled pending', { type: 'event', event: settled('pending', 'A', { retryAfterMs: 1000 } as never) }],
  ['ev settled dropped', { type: 'event', event: settled('dropped') }],
  ['ev settled conflict', { type: 'event', event: settled('conflict', 'A', { storedHash: H2 } as never) }],
  ['ev settled undecidable', { type: 'event', event: settled('undecidable', 'A', { storedHash: H2 } as never) }],
  ['ev settled offline', { type: 'event', event: settled('offline') }],
  ['ev settled busy', { type: 'event', event: settled('busy') }],
  ['ev settled unreadable', { type: 'event', event: settled('unreadable', null) }],
  ['ev settled foreign', { type: 'event', event: settled('foreign') }],
  ['ev resolved', { type: 'event', event: { kind: 'resolved', key: K, action: 'store', entry: info('A'), journal: 'removed' } }],
  ['ev warning', { type: 'event', event: { kind: 'warning', key: K, code: 'hold-release-failed', detail: 'x' } }],
  ['reconciled []', { type: 'reconciled', results: [] }],
  ['reconciled [pending]', { type: 'reconciled', results: [result('pending')] }],
  ['callSettled', { type: 'callSettled', value: { status: 'SucceedEntirely', journal: 'kept' } }],
  ['callFailed NotSentError', { type: 'callFailed', error: errors.notSent }],
  ['callFailed CallNotStored pending', { type: 'callFailed', error: errors.notStoredPending }],
  ['callFailed PendingCallError', { type: 'callFailed', error: errors.pendingCall }],
  ['callFailed PendingCallError.settled conflict', { type: 'callFailed', error: errors.pendingCallSettled }],
  ['callFailed StaleDecisionError', { type: 'callFailed', error: errors.stale }],
  ['callFailed InvariantError', { type: 'callFailed', error: errors.invariant }],
  ['callFailed TxFailed FailEntirely', { type: 'callFailed', error: official.failEntirely }],
  ['callFailed TxFailed FailFallible', { type: 'callFailed', error: official.failFallible }],
  ['callFailed NotSent(InsufficientFunds)', { type: 'callFailed', error: errors.notSentFunds }],
  ['callFailed InsufficientFunds unmarked', { type: 'callFailed', error: official.insufficientRaw }],
  ['callFailed Ledger8Unconfirmed', { type: 'callFailed', error: official.ledger8Unconfirmed }],
  ['callFailed unknown', { type: 'callFailed', error: errors.unknown }],
  ['decisionFailed Stale', { type: 'decisionFailed', error: errors.stale }],
  ['user call', { type: 'user', action: 'call' }],
  ['user retry', { type: 'user', action: 'retry' }],
  ['user confirm', { type: 'user', action: 'confirm' }],
  ['user recheck', { type: 'user', action: 'recheck' }],
  ['importApplying on', { type: 'importApplying', on: true }],
];
