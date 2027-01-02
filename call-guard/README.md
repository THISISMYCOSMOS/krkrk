# call-guard (0.2.2)

> English: [README.en.md](README.en.md)

midnight-js 6용 부품이에요. Midnight 앱에서 계약 호출이 도중에 끊기면, 앱을 다시 열 때 체인에 물어보고 들어간 결과를 기기에 저장해요. 바로 알 수 없으면 기다리고, 드물게는 사람이 정해야 해요. **공식 안내대로만 만든 앱**에 붙여요. 시작하는 함수는 하나이고, 백업과 복구 버튼 같은 화면 몇 가지는 앱이 만들어요. 우리 말고 다른 팀의 앱에 붙인 기록은 아직 없어요.

**무엇이 잘못되나요.** 거래를 보낸 뒤 탭을 닫거나, 새로 고치거나, 앱이 죽거나, 연결이 끊기면 오류 없이 두 가지가 생길 수 있어요.

- **상태를 잃어요.** 거래는 체인에 들어갔는데 기기에는 옛 비공개 상태(이 기기에만 있는 앱의 비밀 값)가 남아요. 그 뒤의 호출은 계속 실패할 수 있어요. 투표 앱이라면 표를 공개하지 못해요.
- **같은 일이 두 번 들어가요.** 결과를 못 본 사람이 버튼을 다시 눌러서 생겨요.

**무엇을 해 주나요.** 보내기 전에 새 상태를 암호화해 기기에 적어 두고(이 기록을 "일지"라고 불러요), 끊긴 뒤 다시 열면 체인에 물어 저장하거나 버려요. 아직 알 수 없으면 기다리고, 드물게는 사람이 정할 때까지 멈춰요. 이 기기에서 같은 요청을 모르고 또 보내려 하면 한 번 멈추고 말해요. 못 알아보는 경우도 있어요([같은 요청 알아보기](#지키지-않는-것)).

**이 판은 아직 안 쟀어요.** 0.2.2는 0.2.1을 재면서 찾은 결함을 고친 판이에요. 이 글의 시험 숫자는 모두 0.2.1이나 그 앞 판의 것이에요.

**어디까지 믿어도 되나요.** 목표는 "직접 짜지 않고, 잘 짠 직접 구현과 같은 만큼 지킨다"예요. 0.2.1도 이 시험의 줄 둘을 못 넘어서 **불합격 그대로**예요([결과](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT-0.2.1.md)). 하나는 기기에만 있던 상태를 백업 없이 새 기기에서 찾는 경우이고, 고칠 수 없어요. 다른 하나는 다음 요청까지의 시간 한 칸이에요. 실제 앱 네 개에 0.2.1을 끼우고 로컬 체인에서 일부러 끊은 240회 중 틀린 것은 0회예요. 같은 앱을 그대로 쓴 60회에서는 36회였어요. 0.2.0은 1회가 두 번 들어갔고, 고친 뒤 같은 계획으로 다시 쟀어요([결과](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/E1-RESULT.md)). 먼저 잰 "더 잘 지키나" 시험도 **불합격**이었어요. 끊김 이야기 없이 과제만 준 AI 개발자의 앱 8개는 **상태를 하나도 잃지 않았어요**. 실제 Lace 지갑은 로컬 devnet에서만 붙여 봤어요. 자세히: [확인한 것](#확인한-것과-아직-아닌-것)

**무엇을 지키지 않나요.** 다른 기기, 지운 브라우저 데이터, 앱이 저장된 상태를 스스로 덮어쓰는 것은 못 막아요. 자세히: [지키지 않는 것](#지키지-않는-것)

**시작하기:** [설치](#설치) → [docs/START.md](docs/START.md) (코드 30줄). 거기 적힌 화면 부품(코드 상자, 복구 칸, 버튼 몇 개)은 앱이 따로 만들어요

## 설치

아직 npm에 없어요. 저장소에서 꾸러미 파일(tgz)을 만들어 설치해요.

```sh
cp -r krkrk/call-guard /tmp/call-guard-build   # 저장소 안의 이 폴더를 복사(저장소를 깨끗하게 두려고)
cd /tmp/call-guard-build
npm install                                    # 빌드 도구 설치
npm pack --pack-destination /tmp               # /tmp/proof-kit-call-guard-0.2.2.tgz 가 생겨요
cd <내 DApp 폴더>
npm install /tmp/proof-kit-call-guard-0.2.2.tgz @midnightntwrk/midnight-js-level-private-state-provider@~6.0.0
```

- Node 22.18 이상이 필요해요.
- 웹 페이지와 Node에서만 돌아요. 웹 페이지가 아닌 휴대폰·컴퓨터 앱(Kotlin, Swift 등)에서는 쓸 수 없어요.
- `@midnightntwrk/midnight-js-contracts` ~6.0.0, `@midnightntwrk/midnight-js-protocol` ~6.0.0, `@midnightntwrk/midnight-js-types` ~6.0.0, `@midnightntwrk/ledger-v9` ~1.0.2도 써요. 앱에 이미 있으면 그것을 쓰고, 없으면 npm 7 이상이 자동으로 깔아요. `overrides`로 원장을 1.0.0이나 1.0.1에 묶어 둔 앱은 1.0.2로 올리세요: 더 낮은 판으로는 시험하지 않았어요.
- 마지막 줄의 `…level-private-state-provider`는 공식 비공개 상태 저장소예요. 아래 시작 길이 이것을 감싸서 써요.
- 시험한 midnight-js는 6.0.0뿐이에요. 그래서 6.0.x만 깔리게 했어요. 앱이 6.1 이상을 쓰면 npm이 맞지 않는다고 멈춰요. **midnight-js 2.x부터 5.x까지는 안 돼요. 4.x와 5.x를 쓰는 앱에는 npm이 말없이 깔아요**(꾸러미 이름이 `@midnight-ntwrk/…`로 달라서 두 SDK가 나란히 깔려요. 4.1.1에서 봤고, 5.x는 이름이 같은 것만 확인했어요). 그대로는 못 쓰니 앱을 6.0으로 먼저 옮기세요.
- `level`, `memory-level`, `superjson`은 위의 `npm install`이 함께 깔아요. tgz를 손으로 풀어 넣으면 빠져서 빌드가 멈춰요.
- 파일 이름은 `proof-kit-call-guard`지만 import 이름은 `@proof-kit/call-guard`예요.

## 붙이기

브라우저 앱이면 시작 길(`@proof-kit/call-guard/start`)을 쓰세요. 저장소, 비밀번호, 일지는 알아서 골라 둬요. 앱이 정할 것은 백업을 둘 곳, `ttlSeconds`, `balanceTx`를 `onlyBalances`로 감쌀지예요([START](docs/START.md)). **이 판이 아직 맞지 않는 앱이 둘 있어요:**

- 비공개 데이터를 여는 **암호 화면이 있는 앱**: 시작 길에는 암호를 받는 자리가 없어요([무엇이 달라지는지](docs/START-DETAILS.md#암호-화면이-있던-앱)).
- **예전 비공개 데이터가 있는 사용자가 이미 있는 앱**: 그 데이터를 옮겨 오지 못해요([자세히](docs/START-DETAILS.md#이미-쓰던-앱에-넣을-때)).

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';

let sending = false;
const cg = await startCallGuard({ providers, wallet, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, // 끊긴 요청을 정리해요
  onBackupNeeded: (need) => show(need.advice.text, onBackupButton), // 백업이 없으면 첫 요청을 보내지 않고 이 문장이 와요
  onChange: (rs) => { for (const r of rs) if (r.advice.kind === 'show') show(r.advice.text, r.acknowledge); // 기다리던 요청의 결과, 또는 "아직 안 보냈어요"
    sendButton.disabled = sending || rs.some((r) => r.advice.kind === 'auto'); } });
for (const r of cg.recovered) show(r.advice.text, r.acknowledge);                              // 지난번에 끊긴 요청의 소식
const spec = { contractAddress, privateStateId: 'voter', compiledContract };
let voting = await cg.join(spec);                       // 저장된 상태를 열기만 해요
if (!voting.ok) show(voting.advice.text);               // 예: 이 기기에 비공개 데이터가 없어요
while (!voting.ok && voting.advice.kind === 'auto') {   // 연결이 없어서 못 붙었어요: 5초마다 다시 해요
  await new Promise((r) => setTimeout(r, 5_000)); voting = await cg.join(spec);
  if (!voting.ok && voting.advice.kind !== 'auto') show(voting.advice.text);
}
if (voting.ok) {
  sending = sendButton.disabled = true; show('보내는 중이에요.');
  const r = await voting.contract.callTx.vote(choice);  // submitCallTx 대신. 실패는 r.ok가 false인 결과로 와요
  sending = false; sendButton.disabled = !r.ok && r.advice.kind === 'auto'; // 확인 중이면 onChange가 다시 켜요
  show(r.ok ? '반영됐어요.' : r.advice.text);           // 실패마다 사람에게 보일 문장 하나
  if (r.ok && r.earlier) show(r.earlier.advice.text);   // 앞서 누른 요청이 어떻게 됐는지
}
async function onBackupButton() { const b = await cg.setUpBackup({ showCode, ask, saveFile }); show(b.advice.text); } // 백업할 곳을 정하고 복구 코드를 보여 줘요
```

- `providers`는 앱이 이미 만드는 midnight-js providers 그대로예요. `show`, `sendButton`, `choice`는 앱 코드이고, `showCode`, `ask`, `saveFile`은 [START](docs/START.md)에 그대로 쓸 수 있는 것이 있어요. `show`에 둘째 값이 오면 문장 옆에 "확인" 버튼을 두고 누를 때 불러 주세요. 그래야 다음에 열 때 같은 소식이 또 나오지 않아요.
- 실패하면 `advice`가 하나 있어요. 사람에게 보일 문장이거나, 앱이 알아서 체인을 다시 보면 되는 일이에요. 보통은 사람이 고를 것이 없어요. 저장된 값이 그사이 바뀌었을 때, 두 기기의 데이터가 갈라졌을 때, 백업 저장소가 오래 답하지 않을 때는 사람이 정해요.
- `sendAgain`이 거짓이면 같은 요청을 다시 보내지 마세요. 참이면 이 기기에서 다시 눌러도 돼요. 그래도 드물게 둘 다 들어갈 수 있어요: 지갑이 거절했다던 거래가 뒤늦게 들어간 때예요(한계 24).
- `already-done`은 앞서 누른 요청이 이미 들어갔다는 뜻이에요. 이번 것은 보내지 않았어요. 하나 더 원하면 한 번 더 눌러요.

시작 실패 처리와 "처음 참여" 버튼까지 든 전체 코드는 [docs/START.md](docs/START.md)에 있어요.

다르게 붙이고 싶다면:

- **한 거래에 여러 호출, 다른 사람에게 비공개 코인, 배포, 키 교체.** 모두 시작 길에 있어요: [docs/START-DETAILS.md](docs/START-DETAILS.md)
- **지갑 없이 먼저 보기.** 파일 하나로 끊김과 복구를 볼 수 있어요: [docs/TRY.md](docs/TRY.md)
- **Node 앱(서버, 스크립트, CI).** 같은 시작 길을 폴더 하나로 써요: [docs/START-NODE.md](docs/START-NODE.md)
- **저장소를 직접 고르고 싶을 때.** 조각인 `createCallGuard`를 써요: [docs/REFERENCE.md](docs/REFERENCE.md#node)

## 지키지 않는 것

붙이기 전에 꼭 읽어 주세요. 번호 있는 전체 목록은 [docs/LIMITS.md](docs/LIMITS.md)예요.

**이 기기 밖의 일**
- 다른 기기에서 바꾼 상태는 몰라요. 앱에 `backupStore`가 있으면 다른 기기가 이어 쓰는 것을 저장소에 닿은 뒤에 알아채고, 그 뒤로는 보내지 않아요. 그 전에는 모르고 보낼 수 있어요(한계 5, 34). 같은 요청을 다른 기기에서 또 누르면 둘 다 들어갈 수 있어요(한계 30).
- 브라우저 데이터를 지우면 비공개 상태와 일지가 함께 사라져요. 시크릿 창은 닫을 때 지워지고, Safari는 오래 안 쓴 사이트의 저장소를 지울 수 있어요.

**같은 요청 알아보기**
- 이 기기, 이 일지, 같은 인자일 때만 알아봐요. 누를 때마다 임의 수나 시각을 새로 넣으면 다른 요청으로 보여요(한계 30). 거꾸로, 인자가 아니라 witness로 들어가는 값은 비교하지 않아요. 그 값만 바꿔 누르면 같은 요청으로 봐요([`requestId`에 넣을 것](docs/START-DETAILS.md#요청의-이름-requestid)).
- 지갑이 "거절"이라고 답했는데 그 거래가 30초 넘게 지나 들어가면, 그사이 새로 만든 거래와 둘 다 들어갈 수 있어요(같은 기기에서 같은 요청을 다시 누른 것은 대개 같은 거래라 한 번이에요). 그때는 알려 줘요(한계 24).
- 두 번 하면 안 되는 일은 계약에서도 막아 주세요.

**앱이 하는 일**
- 저장된 상태를 앱이 읽은 뒤 틀린 값으로 덮어쓰면 막지 못해요(한계 27). 읽지 않고 덮어쓰는 것은 시작 길에서 거부해요. 처음 만드는 값은 `joinAsNew()`로 쓰세요. 이미 있으면 거부해요.
- 저장한 뒤의 화면 갱신이나 알림은 다시 해 주지 않아요.
- 계약 배포 도중의 끊김은 시작 길의 `cg.deploy`로 배포할 때만 지켜요.

**비밀번호**
- 브라우저의 시작 길은 저장소 비밀번호를 이 기기에 평문으로 둬요. 이 기기를 쓰는 다른 사람이나 같은 사이트의 코드에게는 보호가 없어요(한계 23).

**기다림**
- 호출은 거래가 체인에 들어가고 저장된 뒤에 끝나요. 걸린 시간을 잰 것은 [EVIDENCE](docs/EVIDENCE.md)에 있어요.
- 증명 서버나 지갑이 1분 넘게 답하지 않으면 아직 안 보냈다고 알리고, 사람이 그만둘 수 있어요. 그만둔 요청은 보내지 않아요. 요금을 내는 서버가 보내기까지 하는 앱은 서버에 맡긴 뒤로는 그만둘 수 없어요. 저절로 끊지는 않아요(버튼 한 줄: [START](docs/START.md), 한계 12).
- 보낸 결과를 모르는 동안 같은 상태의 다음 요청은 기다려요. 거래의 유효 시간(시작 길 기본 10분)에 2분을 더한 만큼, 약 12분이에요. 체인 시각으로 재서 수십 초 더 걸릴 수 있어요. 체인에 연결이 안 되면 연결될 때까지예요.
- 드물게 앱이 정할 수 없는 경우가 있어요. 거래가 일부만 들어갔거나, 그사이 저장된 값이 바뀐 때예요. 아무것도 지우지 않고 멈추고, 사람이 정할 때까지(시작 길은 문장 옆 "확인", 그 밖에는 앱 운영자) 그 상태의 다음 요청도 멈춰요([정하는 법](docs/REFERENCE.md#사건과-나머지-api)).

### 백업

<!-- BACKUP-START-PATH: 시작 길에 백업이 들어오면 표시 사이의 글을 바꿔요. README.en.md의 같은 표시, docs/START.md "지키지 않는 것" 2도 함께. -->
시작 길에서는 **백업이 준비된 뒤에 첫 요청이 나가요.** 사람이 한 번 버튼을 누르고 복구 코드를 적으면 돼요. 앱의 저장소나 고른 폴더면 그 뒤로 요청을 지갑에 넘기기 전에 백업에 먼저 담아요. 저장소가 멈춰 `behind`로 나간 요청과 "백업 없이 계속"을 고른 동안의 요청은 빼고요. 손으로 받는 파일이면 배포와 결제(`cg.transfer`) 같은 것만 그렇고, 보통 호출이 바꾼 것은 새 파일을 받아야 담겨요. 그 전에 기기를 잃으면 그만큼 잃어요. 백업은 앱이 준 저장소, 사람이 고른 폴더, 내려받은 파일 가운데 하나에 가고, 어디에 있든 암호화돼서 복구 코드가 있어야 열려요. call-guard가 스스로 어디로 올리지는 않아요.

- **되살릴 수 없는 것:** 백업한 적 없는 것, 그리고 백업에 담기지 못한 채 나간 것. 사람이 내려받은 파일이면 그 뒤에 바뀐 것, 저장소가 멈췄으면 `behind`로 나간 요청이에요.
- **끝난 요청을 알아보는 것은 브라우저에서만이에요.** "이미 했음"은 앱의 `localStorage`보다 체인이나 비공개 상태에서 읽으세요(한계 41).
- **전처럼 알리기만 하려면** `backup: 'remind'`를 적어요. 둘 다 안 적으면 시작하지 않고 `app-config`로 말해요.
- 백업 먼저는 가짜 체인에서 Chromium과 Firefox로 시험했어요. 실제 Lace 지갑과 로컬 devnet으로 새 기기에서 복구한 5번은 모두 되찾았어요([자세히](docs/START.md#백업)).
<!-- /BACKUP-START-PATH -->

## 확인한 것과 아직 아닌 것

모든 시험은 일부러 끊은 것이에요. 사람이 실제로 상태를 잃은 기록은 0건이고, 얼마나 자주 생기는지는 몰라요. 지갑이 답하지 않은 기록은 메인넷에 있어요(운영자 한 곳, 77회, 모두 안 들어감; 한계 1).

**우리에게 불리한 결과**

| 무엇을 봤나 | 결과 |
|---|---|
| 공식 기능만으로 가장 잘 짠 구현보다 나은가 (0.1.1-rc2) | **불합격.** 나은 경우 0개(합격선 3개). 못한 경우는 8개: 사람이 나서야 한 것 1개(가짜 체인), 다음 호출까지 더 오래 걸린 것 7개(로컬 체인) ([결과](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)) |
| 평범한 과제만 받은 AI 개발자의 앱 8개 | 끊겼는데 거래가 들어간 60회에서 **상태를 잃은 앱 0개**, 한 번씩 두 번 들어간 앱 2개. 원자료는 저장소 밖에 있고, 여기에는 합친 수만 있어요([기록](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/CRITERIA-V5-PROPOSAL.md)). 8개 모두 midnight-js 저장소를 쓰지 않아서, 그것을 쓰는 앱은 어떨지 몰라요. 사람 개발자는 재지 않았어요 |
| 독립 합격 시험 2회차 (rc3 후보) | **전체로는 통과하지 못했어요.** 앱이 저장된 상태를 덮어쓰는 장면에서 10번 중 10번 잃었고(한계 27), 답 없는 지갑에서 멈췄어요. 멈춤은 그 뒤 고쳤지만 고친 쪽만 확인했어요 ([결과](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md)) |

**확인한 것**

| 무엇을 봤나 | 결과 |
|---|---|
| 일부러 끊으면 문제가 생기나 (call-guard 없이, 공개 앱 4개, 로컬 체인) | 앱 그대로 끊은 240회 중 126회가 잘못됐어요. 그중 102회에는 두 번 들어간 것이 있었어요. 결과가 안 보이면 곧 다시 누르는 사람을 흉내 낸 프로그램이 눌렀어요. 실제 사람에게 얼마나 생기는지는 말해 주지 않아요. 102는 합친 수만 남아 있어요([기록](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/COMPLETION-CRITERIA-V2.md)) |
| 실제 앱 네 개에 끼우고 일부러 끊음 (0.2.1, 로컬 체인) | 240회 중 틀림 0회. 그대로 쓴 60회는 36회 틀림. 0.2.0은 1회가 두 번 들어갔고, 그것을 고친 뒤 같은 계획으로 다시 쟀어요. 끼운 사람은 AI 개발자예요 |
| 실제 Lace 2.5.3 (0.2.1, 로컬 체인) | 끊고 다시 여는 여덟 장면 40회에서 잃음·두 번 들어감·말 없이 멈춤 0. 두 탭에서 겹쳐 누르는 시험은 통과하지 못했어요(한계 42) |
| 시작 길, 로컬 체인, Node (rc3 후보) | 같은 합격 시험에서 끊긴 5회 중 5회를 저장했어요 |
| 새로 고친 뒤 같은 요청, 잠긴 지갑 (rc3 후보, 로컬 체인, Node, 시험용 지갑) | 35회 모두 뜻하지 않게 두 번 들어간 것 0. 고친 쪽이 돌렸어요 |
| 공개 시험망 Preview (0.1.0-rc4, 시작 길 이전) | 끊긴 12회 중 저장 10, 버림 2(거래가 안 들어감). 잘못 저장한 것 0 |

**아직 안 한 것**

- "잘 짠 직접 구현과 같은 만큼 지킨다"는 아직 못 보였어요(위의 시험이 불합격). "직접 짠 것보다 더 지킨다"는 주장하지 않아요.
- 실제 Lace 지갑을 Preview나 mainnet에서 돌리기(한계 2. 로컬 devnet에서는 돌렸어요). Safari. Firefox와 WebKitGTK는 가짜 체인으로 몇 장면만 돌렸어요([EVIDENCE](docs/EVIDENCE.md)).
- 사람이 실제로 쓴 기록.

모든 표, 기록 파일, 다시 돌리는 법, 주장하지 않는 것: [docs/EVIDENCE.md](docs/EVIDENCE.md)

## 필요 없는 경우

- **비공개 상태를 다시 계산할 수 있는 앱.** 주 비밀과 체인의 공개 값으로 만들 수 있으면 그렇게 하세요. 그쪽이 더 나아요.
- **상태가 체인에 다 있고, 같은 요청이 두 번 들어가도 괜찮은 앱.** 잃을 것도, 겹칠 것도 없어요.
- **공식 SDK가 이 기능을 넣으면** 그것을 쓰세요. midnight-js [#807](https://github.com/midnightntwrk/midnight-js/issues/807)이 같은 문제를 다루고 있어요.

빠르게 판단하는 질문: [docs/WHEN-NOT.md](docs/WHEN-NOT.md)

## 더 읽을 것

| 문서 | 언제 |
|---|---|
| [docs/START.md](docs/START.md) | 시작 길을 붙일 때. 전체 코드, 대신 정한 것, 지키는 것과 아닌 것 |
| [docs/TRY.md](docs/TRY.md) | 지갑·증명 서버 없이 먼저 돌려 볼 때 |
| [docs/REFERENCE.md](docs/REFERENCE.md) | API, 결과 9가지, 권고 코드 표, 앱을 올릴 때, 계정이 여럿일 때 |
| [docs/LIMITS.md](docs/LIMITS.md) | 번호 있는 한계 전부 |
| [docs/EVIDENCE.md](docs/EVIDENCE.md) | 시험 결과와 비교, 주장하지 않는 것 |
| [docs/TOOLS.md](docs/TOOLS.md) | 저장소(vault), 백업(portable), 진단(doctor), 소스 점검(audit), 손실 시험기(lab) |
| [DESIGN.md](DESIGN.md), [docs/INVARIANTS.md](docs/INVARIANTS.md) | 설계와 지키는 규칙 |
| [docs/CHANGES.md](docs/CHANGES.md) | 바뀐 것 |

문제가 생기면 앱 폴더에서 진단을 돌려 보세요. 읽기만 해요: `CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <일지 폴더>` (Node에서 파일 일지를 쓸 때). `startCallGuardNode`를 쓰면 일지 폴더는 `<dir>/<name>-call-guard@<망 이름>/journal`이에요(배포는 그 옆의 `deploys`, 이체는 `payments`)
