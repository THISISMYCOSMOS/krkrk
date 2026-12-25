// The F3 table: every input flow can meet -> verdict -> what flow does. flow/classify.ts reads its verdicts from here,
// flow/README.md prints it (test/flow.table.ts checks the README rows equal these), and test/flow.table.ts drives a
// real input through every row.
import type { Verdict } from './classify.ts';

export interface Row {
  /** ui copy key (`state` or `state.reason`, CONTRACTS 5.1 / 5.5). */
  row: string;
  verdict: Verdict;
  /** Official / call-guard names that land on this row. */
  input: string;
  /** What flow does. */
  action: string;
}

const SEND = 'guard.callTx로 다시 보냄(드라이브당 최대 maxRetries회)';
const WAIT = '보내지 않음. retryAfterMs(없으면 기본값) 뒤 reconcile()을 묻고 그 줄로 다시 판정';
const STOP = '멈춤. 의도를 남기고 사람에게 넘김(자동 resume은 보내지 않음)';

export const ROWS: readonly Row[] = [
  // 9 outcomes of call-guard (reconcile() row, 'settled' event, CallNotStoredError, PendingCallError.settled)
  { row: 'done', verdict: 'done', input: '의도가 적어 둔 항목(`entryId`)의 `stored`, callTx 값', action: '의도 지움, 끝' },
  { row: 'done.refused-landed', verdict: 'done', input: '이 의도의 거절된 항목(`entry.refused`)의 `stored` 줄, 또는 RefusedCallLandedError(`settled` stored)이고 그 항목이 이 의도가 거절로 적어 둔 것(`refusedIds`): 지갑이 거절했다던 보내기가 결국 착지(I35 S8)', action: '의도 지움, 끝(다시 보내지 않음)' },
  { row: 'done.landed-untold', verdict: 'done', input: '이 의도의 항목의 `stored`, reason `landed-untold`(`holdUntold`를 켠 guard, I50: 착지했고 아직 아무도 못 들음)', action: '의도 지움, `acknowledge(key, { id })`, 끝. 다음 의도는 새 동작이라 이 항목이 막으면 안 됨' },
  { row: 'dropped', verdict: 'retry', input: '이 의도 항목의 `dropped`(체인이 못 들어간다고 증명, I35)', action: SEND },
  { row: 'dropped.failed', verdict: 'retry', input: '`dropped`, detail FailEntirely(TTL+여유 지남)', action: SEND },
  { row: 'pending', verdict: 'wait', input: '`pending`', action: WAIT },
  { row: 'pending.no-wallet-answer', verdict: 'wait', input: '`pending`, reason `no-wallet-answer`(지갑이 바이트를 받고 아직 답하지 않음, 체인에도 아직 없음, I49)', action: WAIT },
  { row: 'pending.resent', verdict: 'wait', input: '`pending`, reason `resent`(일지에 적은 같은 바이트를 TTL 전에 다시 넘김, I47)', action: WAIT },
  { row: 'pending.carried-unsent', verdict: 'wait', input: '`pending`, reason `carried-unsent`(백업에 실려 온 호출, 이 기기는 아직 안 보냄: 같은 요청을 다시 누르면 같은 바이트를 넘김, I152)', action: WAIT },
  { row: 'pending.hand-over-refused', verdict: 'wait', input: '`pending`, reason `hand-over-refused`(같은 바이트를 다시 넘겼는데 지갑이 거절함, 잠긴 지갑도 이렇게 답함, I47)', action: WAIT },
  { row: 'pending.failed-until-ttl', verdict: 'wait', input: '`pending`, detail FailEntirely(TTL+여유 전: 같은 바이트가 아직 착지 가능)', action: WAIT },
  { row: 'offline', verdict: 'wait', input: '`offline`', action: WAIT },
  { row: 'busy', verdict: 'wait', input: '`busy`', action: WAIT },
  { row: 'needs-decision.conflict', verdict: 'human', input: '`conflict`', action: `${STOP}: resolve(key, action, seen)` },
  { row: 'needs-decision.double-landing', verdict: 'human', input: '`conflict`, reason `double-landing`(거절된 호출과 그 뒤 호출이 둘 다 착지했을 수 있음, I35 S8). 이 의도가 거절로 적어 둔 옆 항목(`<key>.r.<id>`)의 줄도', action: `${STOP}: resolve(key, action, seen)(\`drop\`이면 allowLanded)` },
  { row: 'needs-decision.undecidable', verdict: 'human', input: '`undecidable`', action: `${STOP}: resolve(key, action, seen)` },
  { row: 'locked.unreadable', verdict: 'human', input: '`unreadable`, JournalUnreadableError', action: `${STOP}: 비밀번호 다시 또는 운영자 discard` },
  { row: 'foreign', verdict: 'human', input: '`foreign`', action: `${STOP}: 계정·망 바꾸기 또는 운영자 discard` },
  // errors (CONTRACTS 5.5 order: guard first, then official)
  { row: 'not-sent', verdict: 'retry', input: 'wasNotSent(err) / NotSentError(원인 무엇이든), PendingCallError 없이 표시된 것', action: SEND },
  { row: 'not-sent.coin-conflict', verdict: 'wait', input: 'CoinConflictError(보내지 않음, 다른 거래가 같은 코인)', action: WAIT },
  { row: 'not-sent.value', verdict: 'human', input: 'JournalValueError(같은 호출은 같은 이유로 또 실패)', action: STOP },
  { row: 'not-sent.insufficient-funds', verdict: 'human', input: 'DAppConnectorAPIError `InsufficientFunds`(4.1.0), wasNotSent일 때만', action: `${STOP}: 잔액 채우기` },
  { row: 'not-sent.wallet-refused', verdict: 'human', input: 'WalletRefusedError(지갑이 submitTx에서 거절했다고 답함, 항목은 `refusedEntry`로 TTL+여유까지 남음, I35 S8)', action: `${STOP}: 사람이 거절함. retry(key)·새 call()은 guard.callTx로만 보냄(같은 guard가 그 항목을 먼저 체인에 묻고, 착지했으면 보내지 않음). 의도는 \`sent: 'maybe'\` 그대로` },
  { row: 'not-sent.refused-until-ttl', verdict: 'retry', input: '이 의도 항목의 `pending`, reason `refused-until-ttl`(거절된 항목이 아직 체인에 없음, 다음 호출을 막지 않음)', action: `${SEND}. guard가 그 항목을 먼저 체인에 묻고 옆으로 옮김(착지했으면 RefusedCallLandedError). 사람 판정 뒤의 resume()은 보내지 않음` },
  { row: 'not-sent.node-refused', verdict: 'human', input: 'CallNotStoredError 또는 이 의도 항목의 `pending`, reason `node-refused`(노드가 받지 않음, 체인에도 없음, I110)', action: `${STOP}: 그사이 값이 바뀌었을 수 있어 사람이 정함. retry(key)는 guard가 앞 항목을 먼저 체인에 묻고 옆으로 옮긴 뒤 새로 보냄(착지했으면 보내지 않음)` },
  { row: 'not-sent.wallet-rejected', verdict: 'human', input: 'DAppConnectorAPIError `Rejected`·`PermissionRejected`, wasNotSent일 때만', action: `${STOP}: 사람이 거절함` },
  { row: 'checking.stale', verdict: 'wait', input: 'StaleDecisionError', action: WAIT },
  { row: 'checking.pending-call', verdict: 'wait', input: 'PendingCallError(settled 없음 또는 stored·dropped)', action: WAIT },
  { row: 'checking.after-fail', verdict: 'wait', input: 'TxFailedError `MIDNIGHT_JS_C_TX_FAILED` `FailEntirely`(guard 밖)', action: WAIT },
  { row: 'needs-decision.fail-fallible', verdict: 'human', input: 'TxFailedError `FailFallible`, operation call', action: STOP },
  { row: 'needs-decision.not-stored', verdict: 'human', input: '`Ledger9PrivateStatesNotStoredError`(#1746 초안, 있으면 name으로)', action: STOP },
  { row: 'needs-decision.unconfirmed', verdict: 'human', input: '`Ledger9SubmittedTxUnconfirmedError`(#1746 초안, 있으면 name으로)', action: STOP },
  { row: 'halted.deploy-unsettled', verdict: 'human', input: 'Ledger8UnconfirmedError `MIDNIGHT_JS_C_LEDGER8_UNCONFIRMED`, Ledger8NotStoredError `MIDNIGHT_JS_C_LEDGER8_NOT_STORED`', action: `${STOP}: 다시 배포 금지` },
  { row: 'halted.invariant', verdict: 'human', input: 'InvariantError', action: `${STOP}: doctor --bundle` },
  { row: 'checking.unknown', verdict: 'wait', input: '그 밖의 오류(표시 없는 InsufficientFunds 포함): 노드에 갔을 수 있음', action: WAIT },
  // flow's own rows (the journal holds nothing for the key; not-comparable: call() start)
  { row: 'not-sent.no-entry', verdict: 'retry', input: '일지에 이 의도의 항목 없음(다른 항목의 `stored`·`dropped` 줄 포함) + flow가 마지막 보내기의 "안 보냄"(wasNotSent)·`dropped`를 직접 봄(의도 `sent: \'no\'`)', action: SEND },
  { row: 'needs-decision.no-entry', verdict: 'human', input: '일지에 이 의도의 항목 없음(다른 항목의 `stored`·`dropped` 줄, 항목을 적어 두지 못한 의도 포함) + 마지막 보내기의 결과를 flow가 못 봄(의도 `sent: \'maybe\'`·없음): 다른 reconcile()·watch()가 저장했거나 안 갔을 수 있음. 저장된 상태가 같든 다르든', action: `${STOP}: 반영을 확인한 뒤 abandon(key), 안 됐으면 그 뒤 새 call()` },
  { row: 'checking.handed-over', verdict: 'wait', input: 'wasNotSent 표시인데 flow가 이 보내기의 `beforeSubmit`·`submitted` 이벤트를 이미 봄: 노드에 갔을 수 있음(REPORT §1)', action: `${WAIT}. 의도는 \`sent: 'maybe'\` 그대로` },
  { row: 'needs-decision.refused-landed-other', verdict: 'human', input: 'RefusedCallLandedError인데 그 거절된 항목이 이 의도가 적어 둔 것이 아님(앱이 같은 비공개 상태로 직접 부른 호출, 다른 탭) 또는 `holdUntold` guard가 같은 요청이 앞서 반영됐다며 붙잡음(PendingCallError, `settled` `landed-untold`, I50): 이 의도는 보내지 않았음', action: `${STOP}: 이 동작을 한 번 더 원하는지 사람이 정함(retry(key)면 보냄, 아니면 abandon(key))` },
  { row: 'needs-decision.not-comparable', verdict: 'human', input: 'call() 시작 때 저장된 상태가 I26 밖(해시로 비교 불가)', action: STOP },
];

/** Fallbacks when ui/core gives a state with a reason flow has no row for (the state's own verdict). */
export const STATE_VERDICTS: Readonly<Record<string, Verdict>> = {
  done: 'done', dropped: 'retry', pending: 'wait', offline: 'wait', busy: 'wait', checking: 'wait',
  'not-sent': 'retry', 'needs-decision': 'human', locked: 'human', foreign: 'human', halted: 'human',
};
