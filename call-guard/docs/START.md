# call-guard 시작하기: 고를 것 없는 기본 길

> English: [START.en.md](START.en.md)

공식 안내대로 만든 Midnight 브라우저 DApp에 붙이는 길이에요. 일지·잠금·복구·"비밀이 없을 때 새로 만들지 않기"·"같은 요청을 모르고 두 번 보내지 않기"를 직접 짜지 않고, 함수 하나로 붙여요.

**이 길이 노리는 것:** 직접 짜지 않고도, 잘 짠 직접 구현과 **같은 만큼** 지키는 것이에요. "더 잘 지킨다"는 말이 아니에요. 그리고 "같은 만큼"도 **아직 재지 않았어요**(측정 예정). 지금 있는 근거는 아래 "시험"에 적은 가짜 체인 시험뿐이에요.

## 코드 (20줄)

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';

const cg = await startCallGuard({ providers, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL })
  .catch((e) => { show(e.advice?.text ?? String(e)); throw e; }); // 시작 못 함: 예: 지갑이 잠김
for (const r of cg.recovered) show(r.advice.text);          // 지난번에 끊긴 요청이 있었으면 문장 하나씩
const spec = { contractAddress, privateStateId: 'voter', compiledContract };
let voting = await cg.join(spec);                           // 이 기기에 저장된 비공개 상태로 붙음
if (!voting.ok) show(voting.advice.text);                   // 예: "이 기기에는 … 비공개 데이터가 없어요"

async function onNewParticipantButton() {                   // 사람이 "처음 참여"를 눌렀을 때만
  voting = await cg.joinAsNew(spec, freshPrivateState());
}

async function vote(choice: number) {
  if (!voting.ok) return;
  const r = await voting.contract.callTx.vote(choice);      // submitCallTx 대신. 던지지 않아요
  if (r.ok) return r.result;                                // 체인에 들어갔고 저장까지 끝남
  show(r.advice.text);                                      // 결과마다 기본 권고 하나
  sendButton.disabled = !r.sendAgain && r.status !== 'already-done'; // 다시 보내도 될 때만 켬. already-done: 하나 더 하려면 다시 누름
}
```

- `providers`는 DApp이 이미 만드는 midnight-js providers 그대로예요(`walletProvider`, `midnightProvider`, `proofProvider`, `zkConfigProvider`, `publicDataProvider`, `config`). `privateStateProvider`는 call-guard의 저장소(vault)로 바뀌어요. 다른 일(배포 등)에는 `cg.providers`를 써요.
- `INDEXER_GRAPHQL_URL`은 `indexerPublicDataProvider`에 주는 http 주소(인덱서 GraphQL v4)예요.
- `show`, `freshPrivateState`, `sendButton`은 앱 코드예요.
- 결과는 둘 중 하나예요. `ok: true`면 끝. `ok: false`면 `advice`가 꼭 하나 있어요.
  - `advice.kind === 'show'`: 사람에게 보일 문장 하나(`advice.text`).
  - `advice.kind === 'auto'`: 앱이 묻지 않고 해도 되는 일(`advice.run()`: 체인을 다시 봄). 시작 길이 켠 감시(`watch`)가 이미 같은 일을 하니 안 불러도 돼요. `text`는 그동안 보일 문장이에요.
  - `sendAgain`: 같은 요청을 다시 보내도 되는지. 아무것도 안 보냈거나(`not-sent`) 체인이 "이제 못 들어간다"를 보였을 때(`did-not-land`), 그리고 지갑이 거절했을 때(`wallet-refused`)만 참이에요. `wallet-refused`의 참은 **이 시작 길의 `callTx`로 다시 보낼 때만** 맞아요. 같은 일지를 쓰는 같은 guard가 보내기 전에 거절된 요청을 먼저 체인에 묻고, 들어갔으면 보내지 않아요(`refused-landed`). `already-done`은 거짓이에요: 이미 반영됐으니 앱이 스스로 다시 보내면 안 돼요. 하지만 사람이 하나 더 원할 수 있으니 버튼은 켜 둬요(위 코드의 마지막 줄).
  - `status`(실패 때): `not-sent`, `refused`(지갑이 거절함), `already-done`(앞 요청이 이미 반영돼 있었고 아무도 그 말을 못 들었음: 끊긴 **같은 요청**, 또는 지갑이 거절됐다던 것. 이번 것은 안 보냄), `waiting`, `did-not-land`, `needs-person`, `stopped`, `unknown`.
  - `earlier`(있을 때만): 이번 누름이 같은 비공개 상태에서 아직 열려 있던 **앞 요청**을 만났고, 그것이 어떻게 됐는지(`Recovery` 하나). `ok: true`이고 `earlier.advice.code === 'saved'`면 앞 요청과 이번 요청이 **둘 다** 들어간 것이에요(이 길에서는 서로 다른 요청일 때만 그래요. 같은 요청이면 이번 것을 한 번 멈춰요). 위 20줄에 `if (r.earlier) show(r.earlier.advice.text);` 한 줄을 더하면 보여요.
- **시작을 못 하면** `startCallGuard`가 `StartError`를 던져요. 이때도 `advice`가 하나 있어요: `wallet-locked`(지갑이 잠겼거나 연결 안 됨), `device-secret-changed`(기기 비밀이 바뀌어 저장된 것을 못 엶), `storage-unavailable`(이 창에 저장할 수 없음), `store-other-network`, `network-down`, `app-config`, 그 밖은 `start-failed`. 아무것도 보내거나 지우지 않았고, 원래 오류는 `cause`에 있어요. 옵션을 잘못 준 것(`name`·`indexerUri`가 없음 등)은 개발자 몫이라 보통 `Error`예요.
- `advice.code`로 갈라도 돼요: `saved`, `not-sent`, `did-not-land`, `checking`, `offline`, `previous-call-open`, `landed-but-changed`, `partly-landed`, `other-account`, `other-network`, `unreadable`, `app-bug`, `stopped`, `unknown`, `state-missing`, `state-mismatch`(저장된 상태가 체인과 안 맞음), `store-other-network`(저장된 것이 다른 네트워크의 것: 전에 쓰던 네트워크로 바꿈), `wrong-contract`(그 주소에 계약이 없거나 앱과 안 맞음), `app-config`, `signing-keys-off`, `changed-elsewhere`(다른 탭이 방금 바꿈), `network-down`, `wallet-locked`, `device-secret-changed`, `storage-unavailable`, `start-failed`, `join-failed`(그 밖의 연결 실패), 그리고 지갑 거절(S8) 넷: `wallet-refused`(지갑이 승인하지 않음, 늦게 들어갈 수 있음. 앞서 누른 요청을 이어 보내다 지갑이 잠겨 있던 때도 이것이고, 지갑을 열고 다시 누르면 **같은 거래**를 이어 보내요), `refused-landed`(거절됐다던 요청이 결국 들어가 저장함, 다시 보내지 않음), `refused-gone`(옆으로 옮긴 거절된 요청이 끝내 안 들어감), `double-landing`(거절된 요청과 그 뒤 요청이 둘 다 들어갔을 수 있음, 사람 몫). `Recovery`에는 guard의 이유(`reason`)도 실려요. 아무도 결과를 못 들은 착지(`reason`이 `landed-untold`: 끊긴 요청이 들어감, 또는 `refused-landed`)의 `Recovery`에는 `acknowledge()`가 있어요: 그 문장을 **사람이 본 것이 확실할 때**(알림을 닫음 등) 불러요. `onChange` 안에서 바로 부르지는 마세요. 안 불러도 안전해요: 같은 요청의 다음 누름이 `already-done`으로 한 번 멈출 뿐이에요. 문장은 `navigator.language`가 `ko`로 시작하면 한국어, 아니면 영어예요(`lang`으로 바꿀 수 있음).

## 시작 길이 대신 정한 것

| 정한 것 | 값 |
|---|---|
| 비공개 상태 저장소 | vault(공식 Level 저장소를 감쌈), 탭 사이 Web Locks, 서명 키도 같이 보관(`signingKeys: 'include'`) |
| 비밀번호 | 기기 비밀(`deviceSecret`): 이 기기의 IndexedDB에 평문으로 둬요. 묻지 않아요 |
| 일지 | IndexedDB(`<name>-call-guard-journal`), 같은 기기 비밀로 암호화 |
| 계정 | `walletProvider.getCoinPublicKey()` = 저장소 계정 = 일지 `scope` = `scopeNow` |
| 붙을 때(N1) | `join()`은 저장된 상태를 열기만 해요. 없으면 `state-missing`, **아무것도 쓰지 않아요**(새 비밀을 만들지 않음). 새로 만드는 길은 `joinAsNew()` 하나예요 |
| TTL | `providers.config.ttlSeconds`가 없으면 600초. 앱이 정한 값은 그대로 둬요 |
| 시작할 때 | 끊긴 요청을 한 번 정리(`cg.recovered`)하고, 감시를 켜요(`cg.stop()`으로 끔, `onChange`를 주면 바뀔 때마다 `Recovery[]`를 줘요). 저장 공간을 지워지지 않게 한 번 요청해요(`navigator.storage.persist()`, 브라우저가 거절할 수 있음) |
| 계약 주소 | `join()`·`joinAsNew()`는 그 주소에 계약이 있는지 먼저 물어요(`publicDataProvider.queryContractState`). 없으면 30초까지 다시 묻고(방금 배포한 계약) `wrong-contract`. midnight-js는 없는 주소를 끝없이 기다려요 |
| 지갑이 답하지 않을 때 | 체인을 함께 봐요. 거래가 보이면 지갑의 답 없이 저장하고 끝나요. 안 보이면 2분(`waitMs`) 뒤 `checking`(`sendAgain: false`)으로 끝나고 문장이 지갑을 확인해 달라고 해요. 그 뒤는 감시가 이어서 확인해요. 새로 고칠 필요가 없어요 |
| 결과를 못 들은 요청을 또 눌렀을 때(새로 고친 뒤에도) | **같은 요청**(회로와 인자가 같음)이 이미 들어갔는데 그 누름이 결과를 못 돌려받았으면, 다음 누름을 한 번 멈추고 말해요(`already-done`, "앞서 누른 요청이 이미 반영됐어요 …"). 한 번 더 누르면 보내요. 아직 안 들어갔으면 새로 보내지 않고 앞 거래의 결과를 기다려요(`checking`·`previous-call-open`). 다른 요청(회로나 인자가 다름)은 이 때문에 멈추지 않아요(결과에 `earlier`). "들었다"로 치는 것은 둘뿐이에요: 그 요청의 `callTx`가 결과를 돌려줬거나, 앱이 `acknowledge()`를 불렀을 때. `cg.recovered`와 `onChange`로 넘긴 것은 치지 않아요(사람이 봤는지 알 수 없어서요) |
| 사람이 정할 결과 | `conflict`·`undecidable`·`foreign`·`unreadable`에는 고를 것을 주지 않고 문장 하나만 줘요. 아무것도 덮어쓰거나 지우지 않아요 |

## 지키는 것

1. **보낸 뒤 탭이 닫히거나 새로고침되거나 죽어도**, 다음에 열 때 체인을 보고 새 비공개 상태를 저장해요(`saved`). 일반 SDK는 여기서 잃어요.
2. **보내기 전에 끊기면** 다음에 열 때 버리고(`did-not-land`, `sendAgain: true`), 상태는 그대로예요.
3. **체인 답을 기다리는 동안 같은 요청을 다시 보내지 않게** 해요(`checking`·`offline`·`previous-call-open`은 `sendAgain: false`). 앱이 버튼을 끄지 않아 사람이 바로 또 눌렀어도, **새로 고치거나 껐다 켠 뒤에** 눌렀어도, 같은 요청이 이미 들어갔으면 한 번 멈추고 말해요(위 표). 앞 요청이 아직 안 보이면 `previous-call-open`으로 보내지 않아요.
4. **비공개 데이터가 없는 기기에서 조용히 새 비밀로 시작하지 않아요**(N1). 공식 예제의 `existing ?? fresh`가 하는 일을 막아요.
5. 같은 비공개 상태에 두 탭이 동시에 보내면 하나만 가요. 저장소 쓰기도 탭 사이에 잠가요.
6. 다른 계정·다른 네트워크에서 하던 요청을 이 계정에 저장하거나 지우지 않아요.
7. **지갑이 거절했다고 답해도 그 요청을 잊지 않아요**(I35 S8). 일지에 남겨 TTL+여유까지 체인에서 정하고, 사람이 다시 누르면 앞 요청이 들어갔는지 먼저 물어요. 들어갔으면 보내지 않고 `refused-landed`(한 번만 셈), 내장 살피기나 다음 시작이 먼저 알아챘어도 그 사실을 일지에 남겨 두었다가 **다음 누름을 한 번 멈추고** 알려요(위 20줄 그대로, `onChange` 없이도; ACCEPTANCE-RC3 #1). 거절 뒤 **바로** 다시 누르면 앞 거래가 아직 블록으로 가는 중일 수 있어서, 새 요청의 증명은 그대로 하되 보내기 직전에 거절부터 30초가 찰 때까지 앞 요청을 계속 물어요(ACCEPTANCE-RC3 #2; devnet에서 보이기까지 13–23초). 진짜 거절이면 그 나머지 시간만 더 걸려요. 그보다 늦게 들어가 둘 다 들어갔을 수 있으면 `double-landing`으로 사람에게 넘겨요.
8. **지갑이 `submitTx`에 끝내 답하지 않아도** 거래가 체인에 보이면 저장까지 끝내요([INVARIANTS](INVARIANTS.md) I49). 기다리는 동안 다른 탭도 그 요청을 정리할 수 있어요.

## 지키지 않는 것

1. **배포 자체는 감싸지 않아요.** `deployContract(cg.providers, …)`로 배포하면 서명 키와 첫 상태는 vault에 남지만, 배포 도중 끊김은 일반 SDK와 같아요.
2. **기기 비밀은 이 기기의 코드·사람에게 보호가 없어요.** 브라우저 데이터를 지우면 비공개 상태·일지·비밀이 함께 사라져요. 시작 길에는 백업이 없어요(필요하면 `@proof-kit/call-guard/portable`, 직접 붙여야 해요). 시크릿 창은 닫으면 지워지고, Safari는 한동안 안 쓴 사이트 저장소를 지울 수 있어요.
3. **이미 다른 저장소(예: 앱이 쓰던 `levelPrivateStateProvider`)에 있던 비공개 상태는 옮기지 않아요.** 시작 길에서는 `state-missing`으로 보여요.
4. **사람이 정할 결과를 대신 정하지 않아요.** 문장만 보이고, 고르는 일(`cg.guard.resolve`)은 시작 길 밖이에요. `device-secret-changed`와 없어진 네트워크(다시 만든 테스트넷)의 `store-other-network`도 앱 쪽 일이에요: 저장소를 지우지 말고 다른 `name`으로 시작해 백업에서 가져오거나, `cg.vault`의 `archive()`·`rebaseNetwork()`를 써요.
5. `joinAsNew()`를 사람의 "처음 참여" 없이 부르면 4번 보호가 사라져요. 이전 기기가 있던 사람이면 새 비밀로 시작해 예전 것을 못 써요.
6. 계정을 바꾸면 그 계정으로 `startCallGuard`를 다시 불러요. 여러 회로를 한 거래에 묶는 호출은 보내지 않아요(`not-sent`).
7. **지갑 거절의 `sendAgain: true`는 이 기기, 이 일지에서만 맞아요.** 0.1.1-rc2 적대적 검토(2026-12-22) 1번(지갑이 "거절"이라고 답한 뒤 그 요청이 들어갈 수 있음)은 S8에서 고쳤어요(`not-sent` 대신 `wallet-refused`). 다른 기기·다른 도구·지운 일지로 다시 보내면 앞 요청을 묻지 못해 두 번 들어갈 수 있어요. `type` 없는 `{ code: 'Rejected' }`(진짜 DApp connector 오류가 아님)는 거절로 읽지 않고 `checking`(기다림, `sendAgain: false`)이에요. 앱이 확실히 안 보낸 것을 알면 `NotSentError`를 던지면 돼요. 같은 일지에서도 거절된 요청이 30초보다 늦게 들어가면 둘 다 들어갈 수 있어요(그때는 `double-landing`; 잰 숫자는 README 한계 24).
8. **"같은 요청을 또 누른 것"은 이 기기, 이 일지에서, 인자가 그대로일 때만 알아봐요.** 아래에서는 앞 요청을 모르니 둘 다 보낼 수 있어요. 두 번 하면 안 되는 일은 계약이 막아야 해요(예: nullifier).
   - 다른 기기나 다른 브라우저에서 누른 것, 저장소를 지운 뒤에 누른 것.
   - 앱이 누를 때마다 새로 만드는 인자(임의 수, 지금 시각)가 섞인 요청: 매번 다른 요청으로 보여요. 같은 뜻의 재시도라면 앱이 그 값을 다시 써야 해요.
   - 시작 길을 쓰지 않는 앱(`createCallGuard`만 쓰면 기본은 보내고 `earlier.sameRequest`로 말해요. `holdUntold: true`가 같은 보호예요), 옛 판(0.1.1-rc3 이하)의 탭이 정리한 요청.
   - 결과를 돌려주는 바로 그 순간(일지에서 지운 뒤 앱이 화면에 보이기 전, 몇 ms)에 페이지가 죽은 경우.
   - 거꾸로, **일부러 똑같은 요청을 하나 더 하려는 사람**은 앞 요청의 결과를 못 들었을 때 한 번 더 눌러야 해요. 인자가 아니라 비공개 상태나 witness로만 달라지는 요청도 같아 보여서 한 번 멈춰요.
9. **증명·균형 맞추기 단계에서 지갑이 답하지 않으면** 그 호출은 끝나지 않아요. 아직 보내지 않은 것이라 잃는 것은 없고, 페이지를 새로 고치면 `did-not-land`로 정리돼요.

## 시험

| 시험 | 무엇 | 결과 |
|---|---|---|
| `node test/start.unit.ts` | 한 프로세스, 가짜 체인·지갑·SDK·`findDeployedContract`(6.0.0과 같은 순서). 옵션 검사, 배선, N1(빈 기기 `join` → 거부·쓴 것 0, `joinAsNew`는 한 번만·덮지 않음), 결과마다 권고 하나(9가지 결과 × 2개 언어), 성공·안 보냄·끊김 뒤 새로고침·대기·두 번째 호출 거부·만료·값 오류·`conflict`, 시작 실패(`StartError`: 지갑 잠김·비밀 바뀜·저장 못 함), `join` 실패 12가지(이름마다 제 권고), 없는 계약 주소, 다른 망의 저장소(F9), 지갑 거절 넷(전달 전 거절 → 다음 호출 감·만료 뒤 `refused-gone`, 전달 뒤 거절·착지 → `refused-landed`, 다시 누름 → `already-done`·안 보냄, 둘 다 착지 → `double-landing`), 답하지 않는 지갑(착지 → `ok`, 안 보임 → `checking`과 지갑을 확인하라는 문장, 뒤에 저장), 같은 요청을 또 누름(한 페이지에서와 새로 고친 뒤: 한 번 멈춤, 그다음은 보냄, 다른 인자·다른 회로는 바로 보냄, `recovered`·`onChange`는 알린 것으로 치지 않음, `acknowledge()`는 침), 잠긴 지갑이 거절한 이어 보내기 → 지갑을 열고 누르면 같은 거래가 감 | 26/26(문서의 코드 줄 수·형 검사 포함, `test/logs/start-unit.txt`) |
| `node test/start.kill.ts` | 자식 프로세스(디스크의 Level 저장소·파일 일지·파일 가짜 체인). 노드가 받은 직후 SIGKILL → 다음 시작 `saved`, 증명 중 SIGKILL → `did-not-land`(`sendAgain: true`), 블록 전 정상 종료(새로고침) → `checking` → 블록 뒤 `saved`. SIGKILL 뒤 다시 열어 같은 버튼을 누름 → 한 번 멈춤, 또 누르면 보냄; 다른 버튼은 바로 보냄 | 10회 × 3장면(`test/logs/start-kill.txt`, 기본 실행은 3회), 착지한 요청 분실 0, 두 번 셈 0, 모르고 두 번 보냄 0 |

**정직한 상태:** 둘 다 가짜 체인이고 Node예요. 실제 devnet에서는 지갑 거절 장면 12회만 Node에서 돌렸어요([ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md) 1절, 파일 일지와 `classic-level`). 답하지 않는 지갑은 devnet에서 대역 지갑으로 돌렸어요(R5, Node). 새로 고친 뒤의 같은 요청과 잠긴 지갑은 devnet에서 35회 돌렸어요(R7, Node, 대역 지갑, 고친 쪽이 돌림: 멈춘 누름 0.1초 안, 한 번 더 누르면 15.9–22.3초). 실제 Chromium·Lace에서는 아직 돌리지 않았어요. 브라우저의 IndexedDB·Web Locks 대신 시험은 파일 일지·`memoryLocks()`·프로세스 생존 검사를 넣었어요(`StartEnvironment`, 브라우저 DApp은 넘기지 않음).
