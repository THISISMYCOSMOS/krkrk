// The part of the situation table (criterion 13 of docs/COMPLETION-CRITERIA-V7.md) that a person wrote: the rows and columns, what cannot happen and where the code says
// so, what a red cell means, and the cell of each late defect (docs/LATE-DEFECTS.md). Everything else comes from the runs: docs/status/make.ts.
export const PATHS: Record<string, string> = { b: '브라우저 시작 길', n: 'Node 길' };
export const ROWS: Record<string, string> = {
  call: '보통 호출', plain: '비공개 상태 없는 호출', batch: '묶음', deploy: '배포', key: '관리 키 교체', pay: '이체', steps: '여러 단계', backup: '백업', restore: '복구', first: '처음 참여', recover: '다시 맞추기', result: '반환값 받기', cancel: '그만두기', docs: '문서 예시 그대로 돌리기',
};
/** id: [group, name]. The columns of V7, and two more: "w-lied-late" and "w-lied-other" (LIMITS 24), because the answers differ there. */
export const COLS: Record<string, [string, string]> = {
  'cut-before': ['끊김', '넘기기 전에 끊김'], 'cut-after': ['끊김', '넘긴 직후에 끊김'], 'cut-landed': ['끊김', '들어간 뒤 저장 전에 끊김'], power: ['끊김', '전원 끊김(저장소가 뒤로 감)'],
  'w-refuse': ['지갑', '거절'], 'w-silent': ['지갑', '답 없음'], 'w-gone': ['지갑', '연결 끊김'], 'w-lied': ['지갑', '거절이라 했는데 들어감'], 'w-lied-late': ['지갑', '거절이라 했는데 30초가 지난 뒤에 들어감'], 'w-lied-other': ['지갑', '거절이라 했는데, 다른 요청을 하고 다시 누른 뒤에 들어감'],
  'c-node': ['체인', '노드 거절'], 'c-part': ['체인', '일부만 성공'], 'c-index': ['체인', '인덱서 멈춤이나 틀린 답'], 'c-other': ['체인', '다른 망, 새로 만든 망'], 'c-new': ['체인', 'SDK나 네트워크가 새 판'],
  'p-same': ['사람', '같은 요청 다시'], 'p-diff': ['사람', '다른 요청'], 'p-tab': ['사람', '두 번째 탭이나 프로세스'], 'p-device': ['사람', '다른 기기'], 'p-account': ['사람', '계정 바꿈'],
  'p-spell': ['사람', '계정 표기가 바뀜'], 'p-fresh': ['사람', '누를 때마다 새 인자'],
  's-fail': ['저장', '쓰기·읽기 실패'], 's-wiped': ['저장', '저장소 지워짐'], 's-old': ['저장', '옛 판의 데이터(앱이 시작 길 전에 쓰던 저장소와 일지)'], 'v-silent': ['증명', '증명 서버 답 없음'], 'v-dust': ['증명', 'DUST 부족'],
  't-late': ['때', '늦게 온 옛 답'], 't-both': ['때', '두 작업이 동시에'], 't-frozen': ['때', '멈췄다 깬 탭이나 프로세스'], 't-over': ['때', '약속한 기다림을 넘김'],
  'a-types': ['앱', 'Map·Set·Date 같은 값'], 'a-over': ['앱', '앱이 상태를 새 값으로 덮어씀'], 'a-nfc': ['앱', '비밀번호의 NFC·NFD'],
};
/** What can strike a hand-over. A joining makes one only for an open deployment of the contract: test/situations.old.unit.ts has the scenes. */
const HANDED = ['cut-after', 'cut-landed', 'w-lied', 'w-lied-late', 'w-lied-other', 'c-node', 'c-part'];
/** Which test prints the line of a cell. */
export const testOf = (id: string) => { const [p, row, col] = id.split('.'); return p !== 'x' && (col === 's-old' || (row === 'first' && HANDED.includes(col))) ? 'test/situations.old.unit.ts' : p === 'n' ? 'test/situations.node.unit.ts' : p === 'x' ? '' : ['backup', 'restore', 'first', 'recover', 'result', 'cancel'].includes(row) ? 'test/situations.more.unit.ts' : 'test/situations.unit.ts'; };
const REQUESTS = ['call', 'plain', 'batch', 'deploy', 'key', 'pay', 'steps', 'docs'];
export interface Never { path: string; rows: string[]; cols: string[]; why: string; at: string }
/** Cannot happen: why, and the code that says so (a file and a text in it; make.ts looks whether it is still there). */
export const NEVER: Never[] = [
  { path: 'b', rows: ['first'], cols: ['v-silent', 'v-dust'], why: '참여(`join`, `joinAsNew`)는 거래를 만들지 않아서 증명 서버(`proveTx`)도 DUST를 쓰는 잔액 맞추기(`balanceTx`)도 부르지 않아요. 이 계약의 배포가 아직 안 끝났으면 먼저 마무리하지만, 그때는 증명과 잔액이 이미 끝나 적혀 있던 거래를 그대로 다시 넘겨요(넘긴 뒤의 일은 "끊김", "지갑", "체인" 칸이 봐요)', at: 'start/index.ts :: await deploys.before(spec.contractAddress)' },
  { path: 'n', rows: ['first'], cols: ['v-silent', 'v-dust'], why: '참여(`join`, `joinAsNew`)는 거래를 만들지 않아서 증명 서버(`proveTx`)도 DUST를 쓰는 잔액 맞추기(`balanceTx`)도 부르지 않아요. 이 계약의 배포가 아직 안 끝났으면 먼저 마무리하지만, 그때는 증명과 잔액이 이미 끝나 적혀 있던 거래를 그대로 다시 넘겨요(넘긴 뒤의 일은 "끊김", "지갑", "체인" 칸이 봐요)', at: 'start/index.ts :: await deploys.before(spec.contractAddress)' },
  { path: 'b', rows: [...REQUESTS, 'backup', 'first', 'recover', 'result', 'cancel'], cols: ['a-nfc'], why: '브라우저 시작 길의 화면과 파일에는 앱의 비밀번호를 넣는 자리가 없어요. 저장소의 비밀은 기기가 만들어요. 앱이 `cg.providers.privateStateProvider`의 `exportPrivateStates({ password })`를 직접 부른 파일은 어느 형식으로 친 비밀번호로도 열려요(I562, I590). 문서의 예시가 받는 암호(`typed-account`, `passphrase`)는 한 꼴로 맞춰요. 사람이 치는 것은 백업 화면의 복구 코드 일부와 1·2 고르기, 그리고 복구할 때의 코드나 파일의 비밀번호예요. 앞의 것은 로마자와 숫자라 두 형식이 같고, 뒤의 것은 "복구" 줄에서 봐요', at: 'start/index.ts :: env.password ?? deviceSecret(base)' },
];
/** The same thing as another cell: what comes after is that cell. */
export const SAME: Record<string, [string, string]> = {
  'b.docs.p-fresh': ['b.call.p-fresh', 'START의 예시는 사람의 선택만 넘겨요. 누를 때마다 새 값을 넘기는 예시는 START-DETAILS에 있고, 보통 호출과 같은 길이에요'], 'n.docs.p-fresh': ['n.call.p-fresh', 'START의 예시는 사람의 선택만 넘겨요. 누를 때마다 새 값을 넘기는 예시는 START-DETAILS에 있고, 보통 호출과 같은 길이에요'],
  'b.cancel.w-lied-late': ['b.call.w-lied-late', '넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요'], 'b.cancel.w-lied-other': ['b.call.w-lied-other', '넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요'], 'n.cancel.w-lied-late': ['n.call.w-lied-late', '넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요'], 'n.cancel.w-lied-other': ['n.call.w-lied-other', '넘긴 뒤에는 그만둘 수 없어서(`cancel-too-late`) 보통 호출과 같아요'],
};
/** What the red cells come from. sev: 1 state or money can be lost or done twice, 2 a dead end or a false sentence. */
export const ROOTS: { id: string; sev: 1 | 2; what: string; cells: string[] }[] = [
];
/** Things late defects were found in that are no action of a person or an app: the claims, the measuring tools, the tools beside the library. `line`: a text of the check's own ok line. */
export const EXTRA: Record<string, { what: string; test: string; line: string } | { what: string; blank: string; by: string[] }> = {
  'x.docs.claims': { what: '문서의 숫자·링크·설치 줄이 코드와 기록에 맞음', test: 'test/docs.check.ts', line: 'console.log(' },
  'x.docs.run': { what: '문서의 START 예시가 그대로 돌아감', test: 'test/docs.run.unit.ts', line: 'console.log(' },
  'x.docs.node': { what: '문서의 Node 예시(START-NODE, REFERENCE의 조각)가 그대로 돌아감', test: 'test/docs.node.unit.ts', line: 'run as it stands: done, refused, not sent' },
  'x.node.procs': { what: 'Node: 프로세스를 요청의 쓰기마다 kill -9로 죽이고, 셋이 함께 쓰고, 멈췄다 깨움', test: 'test/node.procs.unit.ts', line: 'killed with SIGKILL before a write of a request' },
  'x.node.power': { what: 'Node: 요청 도중에 전원이 끊김(디스크 그림)', test: 'test/powercut.node.ts', line: 'power cuts (' },
  'x.docs.brag': { what: '문서가 잰 것보다 크게 말하지 않음', blank: '기준 9의 독자가 봐요. 그 기록이 차면 찬 칸으로 세요. 문장이 크게 말하는지 보는 기계 검사는 없어요', by: ['9:reader'] },
  'x.tool.audit': { what: 'audit: 놓침과 잘못 짚음', test: 'test/audit.unit.ts', line: 'C-call-no-journal' },
  'x.tool.flow': { what: 'flow: 들어간 호출을 다시 보내지 않음, 거짓 "완료"가 없음', test: 'test/flow.run.ts', line: 'console.log(' },
  'x.tool.lab': { what: 'lab: 끊은 칸이 정말 끊겼는지 스스로 봄', test: 'test/lab/injection.unit.ts', line: 'console.log(' },
  'x.harness.models': { what: '모델 시험 여섯이 저마다 심은 고장 하나를 알아봄', test: 'test/models.unit.ts', line: 'the model sees it' },
  'x.api.recipient': { what: '받는 사람의 암호 키를 넘기는 호출', test: 'test/start.unit.ts', line: 'callTxWith: the recipient key is passed on' },
  'x.api.assert': { what: '회로가 막은 요청(assert)', test: 'test/accept.unit.ts', line: 'I142: a failed assert is contract-refused' },
  'x.api.release': { what: '보내지 않은 거래가 지갑 코인을 묶어 두지 않음', test: 'test/release.unit.ts', line: 'cancelled while the wallet was asked: released' },
  'x.api.window': { what: '두 탭의 승인 창이 겹치지 않음', test: 'test/wallet-window.unit.ts', line: 'two tabs, two contracts, pressed together' },
  'x.api.scope': { what: '계정 표시(`scope`)가 없는 항목', test: 'test/settle.unit.ts', line: 'I29 upgrade: an unscoped entry is foreign' },
  'x.api.resolve': { what: '오래된 확인창의 `resolve()`가 새 거래를 덮지 않음', test: 'test/settle.unit.ts', line: 'resolve' },
  'x.api.block1': { what: '블록 1을 모르는 인덱서', test: 'test/silent.unit.ts', line: 'no block 1 yet' },
  'x.api.open': { what: '`open()`: 같은 id의 다른 거래, 바탕 없는 항목', test: 'test/told.unit.ts', line: 'open({ id }) with the id of a call that landed' },
  'x.start.old': { what: '앱이 전에 이 계약에 쓰던 데이터가 있으면 참여하지 않음(브라우저). 같은 주소의 다른 앱 것은 안 막음. 잠김, 빔, 못 읽음도 봄', test: 'test/before.unit.ts', line: 'I388 browser: the store of midnight-js under its own name' },
  'x.start.old-node': { what: '같은 것, Node', test: 'test/before.unit.ts', line: 'I388 Node: the folder midnight-js makes' },
  'x.api.joinkey': { what: '`join({ signingKey })`로 준 키', test: 'test/signingkey.unit.ts', line: 'I480: ' },
  'x.api.kdf': { what: '복구 때 키 유도 횟수(걸리는 시간)', test: 'test/backup-first.unit.ts', line: 'I160: one key derivation per account' },
};
/** Number of docs/LATE-DEFECTS.md -> the cells that would show it. */
export const LATE: Record<number, string[]> = {
  1: ['b.call.a-types', 'n.call.a-types'], 2: ['b.recover.p-account', 'n.recover.p-account'], 3: ['x.start.old', 'x.start.old-node', 'x.api.scope'], 4: ['b.call.p-account', 'n.call.p-account'], 5: ['x.api.scope'], 6: ['x.harness.models'], 7: ['x.docs.brag'], 8: ['n.call.s-fail', 'b.call.s-fail'], 9: ['n.call.s-fail'], 10: ['x.api.resolve', 'n.recover.p-tab'],
  11: ['n.recover.s-fail'], 12: ['n.call.t-frozen', 'b.call.t-frozen'], 13: ['n.recover.p-tab', 'b.recover.p-tab'], 14: ['b.call.p-account'], 15: ['x.harness.models'], 16: ['x.api.open'], 17: ['x.api.scope'], 18: ['b.recover.cut-after', 'n.recover.cut-after'], 19: ['b.recover.c-index', 'b.first.t-over'], 20: ['n.result.cut-landed', 'b.result.cut-landed'],
  21: ['n.call.v-dust', 'n.docs.v-dust'], 22: ['x.tool.flow', 'b.call.p-tab'], 23: ['x.tool.flow', 'b.call.p-tab'], 24: ['b.restore.p-device', 'n.restore.a-over'], 25: ['b.call.w-refuse', 'n.call.w-refuse'], 26: ['b.call.w-lied'], 27: ['n.cancel.s-wiped', 'b.cancel.s-wiped'], 28: ['b.call.c-other', 'n.call.c-other'], 29: ['n.first.p-tab', 'n.first.p-same'], 30: ['n.restore.power', 'b.restore.power'],
  31: ['x.api.block1', 'n.call.c-index'], 32: ['x.harness.models'], 33: ['x.docs.claims'], 34: ['x.tool.audit'], 35: ['b.first.s-wiped', 'n.first.s-wiped'], 36: ['n.restore.p-diff', 'b.restore.p-diff'], 37: ['x.docs.brag'], 38: ['b.first.p-device'], 39: ['b.call.cut-before'], 40: ['b.recover.w-lied', 'n.recover.w-lied'],
  41: ['b.call.w-lied', 'n.call.w-lied'], 42: ['n.call.w-lied'], 43: ['n.call.c-node'], 44: ['x.tool.lab'], 45: ['b.call.a-over', 'n.call.a-over'], 46: ['b.first.c-other', 'n.first.c-other'], 47: ['b.first.c-index'], 48: ['n.call.a-nfc', 'n.restore.a-nfc'], 49: ['b.call.w-silent', 'n.call.w-silent'], 50: ['x.tool.lab'],
  51: ['b.call.cut-landed'], 52: ['x.docs.brag'], 53: ['b.call.c-node'], 54: ['x.api.recipient'], 55: ['x.api.release'], 56: ['b.batch.cut-landed', 'b.batch.p-diff'], 57: ['b.pay.cut-landed'], 58: ['b.deploy.cut-landed', 'b.deploy.cut-after'], 59: ['b.plain.cut-landed'], 60: ['b.cancel.v-silent', 'b.cancel.w-silent'],
  61: ['b.result.cut-landed'], 62: ['b.key.cut-landed', 'b.key.cut-after'], 63: ['b.call.power', 'n.call.power'], 64: ['b.call.p-device', 'b.deploy.w-refuse'], 65: ['b.call.s-wiped'], 66: ['b.restore.power', 'n.restore.power'], 67: ['b.deploy.w-refuse'], 68: ['x.api.open', 'n.call.cut-after'], 69: ['b.call.c-node', 'n.call.c-node'], 70: ['x.harness.models'],
  71: ['n.first.s-wiped', 'n.first.t-both'], 72: ['n.docs.cut-after', 'n.docs.cut-landed'], 73: ['b.call.t-over'], 74: ['b.restore.cut-after'], 75: ['x.api.assert'], 76: ['b.deploy.cut-landed'], 77: ['b.first.p-device', 'n.first.p-device'], 78: ['b.call.t-over'], 79: ['n.first.t-late', 'n.first.s-wiped'], 80: ['b.call.c-part', 'n.call.c-part'],
  81: ['b.backup.w-refuse', 'n.backup.w-refuse'], 82: ['b.restore.w-silent'], 83: ['b.call.w-refuse'], 84: ['x.api.kdf', 'b.restore.t-both'], 85: ['x.api.window', 'b.call.p-tab'], 86: ['b.call.w-gone'], 87: ['b.call.v-silent', 'b.call.v-dust'], 88: ['b.restore.t-late', 'b.call.p-device'], 89: ['b.key.t-both'], 90: ['b.deploy.t-both'], 91: ['b.first.p-device', 'b.call.s-wiped'],
  // since 2026-12-26 (docs/fixes/*.md)
  92: ['n.call.p-tab', 'x.node.procs'], 93: ['n.call.p-tab', 'x.node.procs'], 94: ['n.first.p-tab'], 95: ['n.call.p-device'], 96: ['x.node.procs', 'n.restore.p-tab'],
  97: ['x.node.procs', 'n.restore.cut-before'], 98: ['n.call.t-frozen', 'x.node.procs'], 99: ['x.node.procs'], 100: ['n.call.p-tab'], 101: ['b.call.p-account', 'n.call.p-account'],
  102: ['b.plain.p-device', 'n.plain.p-device'], 103: ['b.key.s-fail', 'n.key.s-fail'], 104: ['b.key.v-silent', 'b.key.w-silent'], 105: ['b.key.a-over', 'n.key.a-over'], 106: ['b.first.t-over', 'b.first.c-index'],
  107: ['b.deploy.p-device', 'b.pay.p-device', 'b.steps.p-device'], 108: ['b.call.cut-landed', 'b.result.cut-landed'], 109: ['b.call.a-types', 'b.backup.a-types'], 110: ['b.call.power', 'b.recover.power'], 111: ['b.call.s-fail'],
  112: ['b.first.c-other', 'n.first.c-other'], 113: ['b.steps.w-lied-late', 'b.steps.w-lied'], 114: ['b.restore.p-device'], 115: ['x.api.open'], 116: ['b.call.a-types'],
  117: ['n.call.a-nfc'], 118: ['b.call.c-index'], 119: ['x.docs.claims'], 120: ['b.backup.p-device', 'b.backup.t-both'], 121: ['b.first.a-over', 'b.first.p-same'],
  122: ['b.call.p-fresh', 'n.call.p-fresh'], 123: ['b.call.a-over'], 124: ['b.first.p-spell', 'b.call.p-spell'], 125: ['b.call.p-diff', 'b.first.p-diff'], 126: ['b.first.c-new', 'b.call.t-frozen'],
  127: ['b.call.a-types', 'n.call.a-types'], 128: ['b.call.t-frozen', 'b.recover.s-fail', 'b.first.c-new'], 129: ['b.call.c-new', 'n.call.c-new'], 130: ['b.restore.s-fail', 'b.call.s-fail'], 131: ['b.call.c-part', 'b.recover.c-part'],
  132: ['b.first.c-other', 'b.recover.s-fail'], 133: ['b.call.c-node', 'b.call.c-new'], 134: ['b.backup.s-fail', 'b.backup.t-over'], 135: ['b.call.c-index', 'b.recover.c-index'], 136: ['b.call.w-gone'],
  137: ['b.call.v-dust'], 138: ['b.call.c-node'], 139: ['b.steps.t-both', 'b.steps.p-same'], 140: ['b.first.s-fail'], 141: ['b.backup.s-fail'],
  142: ['x.docs.claims'], 143: ['n.first.t-over', 'x.docs.node'], 144: ['b.call.p-device', 'b.backup.p-device'], 145: ['b.backup.p-device'], 146: ['b.backup.p-tab'],
  147: ['b.backup.c-index', 'b.backup.s-fail'], 148: ['b.backup.p-device'], 149: ['b.backup.s-fail'], 150: ['b.backup.t-both'], 151: ['b.backup.t-late'],
  152: ['b.backup.t-over'], 153: ['b.recover.w-lied', 'x.harness.models'], 154: ['x.start.old', 'x.start.old-node'], 155: ['x.start.old'], 156: ['n.call.t-frozen', 'n.call.p-account'],
  157: ['b.backup.p-device', 'n.backup.p-device'], 158: ['b.recover.s-fail'], 159: ['x.harness.models'], 160: ['b.restore.p-device', 'b.recover.p-device'], 161: ['b.backup.t-over'],
  162: ['b.restore.p-device'], 163: ['b.first.t-over', 'b.recover.t-over'], 164: ['b.first.t-both'], 165: ['b.steps.t-late', 'b.steps.p-tab'], 166: ['b.steps.p-diff'],
  167: ['b.steps.w-lied'], 168: ['b.cancel.t-late', 'x.api.release'], 169: ['b.call.t-over', 'x.api.window'], 170: ['x.api.window'], 171: ['b.call.v-dust'],
  172: ['b.deploy.w-lied', 'b.deploy.p-tab'], 173: ['b.steps.c-part', 'b.steps.c-index'], 174: ['x.start.old', 'x.api.scope'], 175: ['b.first.c-other', 'b.backup.c-other'], 176: ['n.call.t-frozen'],
  177: ['b.first.c-new'], 178: ['b.recover.c-index'], 179: ['b.call.p-account', 'b.call.w-gone'], 180: ['b.restore.s-fail', 'x.harness.models'], 181: ['x.harness.models'],
  182: ['b.backup.p-device', 'n.backup.p-device'], 183: ['b.restore.p-device', 'b.backup.p-device'], 184: ['b.restore.t-both'], 185: ['b.call.t-over', 'b.backup.t-over'], 186: ['b.backup.t-over'],
  187: ['b.backup.s-wiped', 'n.backup.s-wiped'], 188: ['b.backup.p-same'], 189: ['n.backup.s-fail'], 190: ['x.docs.node', 'x.docs.run'], 191: ['x.node.procs'],
  192: ['b.recover.cut-after', 'b.recover.t-over'], 193: ['b.first.t-over'], 194: ['b.recover.s-fail', 'n.recover.s-fail'], 195: ['b.recover.p-tab'], 196: ['n.recover.cut-landed', 'b.result.p-device'],
  197: ['b.pay.cut-after'], 198: ['b.call.w-refuse', 'b.call.p-tab'], 199: ['b.recover.c-part', 'b.recover.s-fail'], 200: ['n.call.t-frozen'], 201: ['x.api.open'],
  202: ['b.call.p-account', 'b.call.t-over'], 203: ['b.call.a-over'], 204: ['x.api.release'], 205: ['b.call.s-fail'], 206: ['b.backup.s-fail'],
  207: ['b.plain.t-late', 'b.result.t-late'], 208: ['b.restore.s-fail'], 209: ['b.recover.w-lied'], 210: ['n.call.s-fail'], 211: ['b.pay.cut-before'],
  212: ['b.backup.s-wiped', 'b.restore.p-device'], 213: ['b.backup.t-both'],
};
