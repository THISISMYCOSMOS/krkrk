// The part of the situation table (criterion 13 of docs/COMPLETION-CRITERIA-V7.md) that a person wrote: the rows and columns, what cannot happen and where the code says
// so, what a red cell means, and the cell of each late defect (docs/LATE-DEFECTS.md). Everything else comes from the runs: docs/status/make.ts.
export const PATHS: Record<string, string> = { b: '브라우저 시작 길', n: 'Node 길' };
export const ROWS: Record<string, string> = {
  call: '보통 호출', plain: '비공개 상태 없는 호출', batch: '묶음', deploy: '배포', key: '관리 키 교체', pay: '이체', steps: '여러 단계', backup: '백업', restore: '복구', adopt: '옮겨 오기', first: '처음 참여', recover: '다시 맞추기', result: '반환값 받기', cancel: '그만두기', docs: '문서 예시 그대로 돌리기',
};
/** id: [group, name]. The columns of V7, and one more ("w-lied-late", LIMITS 24), because the answer differs there. */
export const COLS: Record<string, [string, string]> = {
  'cut-before': ['끊김', '넘기기 전에 끊김'], 'cut-after': ['끊김', '넘긴 직후에 끊김'], 'cut-landed': ['끊김', '들어간 뒤 저장 전에 끊김'], power: ['끊김', '전원 끊김(저장소가 뒤로 감)'],
  'w-refuse': ['지갑', '거절'], 'w-silent': ['지갑', '답 없음'], 'w-gone': ['지갑', '연결 끊김'], 'w-lied': ['지갑', '거절이라 했는데 들어감'], 'w-lied-late': ['지갑', '거절이라 했는데 30초가 지난 뒤에 들어감'],
  'c-node': ['체인', '노드 거절'], 'c-part': ['체인', '일부만 성공'], 'c-index': ['체인', '인덱서 멈춤이나 틀린 답'], 'c-other': ['체인', '다른 망, 새로 만든 망'],
  'p-same': ['사람', '같은 요청 다시'], 'p-diff': ['사람', '다른 요청'], 'p-tab': ['사람', '두 번째 탭이나 프로세스'], 'p-device': ['사람', '다른 기기'], 'p-account': ['사람', '계정 바꿈'],
  's-fail': ['저장', '쓰기·읽기 실패'], 's-wiped': ['저장', '저장소 지워짐'], 's-old': ['저장', '옛 판(0.1.1-rc5)의 데이터'], 'v-silent': ['증명', '증명 서버 답 없음'], 'v-dust': ['증명', 'DUST 부족'],
  't-late': ['때', '늦게 온 옛 답'], 't-both': ['때', '두 작업이 동시에'], 't-frozen': ['때', '멈췄다 깬 탭이나 프로세스'], 't-over': ['때', '약속한 기다림을 넘김'],
  'a-types': ['앱', 'Map·Set·Date 같은 값'], 'a-over': ['앱', '앱이 상태를 새 값으로 덮어씀'], 'a-nfc': ['앱', '비밀번호의 NFC·NFD'],
};
/** Which test prints the line of a cell. */
export const testOf = (id: string) => { const [p, row] = id.split('.'); return p === 'n' ? 'test/situations.node.unit.ts' : p === 'x' ? '' : ['backup', 'restore', 'adopt', 'first', 'recover', 'result', 'cancel'].includes(row) ? 'test/situations.more.unit.ts' : 'test/situations.unit.ts'; };
const NOTHING_SENT = ['cut-after', 'cut-landed', 'w-refuse', 'w-silent', 'w-gone', 'w-lied', 'w-lied-late', 'c-node', 'c-part', 'v-silent', 'v-dust'], REQUESTS = ['call', 'plain', 'batch', 'deploy', 'key', 'pay', 'steps', 'docs'];
export interface Never { path: string; rows: string[]; cols: string[]; why: string; at: string }
/** Cannot happen: why, and the code that says so (a file and a text in it; make.ts looks whether it is still there). */
export const NEVER: Never[] = [
  { path: 'b', rows: ['first', 'adopt'], cols: NOTHING_SENT, why: '참여와 옮겨 오기는 거래를 만들지 않아요. 지갑의 승인, 증명 서버, 노드를 부르지 않고 넘기는 순간도 없어요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요', at: 'start/adopt.ts :: adoptInto' },
  { path: 'n', rows: ['first', 'adopt'], cols: NOTHING_SENT, why: '`vault.create()`와 `vault.open()`은 저장소만 써요. 지갑의 승인, 증명 서버, 노드를 부르지 않아요. 저장하는 순간에 끊기는 것은 "넘기기 전에 끊김" 칸이 쓰기마다 봐요', at: 'vault/index.ts :: create' },
  { path: 'b', rows: [...REQUESTS, 'backup', 'adopt', 'first', 'recover', 'result', 'cancel'], cols: ['a-nfc'], why: '시작 길에는 사람이 정하는 비밀번호가 없어요. 저장소의 비밀은 기기가 만들고, 사람이 치는 것은 복구 코드 하나예요(그것은 "복구" 줄에서 봐요)', at: 'start/index.ts :: deviceSecret' },
  { path: 'b', rows: ['cancel'], cols: ['a-types'], why: '그만두기는 앱의 값을 받지도 저장하지도 않아요', at: 'start/index.ts :: cancel' },
  { path: 'n', rows: ['cancel'], cols: ['a-types'], why: '`guard.cancel(key, { id })`은 앱의 값을 받지도 저장하지도 않아요', at: 'src/guard.ts :: cancel(' },
];
/** The same thing as another cell: what comes after is that cell. */
export const SAME: Record<string, [string, string]> = {
  'b.cancel.w-lied-late': ['b.call.w-lied-late', '넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요'], 'n.cancel.w-lied-late': ['n.call.w-lied-late', '넘긴 뒤에는 그만둘 수 없어서(`handed-over`) 보통 호출과 같아요'],
  'n.backup.a-nfc': ['n.restore.a-nfc', '백업 파일의 비밀번호는 복구할 때 두 꼴이 다 맞는지로 봐요'], 'n.recover.a-nfc': ['n.call.a-nfc', '저장소가 열리지 않아 앱이 시작에서 멈춰요'], 'n.result.a-nfc': ['n.call.a-nfc', '저장소가 열리지 않아 앱이 시작에서 멈춰요'], 'n.cancel.a-nfc': ['n.call.a-nfc', '저장소가 열리지 않아 앱이 시작에서 멈춰요'],
};
/** Not kept and not a matter of one test: the Node path has no such function (docs/LIMITS.md, "본체가 안 하는 일"). */
export const ABSENT: Record<string, { why: string; silent: 'loss' | 'double' }> = {
  deploy: { why: '`createCallGuard`에는 배포가 없어요. midnight-js의 `deployContract`를 바로 부르면 끊겼을 때 주소와 관리 키와 첫 상태를 잃을 수 있어요', silent: 'loss' },
  key: { why: '`createCallGuard`에는 관리 키 교체가 없어요. midnight-js의 것을 바로 부르면 끊겼을 때 새 키를 잃을 수 있어요', silent: 'loss' },
  pay: { why: '`createCallGuard`에는 지갑 이체가 없어요. 지갑을 바로 부르면 끊긴 뒤 다시 눌러 두 번 나갈 수 있어요', silent: 'double' },
  steps: { why: '`createCallGuard`에는 여러 단계 묶기가 없어요. 단계마다 `callTx`를 부르면 어디까지 했는지는 앱이 알아야 해요', silent: 'double' },
};
/** What the red cells come from. sev: 1 state or money can be lost or done twice, 2 a dead end or a false sentence. */
export const ROOTS: { id: string; sev: 1 | 2; what: string; cells: string[] }[] = [
  { id: 'R1', sev: 1, what: '페이지가 열린 채 지갑의 계정을 바꾸면 요청이 바꾼 계정으로 나가고 "됐어요"라고 해요. 앞 계정의 비공개 상태로 만든 요청이에요. `start/index.ts`가 `scopeNow`에 처음 계정을 그대로 돌려줘서 비교가 늘 같아요. 배포와 이체는 지갑에 다시 물어서 막혀요', cells: ['b.call.p-account', 'b.plain.p-account', 'b.batch.p-account', 'b.key.p-account', 'b.steps.p-account', 'b.docs.p-account', 'b.first.p-account', 'b.adopt.p-account'] },
  { id: 'R2', sev: 1, what: '비공개 상태 없는 호출이 들어간 뒤 기기를 바꾸거나 저장소가 지워지면, 복구 코드가 있어도 같은 요청이 한 번 더 나가고 아무 말이 없어요. 백업에 그 요청의 기록이 없어요', cells: ['b.plain.p-device', 'b.plain.s-wiped'] },
  { id: 'R3', sev: 1, what: 'Node 예시로 만든 백업을 다른 기기에서 복구하면, 결과를 못 들은 채 들어간 요청이 다시 눌렸을 때 한 번 더 나가요. 파일의 `untold`에는 적혀 있는데 `importBackup`이 그 요청을 멈춰 세우지 않고, 문서 예시도 화면에 말하지 않아요', cells: ['n.call.p-device', 'n.plain.p-device', 'n.batch.p-device', 'n.restore.cut-before', 'n.restore.cut-after', 'n.restore.cut-landed', 'n.restore.c-index', 'n.restore.c-other', 'n.restore.p-device', 'n.restore.s-old', 'n.result.p-device'] },
  { id: 'R4', sev: 1, what: '앱이 `setSigningKey`로 계약의 관리 키를 덮으면 막지도 알리지도 않아요. 지금 계약이 받는 키가 기기에서 없어져요. 상태는 막혀요(I83)', cells: ['b.key.a-over'] },
  { id: 'R5', sev: 1, what: '키를 바꾼 뒤 일지를 지우는 쓰기가 실패하면 "저장 공간이 부족해요"만 남아요. 새로 고친 뒤에도 바뀌었다는 말이 없어서, 다시 누르면 한 번 더 바꿔요', cells: ['b.key.s-fail'] },
  { id: 'R6', sev: 2, what: '전원이 끊겨 저장소가 뒤로 가면 상태는 돌아오는데, 다음 요청이 "다른 기기가 이 데이터를 이어 가고 있어요"로 멈춰요. 다른 기기는 없어요. `takeOver()`를 누르면 풀려요. 백업 기록이 둘째 자리(I80)에 없어요', cells: ['b.call.power', 'b.batch.power', 'b.deploy.power', 'b.key.power', 'b.pay.power', 'b.steps.power', 'b.docs.power'] },
  { id: 'R7', sev: 2, what: '관리 키 교체에서 증명 서버나 지갑 창이 답하지 않으면 끝나지 않고, 줄도 그만두기도 없어요. 다시 누르면 보낸 적이 없는데 "확인하고 있어요"라고 해요. 새로 고쳐야 풀려요', cells: ['b.key.w-silent', 'b.key.v-silent', 'b.key.t-late'] },
  { id: 'R8', sev: 2, what: '새 기기가 다른 망(또는 새로 만들기 전의 망)에서 페이지를 한 번 열기만 해도 빈 저장소가 그 망의 것이 돼요. 제 망으로 돌아와도 복구와 참여가 "다른 네트워크의 데이터가 저장돼 있어요"로 막히고 푸는 길이 없어요. 저장된 것은 없어요', cells: ['b.restore.c-other'] },
  { id: 'R9', sev: 2, what: '인덱서가 연결만 받고 답하지 않으면 참여가 끝나지 않고 아무 말도 없어요. `contractWaitMs`는 "없다"는 답만 기다리고, 답이 없는 것은 재지 않아요. Node 예시의 `join()`도 같아요', cells: ['b.first.t-over', 'b.adopt.t-over', 'n.first.t-over', 'n.adopt.t-over'] },
  { id: 'R10', sev: 2, what: '단계 하나가 거절된 뒤 다시 눌러 들어가고, 거절됐다던 것이 늦게 또 들어가면 "다른 곳에서 바뀌었어요"라고 말해요. 두 번 됐다는 말이 아니에요', cells: ['b.steps.w-lied-late'] },
  { id: 'R11', sev: 2, what: 'Node 예시에서 복구를 잇달아 두 번 누르면 하나가 파일 시스템 오류(`ENOENT … restore-unfinished.tmp`)로 던져져요. 두 누름이 같은 임시 파일 이름을 써요. 잃는 것은 없고 다른 하나가 복구를 끝내요', cells: ['n.restore.p-same'] },
];
/** Things late defects were found in that are no action of a person or an app: the claims, the measuring tools, the tools beside the library. `line`: a text of the check's own ok line. */
export const EXTRA: Record<string, { what: string; test: string; line: string } | { what: string; blank: string }> = {
  'x.docs.claims': { what: '문서의 숫자·링크·설치 줄이 코드와 기록에 맞음', test: 'test/docs.check.ts', line: 'console.log(' },
  'x.docs.run': { what: '문서의 START 예시가 그대로 돌아감', test: 'test/docs.run.unit.ts', line: 'console.log(' },
  'x.docs.brag': { what: '문서가 잰 것보다 크게 말하지 않음', blank: '사람이 읽어서 봐요(기준 12와 16). 문장이 크게 말하는지 보는 기계 검사는 없어요' },
  'x.tool.audit': { what: 'audit: 놓침과 잘못 짚음', test: 'test/audit.unit.ts', line: 'C-call-no-journal' },
  'x.tool.flow': { what: 'flow: 들어간 호출을 다시 보내지 않음, 거짓 "완료"가 없음', test: 'test/flow.run.ts', line: 'console.log(' },
  'x.tool.lab': { what: 'lab: 끊은 칸이 정말 끊겼는지 스스로 봄', test: 'test/lab/injection.unit.ts', line: 'console.log(' },
  'x.harness.models': { what: '모델 시험과 측정 스크립트가 위험한 것을 기대값으로 굳히지 않음', blank: '변이가 시험을 빨갛게 하는지(기준 9)로만 봐요. 저장소의 모양이나 "값 없음"을 0으로 세는지 보는 검사는 없어요' },
  'x.api.recipient': { what: '받는 사람의 암호 키를 넘기는 호출', test: 'test/start.unit.ts', line: 'callTxWith: the recipient key is passed on' },
  'x.api.assert': { what: '회로가 막은 요청(assert)', test: 'test/accept.unit.ts', line: 'I142: a failed assert is contract-refused' },
  'x.api.release': { what: '보내지 않은 거래가 지갑 코인을 묶어 두지 않음', test: 'test/release.unit.ts', line: 'cancelled while the wallet was asked: released' },
  'x.api.window': { what: '두 탭의 승인 창이 겹치지 않음', test: 'test/wallet-window.unit.ts', line: 'two tabs, two contracts, pressed together' },
  'x.api.scope': { what: '계정 표시(`scope`)가 없는 옛 항목', test: 'test/upgrade.unit.ts', line: 'ok(' },
  'x.api.resolve': { what: '오래된 확인창의 `resolve()`가 새 거래를 덮지 않음', test: 'test/settle.unit.ts', line: 'resolve' },
  'x.api.block1': { what: '블록 1을 모르는 인덱서', test: 'test/silent.unit.ts', line: 'no block 1 yet' },
  'x.api.open': { what: '`open()`: 같은 id의 다른 거래, 바탕 없는 항목', test: 'test/told.unit.ts', line: 'open({ id }) with the id of a call that landed' },
  'x.api.kdf': { what: '복구 때 키 유도 횟수(걸리는 시간)', test: 'test/backup-first.unit.ts', line: 'I160: one key derivation per account' },
};
/** Number of docs/LATE-DEFECTS.md -> the cells that would show it. */
export const LATE: Record<number, string[]> = {
  1: ['b.call.a-types', 'n.call.a-types'], 2: ['b.recover.p-account', 'n.recover.p-account'], 3: ['n.call.s-old', 'b.call.s-old'], 4: ['b.call.p-account', 'n.call.p-account'], 5: ['x.api.scope'], 6: ['x.harness.models'], 7: ['x.docs.brag'], 8: ['n.call.s-fail', 'b.call.s-fail'], 9: ['n.call.s-fail'], 10: ['x.api.resolve', 'n.recover.p-tab'],
  11: ['n.recover.s-fail'], 12: ['n.call.t-frozen', 'b.call.t-frozen'], 13: ['n.recover.p-tab', 'b.recover.p-tab'], 14: ['b.call.p-account'], 15: ['x.harness.models'], 16: ['x.api.open'], 17: ['n.recover.s-old', 'x.api.scope'], 18: ['b.recover.cut-after', 'n.recover.cut-after'], 19: ['b.recover.c-index', 'b.first.t-over'], 20: ['n.result.cut-landed', 'b.result.cut-landed'],
  21: ['n.call.v-dust', 'n.docs.v-dust'], 22: ['x.tool.flow', 'b.call.p-tab'], 23: ['x.tool.flow', 'b.call.p-tab'], 24: ['b.restore.p-device', 'n.restore.a-over'], 25: ['b.call.w-refuse', 'n.call.w-refuse'], 26: ['b.call.w-lied'], 27: ['n.cancel.s-wiped', 'b.cancel.s-wiped'], 28: ['b.call.c-other', 'n.call.c-other'], 29: ['n.first.p-tab', 'n.first.p-same'], 30: ['n.restore.power', 'b.restore.power'],
  31: ['x.api.block1', 'n.call.c-index'], 32: ['x.harness.models'], 33: ['x.docs.claims'], 34: ['x.tool.audit'], 35: ['b.first.s-wiped', 'n.first.s-wiped'], 36: ['n.restore.p-diff', 'b.restore.p-diff'], 37: ['x.docs.brag'], 38: ['b.first.p-device'], 39: ['b.call.cut-before'], 40: ['b.recover.w-lied', 'n.recover.w-lied'],
  41: ['b.call.w-lied', 'n.call.w-lied'], 42: ['n.call.w-lied'], 43: ['n.call.c-node'], 44: ['x.tool.lab'], 45: ['b.call.a-over', 'n.call.a-over'], 46: ['b.first.c-other', 'n.first.c-other'], 47: ['b.first.c-index'], 48: ['n.call.a-nfc', 'n.restore.a-nfc'], 49: ['b.call.w-silent', 'n.call.w-silent'], 50: ['x.tool.lab'],
  51: ['b.call.cut-landed'], 52: ['x.docs.brag'], 53: ['b.call.c-node'], 54: ['x.api.recipient'], 55: ['x.api.release'], 56: ['b.batch.cut-landed', 'b.batch.p-diff'], 57: ['b.pay.cut-landed'], 58: ['b.deploy.cut-landed', 'b.deploy.cut-after'], 59: ['b.plain.cut-landed'], 60: ['b.cancel.v-silent', 'b.cancel.w-silent'],
  61: ['b.result.cut-landed'], 62: ['b.key.cut-landed', 'b.key.cut-after'], 63: ['b.call.power', 'n.call.power'], 64: ['b.call.p-device', 'b.deploy.w-refuse'], 65: ['b.call.s-wiped'], 66: ['b.restore.power', 'n.restore.power'], 67: ['b.deploy.w-refuse'], 68: ['x.api.open', 'n.call.cut-after'], 69: ['b.call.c-node', 'n.call.c-node'], 70: ['x.harness.models'],
  71: ['n.adopt.s-wiped', 'n.adopt.t-both'], 72: ['n.docs.cut-after', 'n.docs.cut-landed'], 73: ['b.call.t-over'], 74: ['b.restore.cut-after'], 75: ['x.api.assert'], 76: ['b.deploy.cut-landed'], 77: ['b.first.p-device', 'n.first.p-device'], 78: ['b.call.t-over'], 79: ['n.first.t-late', 'n.first.s-wiped'], 80: ['b.call.c-part', 'n.call.c-part'],
  81: ['b.backup.w-refuse', 'n.backup.w-refuse'], 82: ['b.restore.w-silent'], 83: ['b.call.w-refuse'], 84: ['x.api.kdf', 'b.restore.t-both'], 85: ['x.api.window', 'b.call.p-tab'], 86: ['b.call.w-gone'], 87: ['b.call.v-silent', 'b.call.v-dust'], 88: ['b.restore.t-late', 'b.call.p-device'], 89: ['b.key.t-both'], 90: ['b.deploy.t-both'], 91: ['b.first.p-device', 'b.call.s-wiped'],
};
