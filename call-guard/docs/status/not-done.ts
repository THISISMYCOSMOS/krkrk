// Criterion 14 of docs/COMPLETION-CRITERIA-V7.md: everything the documents and the code say is not done, on one list. Written by hand; docs/NOT-DONE.md is made from it
// (node docs/status/make.ts). `cls` is only what the writer PROPOSES: who approves is not in this file (docs/status/records/14.json).
import { existsSync, readFileSync } from 'node:fs';
import { ROOTS } from './table.ts';

const ROOT = new URL('../../', import.meta.url), text = (f: string) => { const u = new URL(f, ROOT); return existsSync(u) ? readFileSync(u, 'utf8') : null; };
export type Cls = 'fix' | 'measure' | 'no' | 'later';
/** 'told': it can happen twice or be lost, and the person is told. The other three words mean that nobody would notice. */
export type Risk = 'loss' | 'double' | 'both' | 'told' | 'none';
export interface Item { id: string; cls: Cls; risk: Risk; what: string; who: string; sees: string; why: string; src: string[]; told?: string }
export const CLASS: Record<Cls, string> = { fix: '고칠 것', measure: '고칠 것(재기)', no: '원리로 안 됨', later: '이번 판에 안 넣음' };
export const RISK: Record<Risk, string> = { loss: '잃을 수 있음', double: '모르게 두 번', both: '잃거나 모르게 두 번', told: '될 수 있지만 말해 줌', none: '없음' };

const list: Item[] = [], put = (cls: Cls) => (id: string, risk: Risk, what: string, who: string, sees: string, why: string, src: string[], told?: string) => { list.push({ id, cls, risk, what, who, sees, why, src, ...(told ? { told } : {}) }); };
const fix = put('fix'), measure = put('measure'), no = put('no'), later = put('later');
// Sources: `L5` docs/LIMITS.md number 5, `I92` docs/INVARIANTS.md, `V12` the numbered limits of vault/README.md, `R1` a red cell's cause in docs/status/table.ts, `file :: text` a place that has that text.

// ---- to fix -------------------------------------------------------------------------------------------------------------------------------------------------
fix('F1', 'both', 'Node 길에 배포, 관리 키 교체, 이체, 여러 단계가 없어요', '이 넷을 Node에서 하는 앱', '아무 말 없음. 끊기면 새 계약의 주소와 키를 잃거나, 다시 눌러 돈이 두 번 나가요', '브라우저에서는 되는 일이라 원리로 안 되는 것이 아니에요. Node 시작 길을 만들거나 네 기능을 Node에서도 부르게 해야 해요. 목록에서 가장 큰 일이에요', ['docs/LIMITS.md :: 본체가 안 하는 일', 'docs/START-DETAILS.md :: 를 거치지 않은 배포는 지키지 않아요']);
fix('F2', 'both', '페이지가 열린 채 지갑의 계정을 바꾸면 요청이 바꾼 계정으로 나가요', '계정이 둘 이상인 사람', '성공했다고 나와요', '지금 계정을 지갑에 다시 물으면 돼요', ['R1']);
fix('F3', 'double', '비공개 상태 없는 요청은 백업에 기록이 없고 백업을 기다리지도 않아요', '기기를 바꾸거나 저장소를 지운 사람', '성공했다고 나와요. 같은 요청이 두 번 들어가요', '요청의 지문만 봉투에 실으면 새 기기가 한 번 멈출 수 있어요', ['R2', 'L34', 'I56', 'docs/LIMITS.md :: 백업 파일에는 이 요청들의 기록이 없어요']);
fix('F4', 'double', 'Node 예시로 복구한 기기는 "들어갔는데 결과를 못 들은 요청"을 멈춰 세우지 않아요', '기기를 바꾼 Node 앱 사용자', '아무 말 없음', '파일에는 이미 적혀 있어요(`untold`). 가져올 때 표시로 남기면 돼요', ['R3', 'I51']);
fix('F5', 'loss', '앱이 `setSigningKey`로 계약의 관리 키를 덮어도 막지 않아요', '키를 직접 다루는 앱의 계약 주인', '아무 말 없음', '상태에는 있는 거부(I83)를 키에도 하면 돼요', ['R4']);
fix('F6', 'both', '관리 키를 바꾼 뒤 일지 지우기가 실패하면 바뀐 줄 몰라요', '저장 공간이 찬 사람', '`storage-full`. 새로 고치면 아무 말 없음', '바뀐 것을 먼저 적고 말해야 해요', ['R5']);
fix('F7', 'loss', '파일을 손으로 받는 자리에서는 배포, 결제, 단계가 그것을 담은 파일보다 먼저 가요', 'Firefox·Safari 사용자, 저장소가 없는 앱', '보낸 뒤에 `backup-stale`. 새 파일을 받기 전에 기기를 잃으면 새 계약의 키가 없어요', 'LIMITS는 "원리로 못 막음"이라고 적었지만, 거래를 만든 뒤 파일을 먼저 주고 그다음에 넘기면 돼요', ['L34', 'docs/INVARIANTS.md :: 파일을 손으로 받는 자리에서는 코드만 보고 보내요']);
fix('F8', 'loss', '`version`이 없는 백업 저장소에 두 기기가 같은 순간에 쓰면 하나를 잃어요', '저장소를 직접 만든 앱의 사용자', '아무 말 없음', '`version` 없는 저장소를 받지 않거나, 시작할 때 개발자에게 말하면 돼요', ['L34']);
fix('F9', 'loss', 'Node 예시의 앱 코드가 읽지 않은 상태를 `set()`으로 덮을 수 있어요', '예시를 따라 만든 Node 앱의 사용자', '아무 말 없음', '예시가 `vault.forApp()`과 `initialPrivateState` 없는 연결을 쓰게 하면 돼요. 브라우저 시작 길은 이미 막아요(I83)', ['L27', 'V10', 'V15']);
fix('F10', 'loss', '`createVault()`에 `copies`를 안 주면 전원이 끊길 때 마지막 쓰기를 잃어요', 'Node 앱 사용자, vault만 쓰는 앱', '예전 상태가 말없이 돌아와요', 'Node에도 둘째 자리(파일)를 기본으로 주면 돼요. 브라우저 시작 길은 고쳤어요(I80)', ['L21', 'V2', 'vault/README.md :: 전원 차단 뒤의 마지막 쓰기(한계 2)']);
fix('F11', 'loss', 'Node 프로세스 둘이 같은 저장소에 처음 참여하면 하나의 상태가 덮여요', '프로세스를 여럿 띄우는 Node 앱', '둘 다 참여했다고 나와요', '`memoryLocks()`가 프로세스 안에서만 서로를 봐요. 파일 잠금이 있어요(일지가 써요)', ['V12']);
fix('F12', 'both', '한 프로세스의 워커 둘(`worker_threads`)이 서로의 잠금을 죽은 것으로 봐요', '워커에서 guard를 쓰는 Node 앱', '아무 말 없음', '잠금에 스레드 번호를 적으면 돼요', ['L19', 'docs/INVARIANTS.md :: Node `worker_threads`(G 권장 10)']);
fix('F13', 'both', '주인이 죽은 잠금을 셋 이상이 같은 순간 깨면 둘이 함께 쥘 수 있어요', '프로세스를 셋 이상 띄우는 Node 앱', '아무 말 없음', '깨는 순서를 한 번의 원자적 이름 바꾸기로 정하면 돼요. 셋 이상은 시험한 적도 없어요', ['I9', 'docs/LIMITS.md :: **셋 이상**이 같은 순간 깨려 하면', 'docs/LIMITS.md :: **세 개 이상 프로세스**는 시험하지 않았어요']);
fix('F14', 'both', '`hold`가 없는 직접 만든 `JournalStore`를 말없이 받아요. 일지 폴더가 다른 두 프로세스도 몰라요', '일지 저장소를 직접 만든 앱', '아무 말 없음', '시작할 때 말하거나 거부하면 돼요. 폴더가 다른 것은 상태 저장소 옆에 잠금을 두면 알아봐요', ['I2', 'I18', 'docs/LIMITS.md :: 다른 일지 폴더']);
fix('F15', 'loss', '앱이 `get`과 `set`을 따로 부르는 사이에 다른 쓰기가 끼면 그것을 덮어요', '상태를 직접 고치는 앱', '아무 말 없음', '앱 보기(`forApp`)가 읽은 세대를 기억하고 있어요. 그 세대가 아니면 거부하면 돼요', ['L20', 'V1', 'docs/LIMITS.md :: 읽고 쓰는 사이의 짧은 창은 남아요']);
fix('F16', 'loss', '형식 번호 없이 앱을 올리면 옛 단위의 값이 저장될 수 있어요', '상태의 모양을 바꾼 앱의 사용자', '`saved`', '시작 길의 `join`이 형식 번호와 바꾸는 함수를 받게 하면 돼요. 지금은 문서의 규칙뿐이에요', ['L18', 'I36']);
fix('F17', 'loss', '`Map`처럼 백업·사본에 못 담는 값을 저장할 때는 받고, 요청과 백업에서야 거절해요', '그런 값을 상태에 넣은 앱', '참여는 됐는데 백업이 실패했다고 해요. 전원이 끊기면 그 값의 사본이 없어요', '저장하는 자리에서 거절하면 돼요. `adopt`는 이미 그래요', ['I80', 'V7', 'test/situations.more.unit.ts :: a-types']);
fix('F18', 'loss', '둘째 자리에 사본을 못 쓰면 쓰기는 그대로 가고, 경고는 vault 사건으로만 나와요', '저장 공간이 거의 찬 사람', '시작 길에서는 아무 말 없음', '시작 길이 `copy-failed`를 사람에게 보여 주면 돼요', ['I80', 'vault/types.ts :: copy-failed']);
fix('F19', 'loss', '옮겨 온 뒤 예전 저장소에 쓴 것은 다시 보지 않아요', '앱을 예전 판으로 되돌려 쓴 사람', '아무 말 없음. 그동안의 상태가 예전 저장소에만 있어요', '열 때 예전 저장소가 바뀌었는지 보고 말해야 해요', ['L35', 'docs/INVARIANTS.md :: 앱을 예전 판으로 되돌려 쓴 동안의 요청은']);
fix('F20', 'loss', '프로필을 통째로 복사한 두 기기는 이름표(`vaultId`)가 같아요. 요청으로 바뀐 값은 갈라진 것을 알아보지만(I167), 앱이 `set()`으로 바꾼 값은 어느 백업이 새것인지 틀릴 수 있어요', '브라우저 프로필을 복사하거나 동기화한 사람', '`backup-older`나 복구 성공', '앱의 쓰기에도 임의 값을 남기면 알아봐요', ['V8', 'I167', 'docs/INVARIANTS.md :: 시작 길 밖에서 `createVault`를 쓰면 `because`를 줘야 적혀요']);
fix('F21', 'double', '결과를 돌려주는 몇 ms 사이에 페이지가 죽으면 그 요청의 표시가 이미 지워져 있어요', '그 순간 탭을 닫은 사람', '아무 말 없음. 같은 요청이 또 나가요', '표시를 결과를 돌려준 뒤에 지우면 돼요. 대신 드물게 한 번 더 멈춰요(안전한 쪽)', ['I50', 'I55', 'docs/START-DETAILS.md :: 결과를 돌려주는 바로 그 순간']);
fix('F22', 'double', '옮겨 온 호출을 `open()`으로 열면 옆의 거절된 호출을 적지 않아서, 둘 다 들어가도 두 번이라고 말하지 않아요', '`open()`을 직접 부르는 앱', '한쪽은 저장됨, 한쪽은 까닭이 다른 `conflict`', '`open()`도 `passedRefused`를 적으면 돼요', ['L25', 'I35']);
fix('F23', 'loss', '범위 밖 값을 다른 코드가 vault 밖에서 바꾸면 알아채지 못해요', '맨 Level을 함께 쓰는 앱', '아무 말 없음', '저장된 바이트의 해시를 견주면 돼요', ['L22', 'V3']);
fix('F24', 'none', '전원이 끊긴 뒤 첫 요청이 다른 기기가 이어 쓰고 있다며 멈춰요', '전원이 끊긴 사람', '`changed-elsewhere`. 다른 기기는 없으니 틀린 말이에요. `takeOver()` 버튼으로 풀려요', '백업 기록도 둘째 자리에 두면 돼요', ['R6']);
fix('F25', 'none', '관리 키 교체에서 지갑이나 증명 서버가 답하지 않으면 끝나지 않아요', '계약 주인', '아무 줄도 그만두기도 없고, 다시 누르면 보낸 적이 없는데 `authority-checking`', '다른 요청처럼 1분 뒤 말하고 그만두게 해야 해요', ['R7']);
fix('F26', 'none', '다른 망에서 한 번 열기만 해도 빈 저장소가 그 망의 것이 돼요', '새 기기에서 망을 잘못 고른 사람', '`store-other-network`. 그 네트워크로 바꾸라는데 바꿔도 안 풀려요', '첫 쓰기 전에는 망을 적지 않으면 돼요', ['R8', 'V13']);
fix('F27', 'none', '인덱서가 연결만 받고 답하지 않으면 참여가 끝나지 않아요', '참여하는 사람', '아무 말 없음', '기다리는 시간의 끝을 두면 돼요', ['R9']);
fix('F28', 'told', '거절된 단계가 늦게 들어가 두 번이 되면 까닭을 틀리게 말해요', '여러 단계를 쓰는 앱의 사용자', '`landed-but-changed`. 두 번 됐다는 말이 없어요', '보통 요청처럼 두 번 됐다고 말해야 해요', ['R10']);
fix('F29', 'none', 'vault의 비밀번호는 한글을 치는 꼴(NFC·NFD)이 다르면 다른 비밀번호예요', 'Node 앱에서 비밀번호를 치는 사람', '저장소가 열리지 않는 오류. 지워지는 것은 없어요', '일지와 백업처럼 두 꼴을 다 해 보면 돼요', ['L28', 'V14']);
fix('F30', 'none', '인덱서가 준 긴 글자를 자르지 않아요', '`ChainReader`를 직접 만든 앱', '아주 긴 오류 글자', '자르는 줄 하나예요', ['L15']);
fix('F31', 'none', '문서에 사실과 다른 줄이 있어요: 멈췄다 깬 두 프로세스 시험은 이미 돌렸는데(`test/logs/twoproc-A15-file.txt`) 두 문서가 아직 안 했다고 적어요', '문서를 읽는 개발자', '틀린 말', '두 줄을 고치면 돼요', ['docs/LIMITS.md :: 판정 뒤 저장 전에 멈추는 실제 두 프로세스 시험은 아직 안 했어요', 'docs/INVARIANTS.md :: MASTER-PLAN A15예요(아직 안 돌림)', 'docs/MASTER-PLAN.md :: 멈춘 프로세스 실제 시험(I34']);
fix('F32', 'none', 'Node 예시에서 복구를 잇달아 두 번 누르면 하나가 파일 시스템 오류를 던져요', '복구 버튼을 두 번 누른 Node 앱 사용자', '앱이 잡지 않으면 영어 오류. 다른 하나가 복구를 끝내요', '임시 파일 이름을 누름마다 다르게 하면 돼요', ['R11']);

// ---- to measure ----------------------------------------------------------------------------------------------------------------------------------------------
measure('M1', 'both', '높이가 다른 인덱서 여럿이 한 주소 뒤에 있을 때', '공개 인덱서를 쓰는 사람', '들어간 거래를 `did-not-land`라고 할 수 있어요', '가짜 인덱서 둘로 만들 수 있어요. 틀린 답이 나오면 고칠 것이에요', ['L6', 'I1', 'docs/INVARIANTS.md :: 부하 분산기 뒤에서 높이가 다른 복제본']);
measure('M2', 'loss', 'Node 파일 일지에서 전원이 끊긴 때', 'Node 앱 사용자', '모름', '브라우저처럼 디스크 그림을 끊는 순간에 떠서 볼 수 있어요', ['L7', 'I3', 'docs/INVARIANTS.md :: 실제 전원 차단은 시험하지 않았어요']);
measure('M3', 'none', '0.1.1-rc2 이후의 판과 새 기능(백업 먼저, 결제, 단계, 옮겨 오기, 지갑 점검)을 실제 Lace와 실제 체인에서', '모두', '모름', '로컬 devnet의 Lace로 재요(6판 기준 5와 6). Preview는 S3', ['L2', 'L3', 'L34', 'L35', 'vault/README.md :: 실제 Lace에서의 동작', 'docs/TOOLS.md :: 가짜 체인 + 실제 Chromium이에요']);
measure('M4', 'told', '실제 Lace가 하는 일: 넘긴 뒤 거절, 거절의 오류 모양, 노드 거절 번호를 넘기는지, 겹친 요청, 승인 창의 계정, 잠겼을 때의 답', 'Lace 사용자', '모르면 최대 12분을 기다려요', '장면마다 devnet의 Lace로 재요', ['L17', 'L24', 'L35', 'I110', 'I27', 'I28', 'docs/LIMITS.md :: 지갑이 그것을 숨기면', 'docs/INVARIANTS.md :: 실제 지갑은 확인하지 않았어요', 'docs/product/NEXT-FEATURES.md :: 1·2·4번의 Lace 동작은 모두']);
measure('M5', 'none', '자동 백업의 실제 파일 창과 허락 창, 동기화 폴더', 'Chrome·Edge 사용자', '모름', '화면이 있는 Chrome으로 돌려 볼 수 있어요', ['L32', 'I93', 'docs/START-DETAILS.md :: 실제 파일 창과 허락 창은 아직 시험하지 않았']);
measure('M6', 'none', '일지에 평문이 없는 것을 Chromium 한 판에서만 봤어요', '다른 브라우저 사용자', '없음', 'Firefox와 지금 Chrome의 프로필에서 같은 검사를 돌려요', ['docs/LIMITS.md :: Chromium 한 판(1243)에서만 봤어요']);
measure('M7', 'told', '일부만 성공한 거래와 `FailEntirely` 뒤 같은 바이트가 또 들어갈 수 있는지를 실제 체인에서 못 봤어요', '일부만 성공한 사람', '`partly-landed`', 'devnet에 그런 회로를 올려 재요. 원장 명세에서 같은 바이트 규칙도 찾아야 해요', ['I11', 'I47', 'docs/INVARIANTS.md :: 노드의 거부(1010)를 이 갈래에서']);
measure('M8', 'none', '다시 만든 devnet에서 블록 1이 바뀌는 것, 증명하는 동안 망이 바뀌는 것', '개발 중인 사람', '모름', 'devnet을 내렸다 올리면 봐요', ['I14', 'I48', 'docs/INVARIANTS.md :: S7 I14: 실제 devnet']);
measure('M9', 'none', '탭을 정말 죽이는 시험과 lab 격자를 실제 devnet에서', '모두', '모름', '6판 기준 6, 7에서 돌려요', ['docs/TOOLS.md :: devnet·testkit 실행기는 아직', 'docs/COMPLETION-CRITERIA-V6.md :: 우리 장면이 아닌 곳에서도']);
measure('M10', 'none', 'T3를 백업 먼저가 들어간 뒤 다시 재지 않았어요. 거절 뒤 30초를 기다리는 칸과 복구가 느린 칸도 그대로예요', '비교 결과를 읽는 사람', 'T3 미통과 기록', '6판 측정 한 번으로 재요. 30초는 일부러 정한 시간이라 줄이려면 근거가 있어야 해요', ['docs/COMPLETION-CRITERIA-V6.md :: T3 6판 측정', 'docs/COMPLETION-CRITERIA-V6.md :: S3.wallet-reject.reopen', 'I35']);
measure('M11', 'none', '시간 숫자가 한 조건에서만 나왔어요: 제출 뒤 저장까지 21.5초(시험 지갑 5회), 느린 기기의 키 유도와 봉인, 지갑을 처음 맞추는 동안의 점검', '문서를 읽는 개발자, 느린 기기 사용자', '실제와 다를 수 있는 숫자', '조건마다 재고 조건을 숫자 옆에 적어요', ['L4', 'L32', 'docs/INVARIANTS.md :: 지갑을 처음 만들어 처음 맞추는 동안은 재지 않았어요']);
measure('M12', 'loss', '판을 올릴 때의 시험이 고정된 장면 몇 개뿐이에요', '판을 올리는 앱의 사용자', '모름', '모델 시험의 생성기에 옛 판의 데이터를 넣어요. rc5에서 올리는 것은 상황표에 있어요', ['docs/LIMITS.md :: 올림은 여전히 고정 시나리오 3개로만 봐요', 'docs/COMPLETION-CRITERIA-V6.md :: 0.1.1-rc5에서 올린 사용자 데이터']);
measure('M13', 'none', '확정된 블록만 준다는 인덱서의 전제를 코드 읽기로만 봤고, 읽은 판과 돌린 판이 같은지 몰라요', '모두', '모름', '돌린 이미지의 소스를 확인해요', ['L11']);
measure('M14', 'none', '문서가 잰 것보다 크게 말하지 않는지, 시험이 틀린 값을 기대값으로 굳히지 않았는지 보는 검사가 없어요', '문서를 읽는 사람', '없음', '상황표의 빈칸 둘이에요. 기준 9의 독자와 고장 시험이 이 일을 해요', ['docs/status/table.ts :: x.docs.brag', 'docs/status/table.ts :: x.harness.models']);
measure('M15', 'none', 'midnight-js 6.1 이상이 깔릴 수 있는데 6.0.x만 돌렸어요', '새로 설치하는 개발자', '모름', '나온 판이 있으면 돌리고, 없으면 범위를 6.0.x로 좁혀요', ['L3', 'docs/REFERENCE.md :: 범위로 6.1 이상이 깔릴 수 있지만']);

// ---- impossible in principle ---------------------------------------------------------------------------------------------------------------------------------
no('P1', 'both', '백업이 한 번도 없던 기기를 잃음. 일지 없이 이미 잃은 상태 되살리기', '`remind`를 고른 앱이나 백업을 안 붙인 Node 앱의 사용자', '새 기기에서 `state-missing`', '비밀이 그 기기에만 있었어요. 기본 길에서는 첫 요청 전에 백업을 하니 생기지 않아요', ['L33', 'docs/LIMITS.md :: 일지 없이 이미 잃은 상태 되살리기'], 'START, 백업 화면');
no('P2', 'double', '`once()` 없는 계약에 다른 기기나 지운 저장소에서 같은 일을 또 함. 마지막 백업 뒤의 일도 같아요', '기기를 바꾼 사람', '두 번 들어가고 말이 없어요', '두 기기가 함께 보는 곳이 계약과 백업뿐이에요. 저장소를 쓰면 알아채요(I163)', ['L5', 'L24', 'L30', 'L33', 'L35', 'I51', 'I70', 'docs/START-DETAILS.md :: 다른 기기나 다른 브라우저에서 누른 것'], 'START-DETAILS "지키지 않는 것" 8, 복구할 때의 문장');
no('P3', 'double', '다른 기기에서 다시 누른 배포는 새 계약이에요', '배포를 두 번 하는 사람', '계약 둘', '주소가 임의 값이라 앞 배포와 이을 것이 없어요', ['L31', 'L33', 'I65'], 'START-DETAILS "지키지 않는 것" 1');
no('P4', 'double', '누를 때마다 새로 만드는 인자(난수, 지금 시각)가 든 같은 뜻의 요청', '그런 인자를 쓰는 앱의 사용자', '두 번 들어가고 말이 없어요', '뜻이 같은지는 앱만 알아요. `paymentId`나 `once()`로 앱이 말해 줄 수 있어요', ['L30', 'I50', 'docs/START-DETAILS.md :: 앱이 누를 때마다 새로 만드는 인자'], 'START-DETAILS "지키지 않는 것" 8');
no('P5', 'told', '지갑이 거절이라고 한 거래가 30초보다 늦게 들어가면 둘 다 들어가요. 거절된 뒤 바꿔서 한 배포도 같아요', '거절하고 다른 요청을 누른 사람', '`double-landing`', '거절된 거래도 유효 시간까지는 들어갈 수 있어요. 막으려면 거절마다 12분을 기다려야 해요', ['L24', 'L30', 'L31', 'I35', 'I73']);
no('P6', 'told', '갈라진 두 기기의 데이터 합치기. 백업 하나를 두 기기에 복구해 둘 다 쓴 때도 같아요', '두 기기를 함께 쓰는 사람', '`backup-parted`. 앱 운영자와 한 쪽을 골라야 해요', '어느 쪽이 맞는지는 앱의 뜻이에요. 알아채고 멈추는 데까지 해요', ['L33', 'L35', 'docs/product/NEXT-FEATURES.md :: 여러 기기의 데이터 합치기']);
no('P7', 'loss', '백업 저장소에 닿지 못하는 옛 기기는 새 기기가 이어 쓰는 것을 모르고 보내요', '두 기기를 쓰는 사람', '나중에 `backup-parted`', '닿지 못하면 알 길이 없어요. `strict: true`면 보내지 않아요', ['L34', 'I163'], 'BACKUP-STORE');
no('P8', 'loss', '저장소나 사람이 옛 백업을 주면 새 기기는 옛것인지 몰라요', '옛 파일로 복구한 사람', '복구한 파일을 만든 시각', '비교할 새것이 그 기기에 없어요', ['L34', 'I166', 'docs/START-DETAILS.md :: 새 기기는 받은 파일이 가장 새것인지 늘 알지 못해요'], '복구 결과의 시각');
no('P9', 'loss', '백업 자리가 3초 안에 답하지 않으면 요청이 백업보다 먼저 가요', '저장소가 느린 사람', '`backup-behind`', '멈추거나 보내거나 둘 중 하나예요. 앱이 `strict: true`로 고를 수 있고, 배포와 결제는 늘 기다려요', ['L34', 'L32', 'I161'], '화면의 알림');
no('P10', 'loss', '사람이 복구 코드를 적지 않았거나 잃음', '복구 코드가 없는 사람', '`backup-code-typo`나 `backup-code-other`', '한 부분을 물어보는 데까지가 끝이에요', ['L34', 'I52'], '백업 화면의 코드 확인');
no('P11', 'none', '답하지 않는 지갑과 증명 서버를 깨우기. 승인을 기다리는 창은 나중에 승인하면 나가요', '지갑 창을 둔 채 떠난 사람', '1분 뒤 `not-sent-yet`과 그만두기', '남의 프로그램이에요. 사람이 그만둘 수는 있어요', ['L12', 'L33', 'I49', 'I54']);
no('P12', 'none', '그만둔 뒤 지갑 창을 닫거나 Lace가 묶은 코인을 풀기', 'Lace 사용자', '다음 요청에서 `not-enough-funds`', 'connector에 그런 요청이 없어요(midnight-wallet#705)', ['I54', 'I120', 'docs/START-DETAILS.md :: 그만둔 요청의 뒷정리는 지갑 몫이에요', 'docs/product/NEXT-FEATURES.md :: 묶인 코인 풀기(Lace)']);
no('P13', 'none', '다른 사이트나 앱이 직접 부른 지갑 창과 겹침', '여러 사이트를 함께 쓰는 사람', '지갑 창이 겹쳐요', '다른 사이트를 볼 수 없어요', ['L35', 'I171']);
no('P14', 'told', '마지막 계정 확인과 지갑이 서명하는 사이에 계정을 바꿈', '그 순간 계정을 바꾼 사람', '바꾼 계정이 수수료를 내요', '그 사이는 지갑 안이에요. F2가 이 앞까지 좁혀요', ['L17', 'I28', 'docs/INVARIANTS.md :: I28-1b 남은 창']);
no('P15', 'none', 'Node에서 앱이 계정을 바꿨는데 guard에 말하지 않음', '계정을 바꿔 쓰는 Node 앱', '앞 계정의 상태로 만든 요청이 나가요', 'Node에는 물어볼 지갑이 없어요. 앱이 `scopeNow`를 주면 멈춰요', ['docs/REFERENCE.md :: scopeNow', 'I28'], 'REFERENCE');
no('P16', 'both', '30분 넘게 멈췄다가, 잠금을 확인하고 쓰는 몇 ms 사이에 깨어난 프로세스. 다른 컴퓨터와 함께 쓰는 폴더(NFS)도 같아요', '일지를 여러 컴퓨터가 함께 쓰는 Node 앱', '아무 말 없음', '파일 시스템에 "잠금이 내 것일 때만 쓰기"가 없어요', ['L16', 'I34', 'I9', 'docs/LIMITS.md :: 다른 호스트(NFS 같은 네트워크 파일 시스템)'], 'LIMITS 16');
no('P17', 'loss', '앱이 읽고도 틀린 값을 쓰거나, 있던 사람에게 `create()`·`joinAsNew()`를 부름', '앱의 버그를 만난 사람', '`undoChange()`로 바로 앞 값까지 돌아가요', '값의 뜻은 앱만 알아요', ['L27', 'V11', 'I84', 'docs/START-DETAILS.md :: `joinAsNew()`를 사람의 "처음 참여" 없이 부르면'], 'START-DETAILS "지키지 않는 것" 5');
no('P18', 'both', 'SDK 함수를 앱이 직접 부름(`deployContract`, `makeTransfer`, `withContractScopedTransaction`), 맨 Level에 직접 씀', '우리 함수를 거치지 않는 앱의 사용자', '일반 SDK와 같아요', '거치지 않는 코드는 볼 수 없어요. vault 밖의 쓰기는 다음에 알아채요', ['L22', 'L31', 'V4', 'I130', 'docs/LIMITS.md :: 배포(deploy) 감싸기'], 'START-DETAILS "지키지 않는 것" 1');
no('P19', 'loss', '사람이 까닭을 적고 `discard({ force })`로 지움', '손상된 기록을 지운 사람', '지우기 전의 경고', '무엇이 들었는지 읽을 수 없는 기록이에요', ['I21', 'I14', 'docs/LIMITS.md :: 사람이 고르는 손실로 둬요'], '`discard`가 요구하는 `reason`');
no('P20', 'loss', '디스크가 "썼다"고 거짓으로 답함', '그런 기기의 사용자', '예전 상태가 돌아와요', '앱이 알 길이 없어요. 두 자리에 써서 줄여요', ['L21', 'I80'], 'LIMITS 21');
no('P21', 'loss', '자동 백업 파일을 확인하고 쓰는 사이에 동기화 프로그램이 끼어듦', '한 파일을 두 기기가 쓰는 사람', '나중에 `auto-backup-other`', '브라우저의 파일 쓰기에는 "그대로일 때만 쓰기"가 없어요. 저장소에는 있어요(`version`)', ['I92'], 'START-DETAILS의 자동 백업');
no('P22', 'none', 'Firefox와 Safari에서 파일로 자동 백업', '그 브라우저 사용자', '손으로 받는 버튼', '페이지가 파일을 다시 쓰는 길이 없어요', ['L32', 'I90']);
no('P23', 'none', '이 기기에서 코드를 돌리거나 프로필을 읽을 수 있는 사람에게서 비밀을 숨기기', '기기를 함께 쓰는 사람', '없음', '페이지가 읽는 것은 같은 사이트의 코드도 읽어요', ['L23', 'V5', 'docs/START-DETAILS.md :: 기기 비밀은 이 기기의 코드·사람에게 보호가 없어요']);
no('P24', 'none', '`type` 없는 거절을 거절로 보기', '오류 모양이 다른 지갑의 사용자', '최대 12분 동안 `checking`', '거절로 보면 보낸 거래를 두고 새로 보내게 돼요. 모르는 쪽으로 두는 것이 안전해요', ['L26']);
no('P25', 'none', '저절로 다시 보내기', '모두', '사람이 다시 눌러요', '들어갔는지 모르고 다시 보내는 것이 두 번 보냄의 원인이에요', ['docs/product/NEXT-FEATURES.md :: 저절로 다시 보내기, 백오프 재시도 도우미']);
no('P26', 'told', '일부만 성공한 거래의 비공개 상태를 저절로 맞추기', '일부만 성공한 사람', '`partly-landed`', 'Compact 런타임이 중간 상태를 주지 않아요(compact#717)', ['I11', 'I150', 'docs/product/NEXT-FEATURES.md :: 일부만 성공한 거래의 비공개 상태를 저절로 맞추기']);
no('P27', 'both', '직접 만든 `ChainReader`나 앱이 준 TTL이 틀린 답을 함', '그런 앱의 사용자', '안 들어간 것을 `saved`라고 할 수 있어요', '체인에 대해 아는 것이 그 답뿐이에요. 형식과 순서까지는 검사해요', ['L11', 'I1', 'I45', 'docs/LIMITS.md :: 직접 만든 `ChainReader`가 16진수가 아닌'], 'REFERENCE');
no('P28', 'double', '이미 돌고 있는 옛 판(0.1.1-rc3 이하)의 탭이 정리한 요청', '판을 올린 직후의 사람', '아무 말 없음', '이미 열린 옛 코드는 바꿀 수 없어요. 탭을 닫으면 없어져요', ['I19', 'docs/START-DETAILS.md :: 옛 판(0.1.1-rc3 이하)의 탭이 정리한 요청'], 'REFERENCE "앱을 올릴 때"');
no('P29', 'none', '유효 시간이 끝날 때까지 기다리게 하는 자리들: 지갑이 받아 간 배포를 거절한 뒤, 아무도 못 들은 거절, 다 실패한 거래, 얼어 있는 다른 탭', '그런 사람', '최대 유효 시간 + 2분 동안 `checking`이나 `previous-call-open`', '그 전에는 아직 들어갈 수 있어서, 보내면 두 번이 될 수 있어요', ['L30', 'L31', 'I73', 'docs/START-DETAILS.md :: 얼어 있는 다른 탭의 요청은']);

// ---- not in this release -------------------------------------------------------------------------------------------------------------------------------------
later('S1', 'none', '실제로 상태를 잃는 빈도', '없음', '없음', '쓰는 사람이 있어야 세요', ['L1']);
later('S2', 'none', '사람 개발자가 START만 보고 끼워 보기', '처음 쓰는 개발자', '모름', '사람을 구해야 해요. AI 개발자 5명이 대신해요(6판 기준 8, 사용자 확인 "가")', ['L8', 'docs/COMPLETION-CRITERIA-V6.md :: 사람 개발자 3명이 START만 보고']);
later('S3', 'none', 'Preview·mainnet의 Lace를 사람이 손으로 쓰기', 'Lace 사용자', '모름', '사용자의 지갑과 시간이 있어야 해요(사용자 확인 "나")', ['L2', 'docs/COMPLETION-CRITERIA-V6.md :: 사용자 PC의 Lace로 Preview에서']);
later('S4', 'none', '휴대폰', '휴대폰 사용자', '안 돼요', 'Lace 휴대폰 앱이 아직 Midnight을 지원하지 않는다고 적혀 있어요(사용자 확인 "라")', ['docs/product/NEXT-FEATURES.md :: 휴대폰 전용 길']);
later('S5', 'none', 'midnight-js 7과 원장 10, 옛 원장(v8)의 실제 SDK', '새 원장으로 옮기는 앱', '시작이 거절돼요', '정식판이 나온 것을 확인하지 못했어요', ['docs/product/NEXT-FEATURES.md :: midnight-js 7, 원장 10', 'I37', 'I43']);
later('S6', 'none', '비공개 상태에 `Map`, `Set`, `Date` 넣기', '그런 값을 쓰는 앱', '`app-config`. 보낸 것 없음', '적는 형식과 해시가 바뀌어서 옛 데이터와 함께 봐야 해요. 거절하는 자리는 F17이 앞당겨요', ['L10', 'I26']);
later('S7', 'none', '큰 상태(1MB 넘음)에서 화면이 1초쯤 멈춤', '상태가 큰 앱의 사용자', '잠깐 멈춤', '보통 상태는 0.01초예요. 해시를 뒤로 옮기면 판정 순서를 다시 증명해야 해요', ['L13']);
later('S8', 'none', '복구 코드를 새 코드로 바꾸기', '코드가 샌 사람', '바꾸는 버튼이 없어요. 샌 코드로 백업을 열 수 있어요', '저장소와 파일을 모두 새 코드로 다시 봉인하고 옛 봉투를 지우는 일이라 끊김 표가 따로 필요해요', ['L34', 'I52', 'docs/START-DETAILS.md :: 복구 코드를 바꾸는 길이 없어요']);
later('S9', 'none', '한 사람의 백업 파일이 같은 사람 것임을 알아볼 수 있어요(`salt`가 같음)', '저장소 운영자에게 숨고 싶은 사람', '없음', '코드 하나로 키를 한 번만 유도하려고 골랐어요. 내용은 못 봐요', ['L34', 'I160']);
later('S10', 'none', '지갑 서명이나 패스키로 복구 코드 대신하기', '코드를 적기 싫은 사람', '코드를 적어야 해요', '서명이 늘 같은지, 가짜 사이트가 받아 낼 수 있는지 조사가 먼저예요', ['docs/product/NEXT-FEATURES.md :: 지갑 서명이나 패스키에서']);
later('S11', 'none', 'DUST가 조금 있지만 모자란 것을 증명 전에 알기. 지갑의 동기화 상태 보기', 'DUST가 적은 사람', '증명한 뒤 `not-enough-funds`. 보낸 것 없음', '수수료는 거래를 만들어야 정해져요. 0일 때는 미리 말해요', ['L35', 'docs/product/NEXT-FEATURES.md :: 지갑 잔액 멈춤, DUST 동기화', 'docs/LIMITS.md :: 지갑에 쓸 코인이 모자라면']);
later('S12', 'none', '붙은 뒤에 계약의 검증키가 바뀐 것을 미리 알기', '계약이 갱신된 앱의 사용자', '증명한 뒤 `node-refused`', 'SDK가 고칠 자리예요(midnight-js#1835, 열림)', ['docs/product/NEXT-FEATURES.md :: 호출할 때 검증키가 바뀌었는지 보기', 'docs/LIMITS.md :: 검증키 검사']);
later('S13', 'none', '체인 값 구독이 조용히 멈추는 것', '화면에 체인 값을 보여 주는 앱', '옛 숫자', 'SDK가 고치는 중이에요. 우리 판정은 이 구독을 안 써요', ['docs/product/NEXT-FEATURES.md :: 체인 값 구독이 조용히 멈춤']);
later('S14', 'none', '거래 내역 화면, 상태 표시 부품, 우리가 운영하는 백업 저장소', '없음', '없음', '제품의 일이 아니에요. 붙일 예시를 줘요', ['docs/product/NEXT-FEATURES.md :: 거래 내역 화면', 'docs/product/NEXT-FEATURES.md :: 우리가 운영하는 백업 저장소']);
later('S15', 'none', '설치한 꾸러미에서 `lab`의 탭·비교·고장 시험 돌리기, 브라우저 진단 묶음의 공개 입구', '우리 시험을 직접 돌리려는 개발자', '한 줄 오류로 멈춰요', '저장소를 받으면 돼요', ['L29']);
later('S16', 'none', '`scope` 없이 만든 옛 항목(0.1.0–rc3)을 저절로 옮기기, `origin`이 없는 옛 항목 가리기', '그 판에서 바로 올리는 Node 앱', '`foreign` 또는 새 호출이 막혀요. 옛 설정으로 `reconcile()`하면 풀려요', '어느 계정의 것인지 적혀 있지 않아요. 잘못 옮기면 다른 계정에 써요', ['L14', 'L10', 'I27', 'I14']);
later('S17', 'none', '막힌 자리가 30분 뒤에 풀리는 드문 경우: 일지 지우기 실패, 다시 쓰인 pid', 'Node 앱 사용자', '`PendingCallError`', '30분 뒤 저절로 풀리고 잃는 것이 없어요', ['I20', 'docs/LIMITS.md :: pid가 재사용', 'docs/LIMITS.md :: 항목 지우기 자체가 실패하면']);
later('S18', 'none', '`link()`가 없는 파일 시스템(FAT 등)에서 파일 일지 쓰기', '그런 디스크의 Node 앱', '호출이 시작되지 않아요', '안전한 쪽으로 멈춰요', ['docs/LIMITS.md :: `link()`를 못 하는 파일 시스템']);
later('S19', 'none', '보내기 전 실패의 `settled` 사건, `network` 없는 `ChainReader`의 항목', '사건을 세는 앱', '그 사건만 없어요. 뒤의 것은 `offline`으로 남아요', '안전한 쪽이고 결과는 호출이 돌려줘요', ['docs/LIMITS.md :: `settled` 사건이 없어요', 'docs/LIMITS.md :: 답에 `network`를 주지 않으면']);
later('S20', 'none', '`once()`는 한 사람이 평생 한 번이고, 계약 원장이 사람마다 32바이트씩 늘어요', '`once()`를 쓰는 계약의 사용자', '`done-elsewhere`', '일부러 정한 동작이에요. 회차마다 하려면 회차 번호를 넣어요', ['I70']);
later('S21', 'none', '256MB 넘는 백업 파일, 오프라인에서 백업과 복구', '그런 사람', '열지 않는다는 문장', '파일이 어느 망의 것인지 물어야 해요', ['docs/START-DETAILS.md :: 256MB가 넘는 파일도 열지 않아요']);
later('S22', 'none', '한 번 더 멈추거나 한 번 더 말하는 자리들: 못 들은 요청을 오래 뒤에 누름, 백업 직후 잃은 기기, 일부러 똑같은 것을 한 번 더 함', '그런 사람', '이미 됐다고 말하고 멈춰요. 한 번 더 누르면 나가요', '일부러 정한 동작이에요. 안 멈추면 모르게 두 번이 돼요', ['I50', 'I162', 'I169', 'docs/LIMITS.md :: 요청의 표시는 기한 없이 남아요', 'docs/START-DETAILS.md :: 일부러 똑같은 요청을 하나 더 하려는 사람']);
later('S23', 'none', '계약이 막은 것을 런타임의 글자(`failed assert:`)로 알아봐요', '그 글자가 바뀐 판의 사용자', '`contract-refused` 대신 `not-sent`', 'SDK가 번호를 주지 않아요. 글자가 바뀌면 시험이 빨개져요', ['I142']);
later('S24', 'none', '비공개 상태를 안 준 배포에서 계약이 상태를 만드는 경우', '그런 계약의 배포자', '`app-config`. 보낸 것 없음', '저장할 이름이 없어요. 앱이 이름을 주면 돼요', ['docs/START-DETAILS.md :: 비공개 상태를 안 준 배포에서']);
later('S25', 'none', '사람이 골라야 하는 결과에 고르는 버튼을 주기(둘로 갈린 상태, 읽을 수 없는 기록, 열쇠가 바뀐 기기)', '그런 사람과 앱 운영자', '`partly-landed`, `landed-but-changed`, `device-secret-changed`: 지우지 말고 앱 운영자에게 알리라고 해요', '무엇을 고를지는 앱의 뜻을 알아야 해요. 운영자는 `cg.guard.resolve`로 정할 수 있어요. 앱에 운영자가 없으면 막다른 길이니, 받아들일지 사용자가 정해요', ['docs/START-DETAILS.md :: 사람이 정할 결과를 대신 정하지 않아요', 'docs/START-DETAILS.md :: 읽을 수 없는 배포 기록이 있으면 새 배포를 막아요', 'docs/LIMITS.md :: 읽을 수 없는 항목이 하나라도 있으면']);
later('S26', 'none', '일지가 꼭 필요한 앱이 얼마나 되는지(조사한 26개 중 6개)', '넣을지 고르는 개발자', '없음', '제품의 범위 이야기예요. WHEN-NOT이 언제 필요 없는지 말해요', ['L9', 'docs/WHEN-NOT.md :: 이 부품이 해결하지 않는 것']);
later('S27', 'none', 'audit이 놓치는 모양과 잘못 짚는 곳', 'audit을 돌리는 개발자', '빠졌거나 군더더기인 줄', '글자만 읽는 점검이라 다 잡을 수 없어요. 규칙마다 잘못 짚는 예를 적었고, 확인할 곳이라고만 말해요', ['audit/RULES.md :: 거짓 양성 예', 'docs/gate3/ACCEPTANCE-RC3.md :: audit example-bboard 오탐']);

export const ITEMS: readonly Item[] = list;
/** `limit` of a cell of docs/status/cells.json -> the items that answer for it. */
export const LIMIT_OF: Record<string, string[]> = { 24: ['P5'], 21: ['F10'], 27: ['F9'], 28: ['F29'], 30: ['P2'], 'REFERENCE I28': ['P15'], 'vault/README 12': ['F11'], '본체가 안 하는 일': ['F1'] };

const advice = text('start/advice.ts')!, sentence = (c: string) => new RegExp(`\\n  '?${c}'?: \\{\\s*ko: (['"\`])((?:\\\\.|(?!\\1)[\\s\\S])*)\\1`).exec(advice)?.[2].replaceAll("\\'", "'");
const codesOf = (it: Item) => [...it.sees.matchAll(/`([a-z]+(?:-[a-z]+)*)`/g)].map((m) => m[1]).filter((c) => !['conflict', 'foreign', 'offline'].includes(c));
/** What in the list does not hold together. */
export function faults(items: readonly Item[] = ITEMS): string[] {
  const out: string[] = [], limits = text('docs/LIMITS.md')!, inv = text('docs/INVARIANTS.md')!, vault = text('vault/README.md')!, seen = new Set<string>(), roots = new Set(ROOTS.map((r) => r.id));
  for (const it of items) {
    if (seen.has(it.id)) out.push(`${it.id} twice`); seen.add(it.id);
    if (it.cls === 'later' && it.risk !== 'none') out.push(`${it.id}: "${CLASS.later}" for something that can be lost or done twice`);
    if (it.cls === 'no' && ['loss', 'double', 'both'].includes(it.risk) && !it.told) out.push(`${it.id}: nothing says where the person is told`);
    for (const q of it.sees.match(/"[^"]+"/g) ?? []) out.push(`${it.id}: sees quotes ${q}: write the advice code`);
    for (const c of codesOf(it)) if (!sentence(c)) out.push(`${it.id}: no advice code ${c}`);
    if (!it.src.length) out.push(`${it.id}: no source`);
    for (const s of it.src) {
      const [f, what] = s.split(' :: '), n = /^([LIVR])(\d+)$/.exec(s);
      const ok = n ? (n[1] === 'L' ? new RegExp(`^${n[2]}\\. `, 'm').test(limits) : n[1] === 'V' ? new RegExp(`^${n[2]}\\. `, 'm').test(vault) : n[1] === 'R' ? roots.has(s) : new RegExp(`\\bI${n[2]}\\b`).test(inv)) : !!what && !!text(f)?.includes(what);
      if (!ok) out.push(`${it.id}: no such source: ${s}`);
    }
  }
  const all = new Set(items.flatMap((i) => i.src));
  for (const m of limits.matchAll(/^(\d+)\. /gm)) if (!all.has(`L${m[1]}`)) out.push(`LIMITS ${m[1]} is on no item`);
  for (const r of roots) if (!all.has(r)) out.push(`${r} is on no item`);
  for (const [l, ids] of Object.entries(LIMIT_OF)) for (const id of ids) if (!seen.has(id)) out.push(`LIMIT_OF ${l}: no ${id}`);
  return out;
}
const src = (s: string) => { const [f, what] = s.split(' :: '), n = /^([LIVR])(\d+)$/.exec(s); return n ? ({ L: `[한계 ${n[2]}](LIMITS.md)`, I: `[I${n[2]}](INVARIANTS.md)`, V: `vault/README ${n[2]}`, R: `[상황표](SITUATIONS.md) R${n[2]}` } as Record<string, string>)[n[1]] : f === 'docs/status/table.ts' ? '[상황표](SITUATIONS.md)' : f.startsWith('docs/') ? `[${f.slice(5).replace(/\.md$/, '')}](${f.slice(5)}) "${what.replaceAll('*', '').replaceAll('`', '').slice(0, 28)}…"` : `\`${f}\``; };
export function page(): string {
  const n = (c: Cls) => ITEMS.filter((i) => i.cls === c).length, bad = (c: Cls) => ITEMS.filter((i) => i.cls === c && ['loss', 'double', 'both'].includes(i.risk)).length, esc = (s: string) => s.replaceAll('|', '\\|');
  const out = ['# 안 한 것 (완료 기준 14)', '', '> 이 문서는 `docs/status/not-done.ts`에서 만들어요. 손으로 고치지 마세요: `node docs/status/make.ts`', '',
    '문서, 검토 기록, 코드가 "안 함", "안 만듦", "안 잼", "다음 판", "일부러 정한 동작", "확인 안 한 전제"라고 적은 것을 한 곳에 모았어요. 같은 것은 합쳤어요.', '',
    '**갈래는 아직 제안이에요.** 만든 쪽이 적었고, "원리로 안 됨"은 다른 쪽이 하나씩 반박해 봐야 하고, "이번 판에 안 넣음"은 사용자의 승인이 있어야 해요. 승인받지 못한 것은 고칠 것이에요. 상태를 잃거나 모르게 두 번 될 수 있는 것은 "이번 판에 안 넣음"일 수 없어요. 기계가 검사해요.', '',
    '| 갈래(제안) | 개수 | 그중 잃거나 모르게 두 번 될 수 있는 것 |', '|--|--|--|', ...(['fix', 'measure', 'no', 'later'] as Cls[]).map((c) => `| ${CLASS[c]} | ${n(c)} | ${bad(c)} |`), `| 모두 | ${ITEMS.length} | ${(['fix', 'measure', 'no', 'later'] as Cls[]).reduce((a, c) => a + bad(c), 0)} |`];
  const why: Record<Cls, string> = { fix: '어떻게', measure: '어떻게 재나', no: '왜 안 되나', later: '왜 안 넣나' };
  const intro: Record<Cls, string> = { fix: '심한 것부터예요.', measure: '팀이 잴 수 있는데 안 잰 것이에요. 재서 틀린 것이 나오면 고칠 것이 돼요.', no: '앱 쪽에서는 막을 길이 없다고 보는 것이에요. 잃거나 모르게 두 번 될 수 있으면 미리 말하는 자리를 적었어요.', later: '**사용자 승인을 받을 목록이에요.** 상황표의 "안 지킴"과 함께 한 번에 올려요.' };
  for (const c of ['fix', 'measure', 'no', 'later'] as Cls[]) {
    out.push('', `## ${CLASS[c]} (${n(c)})`, '', intro[c], '', `| # | 무엇 | 누가 | 보이는 것 | 잃음·두 번 | ${why[c]} | 나온 곳 |`, '|--|--|--|--|--|--|--|');
    for (const i of ITEMS.filter((x) => x.cls === c)) out.push(`| ${i.id} | ${esc(i.what)} | ${esc(i.who)} | ${esc(i.sees)} | ${RISK[i.risk]} | ${esc(i.why)}${i.told ? `. 미리 말하는 곳: ${esc(i.told)}` : ''} | ${i.src.map(src).filter((s, k, a) => a.indexOf(s) === k).map(esc).join(', ')} |`);
  }
  out.push('', '## 권고 코드의 문장', '', '| 코드 | 사람이 보는 문장 |', '|--|--|', ...[...new Set(ITEMS.flatMap(codesOf))].sort().map((c) => `| \`${c}\` | ${esc(sentence(c) ?? '')} |`));
  return `${out.join('\n')}\n`;
}
