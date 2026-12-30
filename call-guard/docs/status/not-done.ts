// Criterion 14 of docs/COMPLETION-CRITERIA-V7.md: everything the documents and the code say is not done, on one list. Written by hand; docs/NOT-DONE.md is made from it
// (node docs/status/make.ts). `cls` is only what the writer PROPOSES: who approves is not in this file (docs/status/records/14.json).
import { existsSync, readFileSync } from 'node:fs';
import { ROOTS } from './table.ts';

const ROOT = new URL('../../', import.meta.url), text = (f: string) => { const u = new URL(f, ROOT); return existsSync(u) ? readFileSync(u, 'utf8') : null; };
export type Cls = 'fix' | 'measure' | 'no' | 'later';
/** 'told': it can happen twice or be lost, and the person is told. The other three words mean that nobody would notice. */
export type Risk = 'loss' | 'double' | 'both' | 'told' | 'none';
export interface Item { id: string; cls: Cls; risk: Risk; what: string; who: string; sees: string; why: string; src: string[]; told?: string; /** 'later' for something that can be lost or done twice, but is told ('told'): only the user can let that pass. false until the user has answered; true is written only with that answer. `npm run done` counts every false. */ userApproved?: boolean; /** For `measure`: the runs of the big measurement that settle it, as `<criterion>:<run>` of test/done.ts. Once their records hold, it is measured, and this file stays as it was approved. */ by?: string[] }
export const CLASS: Record<Cls, string> = { fix: '고칠 것', measure: '큰 측정이 잴 것', no: '원리로 안 됨', later: '이번 판에 안 넣음' };
export const RISK: Record<Risk, string> = { loss: '잃을 수 있음', double: '모르게 두 번', both: '잃거나 모르게 두 번', told: '될 수 있지만 말해 줌', none: '없음' };

const list: Item[] = [], put = (cls: Cls) => (id: string, risk: Risk, what: string, who: string, sees: string, why: string, src: string[], told?: string) => { list.push({ id, cls, risk, what, who, sees, why, src, ...(told ? { told } : {}) }); };
const fix = put('fix'), no = put('no'), later = put('later'), measure = (id: string, risk: Risk, what: string, who: string, sees: string, why: string, src: string[], by: string[]) => { put('measure')(id, risk, what, who, sees, why, src); list.at(-1)!.by = by; };
// Sources: `L5` docs/LIMITS.md number 5, `I92` docs/INVARIANTS.md, `V12` the numbered limits of vault/README.md, `R1` a red cell's cause in docs/status/table.ts, `file :: text` a place that has that text.

// ---- to fix -------------------------------------------------------------------------------------------------------------------------------------------------

// ---- to measure ----------------------------------------------------------------------------------------------------------------------------------------------
measure('M3', 'none', '실제 Lace와 devnet에서 백업 먼저·배포·호출·결제·단계를 많이 되풀이하기, 다른 기기 복구', '모두', '모름', '짧게 봤어요(2026-12-26, `test/logs/lace-start-scenes-2026-12-26.txt`): 결제 2/2, 단계 2/5. F32를 고친 뒤 단계 11/11, 배포 뒤 바로 호출 5/5(`test/logs/lace-real-2026-12-27.txt`). 큰 측정은 판을 고정한 뒤에 해요. Preview는 S3', ['L2', 'L3', 'L34', 'L35', 'vault/README.md :: 실제 Lace에서의 동작', 'docs/TOOLS.md :: 가짜 체인 + 실제 Chromium이에요'], ['5:feature:wallet-window', '5:feature:transfer', '5:feature:steps', '6:lace', '7:guarded']);
measure('M9', 'none', '탭을 정말 죽이는 시험과 lab 격자를 실제 devnet에서', '모두', '모름', '이번에는 하지 않았어요. 판을 고정한 뒤에 돌려요', ['docs/TOOLS.md :: devnet·testkit 실행기는 아직', 'docs/COMPLETION-CRITERIA-V6.md :: 우리 장면이 아닌 곳에서도'], ['4:t3-time', '6:lace', '7:guarded']);
measure('M11', 'none', '시간 숫자가 한 조건에서만 나왔어요: 제출 뒤 저장까지 21.5초(시험 지갑 5회), 느린 기기의 키 유도와 봉인', '문서를 읽는 개발자, 느린 기기 사용자', '실제와 다를 수 있는 숫자', '조건마다 재고 조건을 숫자 옆에 적어요. 지갑을 처음 맞추는 동안은 쟀어요: 3번 모두 연결 뒤 약 5초 동안 DUST 0', ['L4', 'L32'], ['2:slow-cpu', '2:key-derivation']);
measure('M10', 'none', 'T3를 백업 먼저가 들어간 뒤 다시 재지 않았어요. 거절 뒤 30초를 기다리는 칸과 복구가 느린 칸도 그대로예요', '비교 결과를 읽는 사람', 'T3 미통과 기록', '6판 측정 한 번으로 재요. 30초는 일부러 정한 시간이라 줄이려면 근거가 있어야 해요', ['docs/COMPLETION-CRITERIA-V6.md :: T3 6판 측정', 'docs/COMPLETION-CRITERIA-V6.md :: S3.wallet-reject.reopen', 'I35'], ['4:t3-time', '11:t3']);
measure('M12', 'none', '0.2.0에서 다음 판으로 올리기. 아직 다음 판이 없어요', '다음 판으로 올리는 앱의 사용자', '모르는 형식이면 `app-outdated`나 읽을 수 없다는 문장. 쓴 것과 보낸 것 없음', '형식 번호가 하나 높은 시험 판을 만들어 양쪽으로 재요(`test/measure/upgrade.ts`, 고정 전 90회 중 틀림 0). 앞선 판의 것은 진짜 0.1.1-rc5 꾸러미로 재요(`test/measure/older.ts`, 고정 전 80회 중 틀림 0). 진짜 다음 판이 바꿀 것은 그 판에서 같은 장치로 재요', ['docs/LIMITS.md :: 진짜 다음 판으로 올리는 것은 그 판이 나올 때', 'I283'], ['12:upgrade']);
measure('M14', 'none', '문서가 잰 것보다 크게 말하지 않는지 기계로 보지 않아요. 측정 스크립트가 틀린 값을 기대값으로 굳히지 않았는지도요', '문서를 읽는 사람', '없음', '상황표의 빈칸 하나예요. 기준 9의 독자가 이 일을 해요. 모델 시험 여섯은 이제 심은 고장을 알아보는지 봐요(`models.unit.ts`)', ['docs/status/table.ts :: x.docs.brag'], ['9:reader']);

// ---- impossible in principle ---------------------------------------------------------------------------------------------------------------------------------
no('P1', 'both', '백업이 한 번도 없던 기기를 잃음. 일지 없이 이미 잃은 상태 되살리기', '`remind`를 고른 앱이나 시작 길을 안 쓰는 앱의 사용자', '새 기기에서 `state-missing`', '비밀이 그 기기에만 있었어요. 기본 길에서는 첫 요청 전에 백업을 해요. 파일을 손으로 받는 사람은 그 뒤의 변경이 파일에 없을 수 있어요(P9)', ['L33', 'docs/LIMITS.md :: 일지 없이 이미 잃은 상태 되살리기'], 'START, 백업 화면');
no('P2', 'double', '`once()` 없는 계약에서, 두 기기가 함께 보는 백업 저장소가 없거나 닿지 않거나, 백업 폴더를 나르는 동기화 프로그램이 다른 기기의 파일을 아직 가져오지 않았거나, 앱이 `strict: false`나 `remind`를 골랐을 때: 다른 기기나 지운 저장소에서 같은 일을 또 함', '저장소 없이 기기를 바꾼 사람, 백업 파일을 손으로 받는 사람, 동기화되는 백업 폴더를 두 기기에서 함께 쓰는 사람', '두 번 들어가고, 그때는 말이 없어요. 폴더라면 두 기기의 파일이 만난 뒤에 다른 기기가 있다고 멈추고, 이어받을 때 데이터가 다르면 갈라졌다고, 같으면 두 기기에서 같은 요청을 했다면 두 번 들어간 것이라고 말해요(I384)', '두 기기가 함께 보는 곳은 계약과 백업뿐이에요. 저장소가 있으면 다른 기기는 이어받을 때 앞의 요청을 알고 한 번 멈춰요(I163)', ['L5', 'L24', 'L30', 'L33', 'L35', 'I51', 'I70', 'I163', 'docs/START-DETAILS.md :: 다른 기기나 다른 브라우저에서 누른 것'], 'START-DETAILS "지키지 않는 것" 8, 복구할 때의 문장');
no('P3', 'double', '위와 같은 때(함께 보는 저장소가 없거나 닿지 않음)에 다른 기기에서 다시 누른 배포는 새 계약이에요', '저장소 없이 기기를 바꾼 사람, 백업 파일을 손으로 받는 사람', '계약 둘', '앞 배포와 이어 주는 것은 백업이에요. 그 백업이 이 기기에 없으면 앞 배포가 있는지 물어볼 곳이 없어요', ['L31', 'L33', 'I65'], 'START-DETAILS "지키지 않는 것" 1');
no('P4', 'double', '누를 때마다 새로 만드는 인자(난수, 지금 시각)가 든 같은 뜻의 요청에 앱이 이름을 안 줌', '그런 인자를 쓰면서 `requestId`를 안 주는 앱의 사용자', '두 번 들어가고 말이 없어요', '뜻이 같은지는 앱만 알아요. `callTxWith({ requestId })`로 이름을 주면 두 번 가지 않아요(I230). `paymentId`와 `once()`도 있어요', ['L30', 'I50', 'I230', 'docs/START-DETAILS.md :: 앱이 누를 때마다 새로 만드는 인자'], 'START의 "결과 읽기", START-DETAILS "지키지 않는 것" 8');
no('P5', 'told', '지갑이 거절이라고 한 거래가 30초보다 늦게 들어가면, 그 뒤에 만든 새 거래와 둘 다 들어가요. 같은 요청을 이 기기에서 그대로 다시 누르면 같은 거래라 한 번이에요(I402, 상황표의 "30초가 지난 뒤에 들어감" 줄). 남은 것은 그사이 다른 요청을 해서 비공개 상태가 바뀐 때("다른 요청을 하고 다시 누른 뒤에 들어감" 줄), 단계의 인자가 누를 때마다 다른 때, 결과를 기록에 담지 못하는 요청, 기기를 바꾼 때예요. 거절된 뒤 바꿔서 한 배포도 같아요', '거절하고 다른 요청을 한 뒤 처음 것을 다시 누르거나, 기기를 바꾼 사람', '`double-landing`', '거절된 거래도 유효 시간까지는 들어갈 수 있어요. 막으려면 거절마다 12분을 기다려야 해요', ['L24', 'L30', 'L31', 'I35', 'I73', 'I402']);
no('P6', 'told', '갈라진 두 기기의 데이터를 하나로 합치기(한 쪽 고르기는 돼요). 백업 하나를 두 기기에 복구해 둘 다 쓴 때, 동기화 프로그램이 다른 기기의 백업을 나르기 전에 둘 다 쓴 때(그때 같은 요청은 두 번 들어가요. 막지 못하고, 두 파일이 만난 뒤에야 말해요: P2), 앱을 예전 판으로 되돌려 쓴 때도 같아요', '두 기기를 함께 쓰는 사람', '`backup-parted`. 이 기기의 것으로 이어 가거나, 다른 쪽 백업을 한 번 더 복구해 그쪽을 골라요. 두 쪽의 데이터가 글자까지 같으면 고를 것이 없어서, 같은 요청을 했다면 두 번 들어간 것이라고만 말해요(I384). 서로 다른 요청이 같은 값에 닿고 한쪽이 더 갔으면, 잃을 것이 없어도 물을 수 있어요(I411, I414)', '어느 쪽이 맞는지는 앱의 뜻이에요. 알아채고 멈추는 데까지 해요', ['L32', 'L33', 'L35', 'I210', 'I291', 'docs/product/NEXT-FEATURES.md :: 여러 기기의 데이터 합치기']);
no('P8', 'loss', '저장소나 사람이 옛 백업을 주면 새 기기는 옛것인지 몰라요', '옛 파일로 복구한 사람', '복구한 파일을 만든 시각', '비교할 새것이 그 기기에 없어요', ['L34', 'docs/START-DETAILS.md :: 새 기기는 받은 파일이 가장 새것인지 늘 알지 못해요'], '복구 결과의 시각');
no('P9', 'loss', '앱이 `strict: false`를 골랐거나, 사람이 "백업 없이 계속"을 골랐거나, 백업 파일을 손으로 받는 자리(기본값)일 때: 요청이 백업보다 먼저 나가요. 그 뒤 기기를 잃으면 그만큼 잃어요. 앞의 둘은 다른 기기가 이어 쓴 것도 몰라요', '그렇게 고른 앱의 사용자, 그렇게 고른 사람, 백업 파일을 손으로 받는 사람', '`backup-behind`나 `backup-stale`. 그런 백업으로 복구하면 언제 만든 것인지 말하고, 첫 요청 앞에서 한 번 물어요(`backup-gap`)', '처음 둘은 고른 거예요. 손으로 받는 파일은 사람이 저장해야 생기니, 요청마다 멈추지 않고는 늘 최신일 수 없어요. 잃은 기기가 무엇을 보냈는지는 체인도 말해 주지 않아요(I273)', ['L32', 'L34', 'I161', 'I163', 'I248', 'I273'], '"백업 없이 계속"을 고를 때의 문장, REFERENCE의 `strict`, BACKUP-STORE');
no('P10', 'loss', '복구 코드를 잃고 기기도 잃음', '복구 코드가 없는 사람', '`backup-code-typo`나 `backup-code-other`', '한 부분을 물어보는 데까지가 끝이에요', ['L34', 'I52'], '백업 화면의 코드 확인');
no('P11', 'none', '답하지 않는 지갑과 증명 서버를 깨우기. 승인을 기다리는 창은 나중에 승인하면 나가요', '지갑 창을 둔 채 떠난 사람', '1분 뒤 `not-sent-yet`과 그만두기', '남의 프로그램이에요. 사람이 그만둘 수는 있어요', ['L12', 'L33', 'I49', 'I54']);
no('P12', 'none', '그만둔 뒤 지갑 창을 닫거나, Lace가 묶어 둔 DUST를 바로 풀기', 'Lace 사용자', '지갑이 스스로 풀 때까지 다음 요청에서 `not-enough-funds`. 몇 시간이 걸릴 수 있어요(원장의 기본값은 3시간)', 'connector에 그런 요청이 없어요(midnight-wallet#705). 언제 풀리는지도 알려 주지 않아서 시각을 약속하지 못해요', ['I54', 'I120', 'docs/START-DETAILS.md :: 그만둔 요청의 뒷정리는 지갑 몫이에요', 'docs/product/NEXT-FEATURES.md :: 묶인 코인 풀기(Lace)']);
no('P13', 'none', '다른 사이트나 앱이 직접 부른 지갑 창과 겹침', '여러 사이트를 함께 쓰는 사람', '지갑 창이 겹쳐요', '다른 사이트를 볼 수 없어요', ['L35', 'I171']);
no('P14', 'told', '마지막 계정 확인과 지갑이 서명하는 사이에 계정을 바꿈', '그 순간 계정을 바꾼 사람', '바꾼 계정이 수수료를 내요', '그 사이는 지갑 안이에요. F2가 이 앞까지 좁혀요', ['L17', 'I28', 'docs/INVARIANTS.md :: I28-1b 남은 창']);
no('P15', 'none', '시작 길 밖에서 `createCallGuard`를 쓰는 앱이 계정을 바꿨는데 guard에 말하지 않음', '조각을 직접 쓰고 계정을 바꾸는 앱', '앞 계정의 상태로 만든 요청이 나가요. 콘솔에 미리 한 번 말해요(`CALL_GUARD_NO_SCOPE_NOW`)', '지금 계정은 앱만 알아요. 앱이 `scopeNow`를 주면 멈춰요. 안 주면 그것을 볼 수 없다고 한 번 말해요(I262). 시작 길은 Node에서도 스스로 줘요(F2)', ['docs/REFERENCE.md :: scopeNow', 'I28', 'I262'], 'REFERENCE');
no('P16', 'both', '폴더 하나를 여러 컴퓨터가 함께 씀(NFS). 시작 길 밖에서는: macOS·Windows에서 30분 넘게 멈췄다가, 잠금을 확인하고 쓰는 몇 ms 사이에 깨어난 프로세스도', '폴더를 컴퓨터끼리 나누는 앱. macOS·Windows에서 파일 일지를 직접 쓰는 앱', '시작 길은 다른 컴퓨터가 쓰고 있으면 콘솔에 말해요(`CALL_GUARD_OTHER_HOST`, 시작하고 12.5초 뒤). 그보다 먼저 끝나는 프로그램과 시작 길 밖에서는 말이 없어요', '파일 시스템에 "잠금이 내 것일 때만 쓰기"가 없고, 다른 컴퓨터의 프로세스가 살아 있는지 물어볼 곳이 없어요. 한 컴퓨터 안의 시작 길은 운영 체제의 잠금이라 멈춰도 안 깨져요(I222). Linux에서는 시작 길 밖에서도 살아 있는 주인의 잠금을 깨지 않아요(I263)', ['L16', 'I34', 'I9', 'I263', 'I264', 'docs/LIMITS.md :: 다른 호스트(NFS 같은 네트워크 파일 시스템)'], 'LIMITS 16, START-NODE');
no('P17', 'loss', '앱이 읽고도 틀린 값을 쓰거나, 두 코드가 저마다 읽고 쓰거나, 있던 사람에게 `create()`·`joinAsNew()`를 부름', '앱의 버그를 만난 사람', '`undoChange()`로 바로 앞 값까지 돌아가요', '값의 뜻은 앱만 알아요', ['L20', 'L27', 'V1', 'V11', 'I84', 'docs/START-DETAILS.md :: `joinAsNew()`를 사람의 "처음 참여" 없이 부르면'], 'START-DETAILS "지키지 않는 것" 5');
no('P18', 'both', 'SDK 함수를 앱이 직접 부름(`deployContract`, `makeTransfer`, `makeIntent`, `balanceSealedTransaction`, `withContractScopedTransaction`), 맨 Level에 직접 씀', '우리 함수를 거치지 않는 앱의 사용자', '일반 SDK와 같아요', '거치지 않는 코드는 볼 수 없어요. vault 밖의 쓰기는 다음에 알아채요', ['L22', 'V3', 'L31', 'V4', 'I130', 'docs/LIMITS.md :: 배포(deploy) 감싸기'], 'START-DETAILS "지키지 않는 것" 1');
no('P19', 'loss', '사람이 까닭을 적고 `discard({ force })`로 지움', '손상된 기록을 지운 사람', '지우기 전의 경고', '무엇이 들었는지 읽을 수 없는 기록이에요', ['I21', 'I14', 'docs/LIMITS.md :: 사람이 고르는 손실로 둬요'], '`discard`가 요구하는 `reason`');
no('P20', 'loss', '디스크가 "썼다"고 거짓으로 답함', '그런 기기의 사용자', '예전 상태가 돌아와요', '앱이 알 길이 없어요. 두 자리에 써서 줄여요', ['L21', 'L7', 'I3', 'I80'], 'LIMITS 21');
no('P34', 'loss', '브라우저 프로필이나 앱 폴더를 통째로 복사한 두 기기가 백업 폴더에 같은 때 처음 쓰고, 동기화 프로그램이 한쪽만 남기고, 덮인 기기가 다시 열리기 전에 없어짐', '프로필을 복사해 두 기기에서 함께 쓰는 사람', '그 기기를 다시 열면 알아보고 새 파일에 다시 써요. 다시 열지 못하면 말이 없어요', '복사한 둘은 첫 쓰기 전까지 다른 점이 하나도 없어서 파일 이름이 같아요. 복사하지 않은 기기끼리는 파일이 따로라 이 일이 없어요(I290)', ['L32', 'I290'], 'START-DETAILS의 자동 백업');
no('P22', 'none', 'Firefox와 Safari에서 폴더에 자동 백업', '그 브라우저 사용자', '손으로 받는 버튼', '페이지가 폴더를 고르고 다시 쓰는 길이 없어요', ['L32', 'I90']);
no('P23', 'none', '이 기기에서 코드를 돌리거나 프로필을 읽을 수 있는 사람에게서 비밀을 숨기기', '기기를 함께 쓰는 사람', '없음', '페이지가 읽는 것은 같은 사이트의 코드도 읽어요', ['L23', 'V5', 'docs/START-DETAILS.md :: 기기 비밀은 이 기기의 코드·사람에게 보호가 없어요']);
no('P24', 'none', '`type` 없는 거절을 거절로 보기', '오류 모양이 다른 지갑의 사용자', '최대 12분 동안 `checking`', '거절로 보면 보낸 거래를 두고 새로 보내게 돼요. 모르는 쪽으로 두는 것이 안전해요', ['L26']);
no('P26', 'told', '일부만 성공한 거래의 비공개 상태를 저절로 맞추기', '일부만 성공한 사람', '`partly-landed`', 'Compact 런타임이 중간 상태를 주지 않아요(compact#717)', ['I11', 'I150', 'docs/product/NEXT-FEATURES.md :: 일부만 성공한 거래의 비공개 상태를 저절로 맞추기']);
no('P27', 'both', '직접 만든 `ChainReader`나 앱이 준 TTL이 틀린 답을 함', '그런 앱의 사용자', '안 들어간 것을 `saved`라고 할 수 있어요', '체인에 대해 아는 것이 그 답뿐이에요. 형식과 순서까지는 검사해요', ['L11', 'I1', 'I45', 'docs/LIMITS.md :: 직접 만든 `ChainReader`가 16진수가 아닌'], 'REFERENCE');
no('P32', 'loss', '번호(`version`) 없이 상태의 모양을 바꾸면 옛 단위의 값이 저장될 수 있어요', '`join`에 `version`을 안 주고 스스로 바꾸는 앱의 사용자', '`saved`', '모양이 바뀐 것은 앱만 알아요. `join(spec, { version, migrate })`로 말하면 막아요(I234). 콘솔 경고도 안 해요: 칸이 생기고 없어지는 것은 보통 일이고, 정말 위험한 것(같은 칸, 다른 단위)은 값만 봐서는 알 수 없어요. 틀린 경고가 잦고 맞아야 할 때 조용해요', ['L18', 'I36', 'I234'], 'START의 "결과 읽기", REFERENCE "앱을 올릴 때"');
no('P29', 'none', '유효 시간이 끝날 때까지 기다리게 하는 자리들: 지갑이 받아 간 배포를 거절한 뒤, 아무도 못 들은 거절, 다 실패한 거래, 얼어 있는 다른 탭', '그런 사람', '최대 유효 시간 + 2분 동안 `checking`이나 `previous-call-open`', '그 전에는 아직 들어갈 수 있어서, 보내면 두 번이 될 수 있어요', ['L30', 'L31', 'I73', 'docs/START-DETAILS.md :: 얼어 있는 다른 탭의 요청은']);
no('P31', 'loss', '`version`을 견주기는 하는데, 견주기와 쓰기 사이에 다른 쓰기가 끼는 백업 서버. 지울 때 견주지 않는 서버도 같아요', '저장소를 직접 만든 앱의 사용자', '아무 말 없음', '서버 안의 순서는 밖에서 볼 수 없어요. 아예 견주지 않는 서버는 첫 백업에서 거절해요(I209). 예시 서버는 한 번에 해요', ['L34', 'I209'], 'BACKUP-STORE "직접 만들 때 지킬 것"');
no('P33', 'both', '블록은 보여 주면서 그 안의 거래를 빼는 인덱서', '그런 인덱서를 쓰는 사람', '들어간 거래를 `did-not-land`라고 해요', '체인에 대해 아는 것이 인덱서가 준 블록뿐이에요. 높이가 다른 복제본은 이제 괜찮아요(I250)', ['L6', 'I250'], 'LIMITS 6');

// ---- not in this release -------------------------------------------------------------------------------------------------------------------------------------
// S32, S33: nobody here can do them (a person at a screen, a Mac): the user's.
later('S32', 'none', '자동 백업의 실제 폴더 창과 허락 창, 실제 동기화 프로그램', 'Chrome·Edge 사용자', '모름', '화면 없는 Chrome에서는 그 창을 누를 수 없어요. 화면이 있는 Chrome에서 사람이 한 번 눌러 봐야 해요. 가짜 창으로는 모두 시험했어요', ['L32', 'I93', 'docs/START-DETAILS.md :: 실제 폴더 창과 허락 창, 실제 동기화 프로그램은 아직 시험하지 않았']);
later('S33', 'none', 'Safari에서는 못 봤어요. WebKitGTK에서는 일지만 봤어요', 'Safari 사용자', '모름', 'Mac이 있어야 해요. WebKitGTK는 프로필을 디스크에 두지 않아 끊고 다시 여는 것과 평문 검사를 못 했어요', ['docs/LIMITS.md :: Safari에서는 못 봤어요']);
later('S1', 'none', '실제로 상태를 잃는 빈도', '없음', '없음', '쓰는 사람이 있어야 세요', ['L1']);
later('S2', 'none', '사람 개발자가 START만 보고 끼워 보기', '처음 쓰는 개발자', '모름', '사람을 구해야 해요. AI 개발자 5명이 대신해요(6판 기준 8, 사용자 확인 "가")', ['L8', 'docs/COMPLETION-CRITERIA-V6.md :: 사람 개발자 3명이 START만 보고']);
later('S3', 'none', 'Preview·mainnet의 Lace를 사람이 손으로 쓰기', 'Lace 사용자', '모름', '사용자의 지갑과 시간이 있어야 해요(사용자 확인 "나")', ['L2', 'docs/COMPLETION-CRITERIA-V6.md :: 사용자 PC의 Lace로 Preview에서']);
later('S4', 'none', '휴대폰에서 요청 보내기', '휴대폰 사용자', '모름. 휴대폰의 공유 창(백업 파일을 받는 길)도 휴대폰에서 돌려 보지 않았어요', '우리가 본 지갑은 Lace뿐이고, 그 휴대폰 앱은 아직 Midnight을 지원하지 않는다고 적혀 있어요(사용자 확인 "라"). 휴대폰용 다른 지갑은 call-guard와 써 보지 않았어요', ['docs/product/NEXT-FEATURES.md :: 휴대폰 전용 길']);
later('S5', 'none', 'midnight-js 7과 원장 10, 옛 원장(v8)의 실제 SDK', '새 원장으로 옮기는 앱', '`app-outdated`. 앱이 새 판이 돼야 한다고 말하고 멈춰요. 가던 요청은 기록을 남겨 두고, 앱이 새 판이 되면 끝을 봐요(I240, I241)', '정식판이 나온 것을 확인하지 못했어요. 계약이 막은 것(`contract-refused`)은 런타임의 글자로 알아봐서, 글자가 바뀌면 시험이 빨개져요(I142)', ['docs/product/NEXT-FEATURES.md :: midnight-js 7, 원장 10', 'I37', 'I43', 'I142', 'I240']);
later('S6', 'none', '비공개 상태에 클래스 인스턴스, 함수, `BigInt64Array`, `ArrayBuffer`, 객체 안의 `undefined` 넣기. `Map`, `Set`, `Date`, `Buffer`는 돼요(I235)', '그런 값을 쓰는 앱', '`app-config`. 보낸 것 없음', '클래스와 함수는 공식 저장소도 되살리지 못해요. `undefined`는 일지의 글에서 칸이 없는 것과 가릴 수 없어요. 참여할 때와 앱이 쓸 때 거절해요(V-I20)', ['L10', 'I26', 'I235']);
later('S7', 'none', '큰 상태(1MB 넘음)에서 화면이 1초쯤 멈춤', '상태가 큰 앱의 사용자', '잠깐 멈춤', '보통 상태는 0.01초예요. 해시를 뒤로 옮기면 판정 순서를 다시 증명해야 해요', ['L13']);
later('S8', 'none', '복구 코드를 새 코드로 바꾸기', '코드가 샌 사람', '바꾸는 버튼이 없어요. 샌 코드로 백업을 열 수 있어요', '저장소와 파일을 모두 새 코드로 다시 봉인하고 옛 봉투를 지우는 일이라 끊김 표가 따로 필요해요', ['L34', 'I52', 'docs/START-DETAILS.md :: 복구 코드를 바꾸는 길이 없어요']);
later('S9', 'none', '한 사람의 백업 파일이 같은 사람 것임을 알아볼 수 있어요(`salt`가 같음)', '저장소 운영자에게 숨고 싶은 사람', '없음', '코드 하나로 키를 한 번만 유도하려고 골랐어요. 내용은 못 봐요', ['L34', 'I160']);
later('S10', 'none', '지갑 서명이나 패스키로 복구 코드 대신하기', '코드를 적기 싫은 사람', '코드를 적어야 해요', '서명이 늘 같은지, 가짜 사이트가 받아 낼 수 있는지 조사가 먼저예요', ['docs/product/NEXT-FEATURES.md :: 지갑 서명이나 패스키에서']);
later('S11', 'none', 'DUST가 조금 있지만 모자란 것을 증명 전에 알기. 지갑의 동기화 상태 보기', 'DUST가 적은 사람', '증명한 뒤 `not-enough-funds`. 보낸 것 없음', '수수료는 거래를 만들어야 정해져요. 0일 때는 미리 말해요', ['L35', 'docs/product/NEXT-FEATURES.md :: 지갑 잔액 멈춤, DUST 동기화', 'docs/LIMITS.md :: 지갑에 쓸 코인이 모자라면']);
later('S12', 'none', '계약의 검증키가 바뀐 것을 누르기 전에 알기', '계약이 갱신된 앱의 사용자', '누른 뒤 `wrong-contract`. 앱이 새 판이 돼야 한다고 말해요. 보낸 것 없음(I246)', 'SDK가 고칠 자리예요(midnight-js#1835, 열림)', ['docs/product/NEXT-FEATURES.md :: 호출할 때 검증키가 바뀌었는지 보기', 'docs/LIMITS.md :: 검증키 검사']);
later('S13', 'none', '체인 값 구독이 조용히 멈추는 것', '화면에 체인 값을 보여 주는 앱', '옛 숫자', 'SDK가 고치는 중이에요. 우리 판정은 이 구독을 안 써요', ['docs/product/NEXT-FEATURES.md :: 체인 값 구독이 조용히 멈춤']);
later('S14', 'none', '거래 내역 화면, 상태 표시 부품, 우리가 운영하는 백업 저장소', '없음', '없음', '제품의 일이 아니에요. 붙일 예시를 줘요', ['docs/product/NEXT-FEATURES.md :: 거래 내역 화면', 'docs/product/NEXT-FEATURES.md :: 우리가 운영하는 백업 저장소']);
later('S15', 'none', '설치한 꾸러미에서 `lab`의 탭·비교·고장 시험 돌리기, 브라우저 진단 묶음의 공개 입구', '우리 시험을 직접 돌리려는 개발자', '한 줄 오류로 멈춰요', '저장소를 받으면 돼요', ['L29']);
later('S17', 'none', '막힌 자리가 30분 뒤에 풀리는 드문 경우: 일지 지우기 실패, macOS·Windows에서 다시 쓰인 pid, 다른 프로세스에서 혼자 죽은 워커', '시작 길 밖에서 파일 일지를 직접 쓰는 Node 앱의 사용자', '`PendingCallError`', '30분 뒤 저절로 풀리고 잃는 것이 없어요. 시작 길은 운영 체제의 잠금이라 pid는 해당이 없고, 혼자 죽은 워커는 I428로 알아봐요(진짜 맥·Windows에서는 안 돌려 봤어요. 못 알아보는 드문 경우는 LIMITS 19)', ['L19', 'I20', 'docs/LIMITS.md :: pid가 재사용', 'docs/LIMITS.md :: 항목 지우기 자체가 실패하면']);
later('S39', 'none', '지갑이 증명하는 동안 낸 오류의 뜻(거절, 잠김, 허락 없음, 끊김)을 살리기', '증명을 지갑에 맡기는 앱(`getProvingProvider`)의 사용자', '`not-sent`', '보내지 않은 것은 맞고 잃는 것도 없어요. 원장이 오류를 글로만 넘겨서 `code`가 없어져요. 글을 읽어 뜻을 짐작하는 일은 지갑마다 말이 달라 실제 지갑으로 봐야 해요', ['I240', 'docs/fixes/g5.md :: 지갑이 증명하는 동안']);
later('S35', 'none', '넘기기 직전에 멈춘 키 교체와 결제를 이미 쓴 백업에서 빼기', '백업이 쓰인 뒤 지갑에 넘기기 전에 멈췄고, 바로 그 백업을 다른 기기에서 복구한 사람', '그 기기가 유효 시간이 끝날 때까지 키는 `authority-checking`이라고 하고, 결제는 확인하는 중이라고 해요', '잃는 것도 두 번 되는 것도 없고, 유효 시간이 지나면 풀려요. 키 교체는 이 기기의 다음 백업이 바로잡아요. 결제는 같은 거래를 다음 누름에 다시 쓰려고 일부러 남겨요. 빼려면 백업에 "안 나갔다"는 표시를 새로 실어야 하는데, 그 백업을 받은 기기가 이미 보냈을 수 있어서 표시만 믿을 수 없어요', ['I420', 'I367']);
later('S18', 'none', '`link()`가 없는 파일 시스템(FAT 등)을 `dir`로 쓰기', '그런 디스크의 Node 앱', '시작할 때 `app-config`. 까닭과 할 일을 말해요. 보낸 것 없음', '안전한 쪽으로 멈춰요. 보통 디스크로 바꾸면 돼요', ['docs/LIMITS.md :: `link()`를 못 하는 파일 시스템']);
later('S19', 'none', '보내기 전 실패의 `settled` 사건, `network` 없는 `ChainReader`의 항목', '사건을 세는 앱', '그 사건만 없어요. 뒤의 것은 `offline`으로 남아요', '안전한 쪽이고 결과는 호출이 돌려줘요', ['docs/LIMITS.md :: `settled` 사건이 없어요', 'docs/LIMITS.md :: 답에 `network`를 주지 않으면']);
later('S20', 'none', '`once()`는 한 사람이 평생 한 번이고, 계약 원장이 사람마다 32바이트씩 늘어요', '`once()`를 쓰는 계약의 사용자', '`done-elsewhere`', '일부러 정한 동작이에요. 회차마다 하려면 회차 번호를 넣어요', ['I70']);
later('S21', 'none', '오프라인에서 백업과 복구', '그런 사람', '`network-down`. 보낸 것 없음', '파일이 어느 망의 것인지 물어야 해요', ['docs/START-DETAILS.md :: 백업과 복구는 네트워크가 있어야 해요']);
later('S22', 'none', '한 번 더 멈추거나 한 번 더 말하는 자리들: 못 들은 요청을 오래 뒤에 누름, 백업 직후 잃은 기기, 일부러 똑같은 것을 한 번 더 함', '그런 사람', '이미 됐다고 말하고 멈춰요. 한 번 더 누르면 나가요', '일부러 정한 동작이에요. 안 멈추면 모르게 두 번이 돼요', ['I50', 'I162', 'I169', 'docs/LIMITS.md :: 요청의 표시는 기한 없이 남아요', 'docs/START-DETAILS.md :: 일부러 똑같은 요청을 하나 더 하려는 사람']);
later('S24', 'none', '비공개 상태를 안 준 배포에서 계약이 상태를 만드는 경우', '그런 계약의 배포자', '`app-config`. 보낸 것 없음', '저장할 이름이 없어요. 앱이 이름을 주면 돼요', ['docs/START-DETAILS.md :: 비공개 상태를 안 준 배포에서']);
later('S28', 'none', '저절로 다시 보내기', '모두', '사람이 다시 눌러요', '못 해서가 아니라 정한 거예요. 같은 거래를 이어 보내는 것은 안전하고 다시 누르면 그렇게 해요(I170). 하지만 아무도 안 볼 때 지갑 창을 띄우거나 새 거래를 만들지는 않아요', ['I170', 'docs/product/NEXT-FEATURES.md :: 저절로 다시 보내기, 백오프 재시도 도우미']);
later('S25', 'none', '배포 기록 하나가 깨져서 읽을 수 없으면 그 앱의 새 배포가 모두 막히는 것', '그런 기록이 생긴 배포자', '`unreadable`. 백업이 있으면 확인 버튼으로 새로 시작하고 백업으로 복구하라고 해요. 없으면 앱 운영자에게 알리라고 해요', '깨진 기록이 어느 계약의 것인지 알 수 없어서, 그냥 보내면 계약이 둘 생길 수 있어요. 운영자가 `cg.deployGuard`로 살펴보고 지워요. 호출의 결과와 열쇠가 바뀐 기기는 이제 사람이 넘어갈 수 있어요(I244, I245)', ['I244', 'I245', 'docs/START-DETAILS.md :: 읽을 수 없는 배포 기록이 있으면 새 배포를 막아요', 'docs/START-DETAILS.md :: 사람이 정할 결과를 대신 정하지 않아요', 'docs/LIMITS.md :: 읽을 수 없는 항목이 하나라도 있으면']);
later('S34', 'told', '이미 쓰던 앱의 데이터 옮기기: midnight-js의 저장소에 있던 비공개 상태와 서명 키, `createCallGuard`의 일지', 'midnight-js만 쓰거나 `createCallGuard`를 쓰던, 이미 사용자가 있는 앱과 그 사용자', '앱은 시작하지만 그 계약에 참여할 수 없어요. `join()`과 `joinAsNew()`가 `unreadable`과 문장을 줘요(I388). 그 계약에 쓴 것과 보낸 것이 없고 예전 판은 그대로 돼요', '그런 사용자는 0.2.0 시작 길로 그 계약을 못 써요. 개발자가 `startAsNewBeside`를 적으면 그 사람은 예전 비공개 상태와 서명 키를 이 판에서 못 쓰고, 예전 판이 보낸 것을 또 누르면 두 번 될 수 있어요. 옮기는 길(`adopt`)은 요청과 키를 잃는 자리를 여러 번 만들어서 뺐어요', ['L35', 'I388', 'I389', 'docs/START-DETAILS.md :: 옮겨 오지 않아요'], '개발자에게 START, REFERENCE의 `startAsNewBeside`'); list.at(-1)!.userApproved = true;
later('S38', 'told', '지갑 없이 쓰는 앱에서 계정 키를 잃은 사람의 백업 복구', '키를 `localStorage`에만 둔 앱의 사용자', '`backup-other-account`. 아무것도 바꾸지 않고, 백업을 만든 기기의 계정 키를 먼저 넣으라고 해요', '계정은 앱이 주는 키이고 백업에 없어요. 앱이 키를 따로 지키게 하면 돼요(START-DETAILS의 `no-wallet`). 확인만 받고 다른 키로 복구하면 `ownPublicKey()`를 쓰는 계약에서는 다른 사람이 되고, 남의 지갑 계정에 데이터를 넣는 일도 못 막아요', ['I493', 'docs/START-DETAILS.md :: 확인만 받고 새 키로 복구하는 길은']); list.at(-1)!.userApproved = false;
later('S40', 'told', '첫 지갑 계정을 영영 못 쓰게 된 사람이 그 계정으로 저장한 비공개 데이터를 다른 지갑 계정으로 이어 가기', '지갑을 잃었거나 바꾼 사용자. 앱이 사람을 자기 비밀로만 알아보고 지갑은 요금만 내는 계약에서도 그래요', '`join()`은 이 기기에 다른 계정의 것이 있다고 하고(I610), 백업은 `backup-other-account`예요. 첫 계정이 없으면 시작 길로는 되찾지 못해요. 데이터는 그대로 있어요', '데이터는 일부러 지갑 계정의 것이에요. 다른 계정에 넣으면 한 기기를 쓰는 남의 데이터가 섞이고, `ownPublicKey()`를 쓰는 계약에서는 다른 사람이 돼요. 앱이 처음부터 자기 계정 키를 주면 지갑이 바뀌어도 이어져요(START-DETAILS의 `wallet-only-pays`). 이미 지갑 계정으로 저장한 것을 그 키로 옮기는 길은 없어요', ['I493', 'I610', 'docs/START-DETAILS.md :: 첫 계정을 영영 잃으면 시작 길로는 되찾지 못해요'], '개발자에게 START와 START-DETAILS, 사람에게 `join()`의 문장'); list.at(-1)!.userApproved = false;
later('S41', 'none', 'midnight-js 2.x부터 5.x까지를 쓰는 앱', '그 판의 앱(찾아본 앱에 2.0.2, 4.1.1, 5.0.1이 있었어요)', '설치는 말없이 될 수 있고, 그대로는 쓰지 못해요', '6.0.0만 시험했어요. 앱을 6.0으로 먼저 옮겨야 해요. 4.x나 5.x에서 돌리면 어떻게 되는지는 안 봤어요', ['README.md :: 시험한 midnight-js는 6.0.0뿐이에요']);
later('P38', 'told', '세 고장이 한꺼번에 나면 두 번 보낼 수 있어요: 기기 시계가 늦고, 페이지가 처음 본 답부터 인덱서도 뒤처져 있고, 지갑이 거절이라고 했는데 사실은 보냈을 때', '시계가 늦은 기기에서, 인덱서가 뒤처진 사이에 앱을 열고 거절된 것을 다시 누른 사람', '30초 뒤에 다시 누른 것과 둘 다 들어가요. 막지 못하고, 둘 다 들어간 뒤에야 `double-landing`으로 말해요', '인덱서의 답만으로는 시계가 맞고 인덱서가 멀쩡한 것과 똑같아 보여요. 제때의 답을 한 번이라도 봤으면 막아요(I505). 지갑의 노드에 높이를 물으면 가릴 수 있는데 만들지 않았어요', ['L37', 'I505'], 'LIMITS 37'); list.at(-1)!.userApproved = false;
no('P36', 'both', '앱이 전에 쓰던 저장소를 못 알아보는 자리: 저장소의 이름을 `oldStores`에 안 적었고, 그 저장소가 열리지 않거나, `scope`를 준 `createCallGuard`의 일지뿐이거나, Node에서 `dir`과 프로그램을 켠 자리 밖에 있을 때', '저장소 이름을 스스로 정하고 `oldStores`에 안 적은 앱의 사용자', '`state-missing`. 처음 참여하면 예전 데이터를 두고 새로 시작해요. 예전 저장소는 그대로 있어요', '이름을 안 적었어도 읽을 수 있고 줄에 이 계약이 적혀 있으면 알아봐요(I388). 그 밖의 것은 어느 앱의 것인지 적혀 있지 않아서, 막으면 같은 주소의 다른 앱 때문에 아무나 막혀요', ['I388', 'I390'], 'START의 "지키지 않는 것", REFERENCE의 `oldStores`');
no('P37', 'double', '요금을 내면서 거래를 직접 보내는 서버가 틀리게 답함: 보내 놓고 거절이라고 하고 그 거래가 30초보다 늦게 들어가거나, 유효 시간을 늦춰서 보냈는데 그 답이 끊김', '그런 서버를 쓰는 앱의 사용자', '다시 누른 것과 둘 다 들어갈 수 있어요. 앞의 경우는 `double-landing`이나 두 계약의 주소로 알려요. 뒤의 경우는 말이 없어요. 키 교체는 두 번 되지 않고 키도 남아요(I531)', '요금이 붙은 거래와 늦춘 시각은 그 서버만 알아요. 거절이 참이면 바로 다시 누를 수 있어야 해요', ['L36', 'I460'], 'START-DETAILS의 "요금을 내는 서버", LIMITS 36');
later('S31', 'none', '`scope` 없이 쓰던 앱이 `scope`를 주기 시작할 때 전의 항목을 저절로 옮기기', '`createCallGuard`를 직접 쓰는 앱(시작 길은 늘 `scope`를 줘요)', '`foreign` 또는 새 호출이 막혀요. 전의 설정으로 `reconcile()`하면 풀려요', '어느 계정의 것인지 적혀 있지 않아요. 잘못 옮기면 다른 계정에 써요', ['L14', 'I27', 'I29']);
later('S29', 'none', '사람이 정한 암호로 기기의 데이터를 잠그기', '다른 사람과 기기를 함께 쓰는 사람', '없음. 데이터는 암호화돼 있지만 열쇠도 그 브라우저에 있어서, 같은 브라우저 프로필을 여는 사람은 쓸 수 있어요', '암호를 잊으면 데이터도 잃어요. 그래서 묻는 때, 잊었을 때의 길, 백업과의 관계를 함께 정해야 해요', ['L25']);
later('S26', 'none', '일지가 꼭 필요한 앱이 얼마나 되는지(조사한 26개 중 6개)', '넣을지 고르는 개발자', '없음', '제품의 범위 이야기예요. WHEN-NOT이 언제 필요 없는지 말해요', ['L9', 'docs/WHEN-NOT.md :: 이 부품이 해결하지 않는 것']);
later('S27', 'none', 'audit이 놓치는 모양과 잘못 짚는 곳', 'audit을 돌리는 개발자', '빠졌거나 군더더기인 줄', '글자만 읽는 점검이라 다 잡을 수 없어요. 규칙마다 잘못 짚는 예를 적었고, 확인할 곳이라고만 말해요', ['audit/RULES.md :: 거짓 양성 예', 'docs/gate3/ACCEPTANCE-RC3.md :: audit example-bboard 오탐']);

export const ITEMS: readonly Item[] = list;
/** `limit` of a cell of docs/status/cells.json -> the items that answer for it. */
export const LIMIT_OF: Record<string, string[]> = { 24: ['P5'], 30: ['P2'], 'REFERENCE I28': ['P15'] };

const advice = text('start/advice.ts')!, sentence = (c: string) => new RegExp(`\\n  '?${c}'?: \\{\\s*ko: (['"\`])((?:\\\\.|(?!\\1)[\\s\\S])*)\\1`).exec(advice)?.[2].replaceAll("\\'", "'");
const codesOf = (it: Item) => [...it.sees.matchAll(/`([a-z]+(?:-[a-z]+)*)`/g)].map((m) => m[1]).filter((c) => !['conflict', 'foreign', 'offline'].includes(c));
/** What in the list does not hold together. */
export function faults(items: readonly Item[] = ITEMS): string[] {
  const out: string[] = [], limits = text('docs/LIMITS.md')!, inv = text('docs/INVARIANTS.md')!, vault = text('vault/README.md')!, seen = new Set<string>(), roots = new Set(ROOTS.map((r) => r.id));
  for (const it of items) {
    if (seen.has(it.id)) out.push(`${it.id} twice`); seen.add(it.id);
    if (it.cls === 'later' && it.risk !== 'none' && !(it.risk === 'told' && it.userApproved !== undefined)) out.push(`${it.id}: "${CLASS.later}" for something that can be lost or done twice`);
    if (it.userApproved !== undefined && !(it.cls === 'later' && it.risk === 'told')) out.push(`${it.id}: userApproved is only for "${CLASS.later}" of what can happen and is told`);
    if (it.cls === 'no' && ['loss', 'double', 'both'].includes(it.risk) && !it.told) out.push(`${it.id}: nothing says where the person is told`);
    for (const q of it.sees.match(/"[^"]+"/g) ?? []) out.push(`${it.id}: sees quotes ${q}: write the advice code`);
    for (const c of codesOf(it)) if (!sentence(c)) out.push(`${it.id}: no advice code ${c}`);
    if (it.cls === 'measure' && !it.by?.length) out.push(`${it.id}: nothing says which run measures it`);
    if (!it.src.length) out.push(`${it.id}: no source`);
    for (const s of it.src) {
      const [f, what] = s.split(' :: '), n = /^([LIVR])(\d+)$/.exec(s);
      const ok = n ? (n[1] === 'L' ? new RegExp(`^${n[2]}\\. `, 'm').test(limits) : n[1] === 'V' ? new RegExp(`^${n[2]}\\. `, 'm').test(vault) : n[1] === 'R' ? roots.has(s) : new RegExp(`\\bI${n[2]}\\b`).test(inv)) : !!what && !!text(f)?.includes(what);
      if (!ok) out.push(`${it.id}: no such source: ${s}`);
    }
  }
  const all = new Set(items.flatMap((i) => i.src));
  for (const m of limits.matchAll(/^(\d+)\. (.*)$/gm)) if (!m[2].includes('**[고쳤어요]**') && !all.has(`L${m[1]}`)) out.push(`LIMITS ${m[1]} is on no item`);
  for (const r of roots) if (!all.has(r)) out.push(`${r} is on no item`);
  for (const [l, ids] of Object.entries(LIMIT_OF)) for (const id of ids) if (!seen.has(id)) out.push(`LIMIT_OF ${l}: no ${id}`);
  return out;
}
const src = (s: string) => { const [f, what] = s.split(' :: '), n = /^([LIVR])(\d+)$/.exec(s); return n ? ({ L: `[한계 ${n[2]}](LIMITS.md)`, I: `[I${n[2]}](INVARIANTS.md)`, V: `vault/README ${n[2]}`, R: `[상황표](SITUATIONS.md) R${n[2]}` } as Record<string, string>)[n[1]] : f === 'docs/status/table.ts' ? '[상황표](SITUATIONS.md)' : f.startsWith('docs/') ? `[${f.slice(5).replace(/\.md$/, '')}](${f.slice(5)}) "${what.replaceAll('*', '').replaceAll('`', '').slice(0, 28)}…"` : `\`${f}\``; };
export function page(): string {
  const n = (c: Cls) => ITEMS.filter((i) => i.cls === c).length, bad = (c: Cls) => ITEMS.filter((i) => i.cls === c && ['loss', 'double', 'both'].includes(i.risk)).length, esc = (s: string) => s.replaceAll('|', '\\|');
  const out = ['# 안 한 것 (완료 기준 14)', '', '> 이 문서는 `docs/status/not-done.ts`에서 만들어요. 손으로 고치지 마세요: `node docs/status/make.ts`', '',
    '문서, 검토 기록, 코드가 "안 함", "안 만듦", "안 잼", "다음 판", "일부러 정한 동작", "확인 안 한 전제"라고 적은 것을 한 곳에 모았어요. 같은 것은 합쳤어요.', '',
    '**갈래는 아직 제안이에요.** 만든 쪽이 적었고, "원리로 안 됨"은 다른 쪽이 하나씩 반박해 봐야 하고, "이번 판에 안 넣음"은 사용자의 승인이 있어야 해요. 승인받지 못한 것은 고칠 것이에요. 상태를 잃거나 모르게 두 번 될 수 있는 것은 "이번 판에 안 넣음"일 수 없어요. 될 수 있지만 말해 주는 것은 사용자가 그것을 따로 정해야만 돼요(`userApproved`). 기계가 검사해요.', '',
    '| 갈래(제안) | 개수 | 그중 잃거나 모르게 두 번 될 수 있는 것 |', '|--|--|--|', ...(['fix', 'measure', 'no', 'later'] as Cls[]).map((c) => `| ${CLASS[c]} | ${n(c)} | ${bad(c)} |`), `| 모두 | ${ITEMS.length} | ${(['fix', 'measure', 'no', 'later'] as Cls[]).reduce((a, c) => a + bad(c), 0)} |`];
  const why: Record<Cls, string> = { fix: '어떻게', measure: '지금까지, 재는 곳', no: '왜 안 되나', later: '왜 안 넣나' };
  const intro: Record<Cls, string> = { fix: '심한 것부터예요.', measure: '줄마다 어느 기준의 측정이 재는지 적었어요. 그 기록이 차면 `npm run done`이 잰 것으로 세요. 재서 틀린 것이 나오면 고칠 것이 돼요.', no: '앱 쪽에서는 막을 길이 없다고 보는 것이에요. 잃거나 모르게 두 번 될 수 있으면 미리 말하는 자리를 적었어요.', later: '**사용자 승인을 받을 목록이에요.** 상황표의 "안 지킴"과 함께 한 번에 올려요.' };
  for (const c of ['fix', 'measure', 'no', 'later'] as Cls[]) {
    out.push('', `## ${CLASS[c]} (${n(c)})`, '', intro[c], '', `| # | 무엇 | 누가 | 보이는 것 | 잃음·두 번 | ${why[c]} | 나온 곳 |`, '|--|--|--|--|--|--|--|');
    for (const i of ITEMS.filter((x) => x.cls === c)) out.push(`| ${i.id} | ${esc(i.what)} | ${esc(i.who)} | ${esc(i.sees)} | ${RISK[i.risk]}${i.userApproved === undefined ? '' : i.userApproved ? '. 사용자가 정함' : '. **사용자가 아직 정하지 않음**'} | ${esc(i.why)}${i.by ? `. 재는 곳: ${i.by.map((b) => `${b.split(':')[0]}번 ${b.slice(b.indexOf(':') + 1)}`).join(', ')}` : ''}${i.told ? `. 미리 말하는 곳: ${esc(i.told)}` : ''} | ${i.src.map(src).filter((s, k, a) => a.indexOf(s) === k).map(esc).join(', ')} |`);
  }
  out.push('', '## 권고 코드의 문장', '', '| 코드 | 사람이 보는 문장 |', '|--|--|', ...[...new Set(ITEMS.flatMap(codesOf))].sort().map((c) => `| \`${c}\` | ${esc(sentence(c) ?? '')} |`));
  return `${out.join('\n')}\n`;
}
