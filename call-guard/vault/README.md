# vault — 공식 Level 저장소를 감싸는 얇은 층 (묶음 ①, MASTER-PLAN C5)

`@midnightntwrk/midnight-js-level-private-state-provider` 6.0.0의 `levelPrivateStateProvider`를 감싸요. 암호화·계정 분리·비밀번호 교체·남음은 **Level 것 그대로**이고 새 암호는 없어요(CONTRACTS 1.0, 0.6). `src/`는 건드리지 않고 call-guard 공개 진입점(`src/browser.ts`, `src/seal.ts`)만 써요.

vault가 더하는 것은 일곱이에요.

- **메타·상태 일관성과 `update()`.** 쓰기마다 메타에 `next` 표시 → Level 쓰기 → 본값(1.2.4). 끊긴 뒤 첫 접근이 상태 해시로 풀어요(1.2.5). `update(addr, id, fn)`은 키 잠금 안에서 읽고-고치고-써요. 잠금은 Web Locks 세 층(`…:all` → `…:<키>` → `…:index`, 1.2.6).
- **소금 경주 막기(PROBE L3).** 처음 열 때 `…:all`(exclusive) 안에서 `cg~canary`를 써서 상태 하위 저장소의 소금을 정하고, `signingKeys: 'include'`면 서명 키 하위 저장소의 소금도 정해요.
- **세대·계보.** 키마다 `generation`(끝난 쓰기·지우기·가져오기마다 정확히 +1)과 `lineage`·`ancestry`(백업 판정용, 3절).
  서명 키도 같은 메타(`cg~s~<주소>`)를 가져요. `signingKeys: 'include'`면 portable 전용 `signingKeyMeta(addr)`·`listSigningKeys()`·`importSigningKeyRecord(addr, key, point, expect, mode)`가 상태의 `meta`·`list`·`importRecord`와 같은 쓰기 순서(1.2.4)·잠금(1.2.6)·`expect` 검사(1.3.2)로 돌아요. `'off'`면 셋 다 `VaultSigningKeysOffError`.
- **망 기준점(Q4, ACCEPTANCE-RC3 #9).** 저장소가 만들어진 망을 머리 줄에 적어요: `networkId`, 제네시스(블록 0) 해시, 그리고 리더가 주면 블록 1 해시(`origin`, 체인 인스턴스). 로컬 devnet은 다시 만들어도 `networkId`와 제네시스가 같아서 블록 1로 가려요. 하나라도 다르면 `foreign-network`예요: `open()`·`create()`·모든 쓰기가 `VaultNetworkError`(`storedNetwork`, `currentNetwork`)로 멈추고, `forContract().get()`·내보내기·`archive()`는 되고, **아무것도 지우지 않아요**(1.6). `open()`은 그때마다 망을 다시 읽고, `networkId`가 다르면 체인을 못 읽어도 거부해요. 앱이 직접 물을 때는 `checkNetwork()`. 머리 줄의 형식 번호가 이 판의 것이 아니면 `VaultOutdatedError`이고 아무것도 쓰지 않아요(I283).
- **`environment()`.** Web Locks·IndexedDB·`persist()`·서명 키 방식·망 상태·비밀번호 출처·범위 밖(`'opaque'`) 키.
- **열기와 만들기 나누기(N1, CONTRACTS 1.3.7).** `open(addr, id, { check? })`은 저장된 상태를 돌려주고, 없으면(쓴 적 없음·저장소가 지워짐·지움 표시) `VaultStateMissingError`로 멈춰요. **새 상태를 만들지 않고 아무것도 쓰지 않아요.** `create(addr, id, initial)`은 아무것도 없을 때만 첫 상태를 쓰고, 있으면 `VaultStateExistsError`(쓴 것 0). 읽기와 판단은 쓰기와 같은 키 잠금 안이라 두 탭이 동시에 만들어도 하나만 들어가요. `check`(선택)는 앱이 주는 체인 비교 함수예요(예: 저장된 비밀에서 만든 공개 키 = 계약 원장의 주인). vault가 체인을 직접 읽어 비교하지는 않고, `false`면 `VaultStateMismatchError`(쓴 것 0).
- **전에 있던 값 받아들이기(V-I19).** `levelFactory`를 준 저장소(Node)는 열 때 저장소 안의 키 이름을 한 번 읽어, vault를 쓰기 전부터 있던 상태(`signingKeys: 'include'`면 서명 키도)를 색인에 올려요. 값은 바꾸지 않아요. 그래서 첫 백업에 다 들어가요. 읽지 못한 값은 `not-adopted` 경고예요. 브라우저의 기본 저장소는 훑지 않아요: vault 밖에서 쓴 상태는 그 키를 한 번 `get()`하면 올라가요. vault의 `importPrivateStates()`·`importSigningKeys()`로 넣은 값은 어디서나 바로 올라가요(I750).
- **`record(name, fn?)`.** 이 저장소를 쓰는 쪽(시작 길)의 작은 기록 한 줄이에요. 제 잠금 안에서 읽고-고치고-쓰고, 저장소 비밀번호로 암호화돼요. 앱 상태가 아니라서 `list()`·`archive()`·백업에 안 나오고 `clearAll()`이 지우지 않아요(CONTRACTS 3.3.3 메모).

앱 상태는 `forContract(앱 주소)`에 공식 형식 그대로 있어요. vault를 빼도 같은 `midnightDbName`·`accountId`·비밀번호의 맨 Level이 다 읽어요(V-I7). vault 메타는 고정 주소 `META`(32바이트 0)에 있고 Level이 같이 암호화해요.

```ts
import { createVault, deviceSecret } from '@proof-kit/call-guard/vault'; // Node: 프로세스 하나면 locks: memoryLocks(), levelFactory: () => new Level(dir). 여럿이면 start/node의 fileLocks·fileLevel·fileCopies, 앱이면 startCallGuardNode(). memoryLocks()는 프로세스에 하나라 vault마다 불러도 같은 표예요(1.2.6.1)
const vault = await createVault({
  name: 'my-dapp', accountId: coinPublicKey,          // accountId = vault scope = guard scope (1.3.5)
  password: () => passphrase,                          // 또는 deviceSecret('my-dapp') (1.5.1, 기기 안 공격에 보호 0)
  networkId: 'preview', indexerUri,
  signingKeyDelegate: null,                            // 배포하지 않는 DApp. 배포하면 signingKeys: 'include' 또는 delegate
});
const providers = { ...rest, privateStateProvider: vault };
const guard = createCallGuard(providers, { ...options, scope: vault.scope, scopeNow: () => vault.scope });
await vault.update(addr, 'state', (cur) => next(cur));  // 두 탭이 동시에 써도 잃지 않음(V2, Chromium 3/3회)

// join (N1): 공식 예제의 `existing ?? fresh`를 initialPrivateState로 넘기는 대신
try { await vault.open(addr, 'state', { check: async (s) => ownerOnChain(addr) === publicKeyOf(s) }); } // check는 선택
catch (e) { if (e.code === 'CALL_GUARD_VAULT_STATE_MISSING') return askPerson(); throw e; }      // 원래 기기·백업, 또는 "새 참가자"
// 사람이 "새 참가자"를 고른 때만: await vault.create(addr, 'state', freshState());
await findDeployedContract(providers, { contractAddress: addr, privateStateId: 'state', compiledContract }); // initialPrivateState 없이: 6.0.0이 vault 값을 읽음
```

**이전 판과의 호환.** 공식 멤버는 그대로예요: `forContract().get()`은 없으면 `null`, `set()`은 언제나 써요(배포·호출 저장이 이 길). `update(addr, id, fn)`은 없는 키에 `fn(null)`을 그대로 넘겨요(0.1의 열기-또는-만들기, 바꾸지 않음). join에는 쓰지 말고 `open()`/`create()`를 쓰고, `update(addr, id, fn, { mustExist: true })`는 없는 키를 `VaultStateMissingError`로 거부해요(`fn`을 부르지 않음).

## 한계 (번호를 붙여 숨기지 않아요)

1. 앱 코드가 `get` 뒤 `set`을 따로 부르는 읽고-쓰기 경주는 `vault.forApp()`이 거부해요(I83). 한 페이지의 두 코드가 저마다 읽고 쓰는 것과, `createVault()`의 `set()`을 바로 쓰는 것은 못 막아요. 막으려면 `update()`를 써요.
2. `copies`를 주지 않으면 OS 크래시·전원 차단이 마지막 쓰기를 잃을 수 있어요(공식 Level 저장소는 엄격 내구성을 쓰지 않아요). 안 주면 한 번 경고해요(`CALL_GUARD_ONE_COPY`). `copies`를 주면(시작 길은 기본. 직접이면 브라우저는 `./start`의 `idbCopies`, Node는 `./start/node`의 `fileCopies`) 값을 둘째 자리에 먼저 적고, 저장소가 뒤로 갔으면 되돌려요(I80·I81, `test/powercut.ts`). V1의 80/80(새로고침·탭 닫기·렌더러 크래시·브라우저 강제 종료)은 `copies` 없이 잰 것이에요.
3. vault를 거치지 않은 쓰기(맨 Level, 다른 코드)는 다음 접근에서 **감지만** 해요(`outsideWrites + 1`, 세대 +1, `warning`, 지우지 않음). 범위 밖 값에서 범위 밖 값으로 바뀐 것도 알아요(V-I24). 그런 쓰기끼리의 직렬화는 없어요.
4. 소금 경주는 vault가 여는 저장소만 막아요. 같은 저장소를 vault 밖 코드가 처음 쓰면 Level 그대로의 경주가 남아요.
5. `device-secret`은 비밀번호를 IndexedDB에 평문으로 둬요. 같은 기기의 코드·사람에게 보호가 없어요(ui가 늘 표시, 5.4). 그 DB를 잃으면 새 비밀을 뽑지만 Level이 거부해 저장소는 읽기 불가로 멈추고, vault는 아무것도 덮어쓰거나 지우지 않아요. 백업에 실리지 않아요.
6. 망은 vault를 만들 때, `open()`·`create()`·`checkNetwork()`·`network()`마다, 그리고 `unchecked`일 때 다음 쓰기 전에 읽어요. 열린 vault가 보통 쓰기(`set`·`update`)마다 다시 읽지는 않아요. **`open()` 없이 `forContract().get()`만 거치는 길**(guard를 직접 붙이고 `findDeployedContract`를 바로 부름)은 읽기라서 막지 않아요: 다른 망의 저장소로 부른 호출이 착지한 뒤 저장이 거부될 수 있으니 join 앞에 `open()`이나 `checkNetwork()`를 부르세요(시작 길 `join()`은 그렇게 해요).
7. 범위 밖 값(클래스 인스턴스, 객체 안의 `undefined` 등, I26 밖. `Map`·`Set`·`Date`·`Buffer`는 돼요, I235)은 `create`·`update`·앱 보기의 쓰기에서 거절해요(V-I20). 들어간 호출의 결과가 오는 `set()`은 저장하고 `not-carried`로 말해요. 그런 키는 `archive()`가 싣지 못하고 빠진 키는 `archive-skipped` 경고로 알려요(0.4: 백업·판정은 I26 안).
8. 프로필 복사·동기화로 같은 `vaultId`가 두 곳에 있어도 portable이 갈라진 것을 알아봐요(V-I23). 한쪽이 16번 넘게 앞섰으면 세대로만 견줘서 `newer`·`older`가 틀릴 수 있어요(3.6).
9. `archive({ journal })`은 portable 가져오기와 같은 규칙(`portable/format.ts`의 `entryFault`, 2.2.2)을 지나는 항목만, 키마다 하나 실어요. `network`가 없거나 다른 망·다른 계정·`nextHash`가 안 맞는 항목, 같은 키의 둘째 항목은 빠지고 `archive-skipped` 경고에 개수가 나와요.
10. `findDeployedContract`에 `initialPrivateState`를 넘기면 6.0.0은 저장된 값을 보지 않고 `set`해요(`dist/index.js` 5253행). vault에는 이것이 호출 뒤 저장과 같은 보통 쓰기라 **덮어쓰기를 막지 못해요.** `open()`/`create()` 뒤 `initialPrivateState` 없이 find를 부르세요. 그 줄은 audit `A-join-overwrite`·`A-silent-fresh`가 찾아요(정적 경고, 실행 중 막음은 `open()` 쪽만).
11. `create()`는 사람이 "새 참가자"를 고른 때를 앱이 가려 불러야 해요. 기존 참가자에게 앱이 `create()`를 부르면 vault는 그것을 새 참가자와 구분하지 못해요(`open({ check })`의 체인 비교가 있을 때만 다음 열기에서 드러남).
12. 한 저장소의 vault는 모두 같은 잠금 관리자를 써야 해요(1.2.6.1). 브라우저 `navigator.locks`와 Node `memoryLocks()`는 알아서 그래요(`memoryLocks()`는 프로세스마다 표 하나, REPORT 2026-12-22 §2 바). 앱이 직접 만든 `LockManagerLike`를 vault마다 따로 넘기면 vault는 알아보지 못하고, 그때는 `create()` 둘 다 성공·`update()` 잃음이 다시 생겨요(`test/vault.unit.ts`의 대조군 `isolatedLocks()`가 20/20 잃음). 프로세스가 다르면(두 Node 프로세스가 한 폴더) `memoryLocks()`는 닿지 않아요. `@proof-kit/call-guard/start/node`의 `fileLocks(폴더)`는 닿아요(I222). `startCallGuardNode()`는 늘 이것을 써요.

13. **망이 다 적히지 않은 저장소는 처음 본 망을 자기 망으로 적어요.** 저장소는 열기만 해서는 망을 적지 않고, 처음 쓸 때 적어요(V-I21). 그때 오프라인이면 `networkId`만 적고, 전부터 쓰던 공식 저장소를 vault로 처음 열면 아무것도 안 적혀 있어요. 빠진 값은 다음에 망을 읽을 때 한 번 적어요. 그사이에 같은 `networkId`의 devnet을 다시 만들었으면 알 길이 없어서 새 망의 것으로 적어요. 상태는 그대로 남고 `forContract().get()`으로 읽혀요. 시작 길은 망을 읽은 뒤에만 열어서 해당이 없어요.
14. **새 저장소와 내보내기 파일은 비밀번호의 NFC 꼴로 만들고, 여는 것은 NFC, 친 그대로, NFD의 순서로 해 봐요(V-I22, I590).** 같은 한글·악센트 글자를 다른 자판으로 쳐도 열려요. 공식 저장소가 전에 만든 것은 그때의 꼴로 계속 써요. vault를 빼고 맨 Level로 열 때는 비밀번호에 `.normalize('NFC')`를 하세요. 공식 내보내기 파일(`importPrivateStates`, `importSigningKeys`)도 같아요(I562). 셋 다 아니면 `PrivateStateDecryptionError`이고 지우는 것은 없어요.
15. **`set()`은 언제나 써요. 앱 코드에는 `vault.forApp()`을 넘기세요(장면 H13).** 앱 보기의 `set()`은 앱이 읽지 않은 저장된 상태를 덮으면 `VaultUnreadOverwriteError`를 던지고, 바꾸거나 지운 바로 앞 값을 남겨요(`keptState()`, `putBack()`, `copies`가 있어야 해요). 서명 키의 쓰기·지우기와 덮어쓰는 가져오기도 같아요(I204). 시작 길의 `cg.vault`가 이 보기예요. 첫 값은 `create()`로 쓰세요. guard와 `deployContract`에는 원래 vault를 줘요(I83·I84).
16. **`changePassword()`는 이 저장소만 바꿔요. 그래서 `{ onlyStore: true }` 없이는 거절해요(I560).** guard의 일지와 `copies`는 옛 비밀번호로 남아서, 열린 요청을 저장하지 못하게 돼요. 이 저장소만 쓰는 앱이면 `onlyStore`를 적고, 서명 키도 두면 `changeSigningKeysPassword()`까지 부르세요: 둘 사이에 끊기면 공식 provider의 같은 함수로 마저 바꿔야 열려요. `vault.forApp()`에서는 늘 거절해요.

## 시험

| 시험 | 끝 기준 | 로그 |
|---|---|---|
| `node test/vault.unit.ts` | V-I1–V-I18(쓰기마다 끊김 표에 `create` 둘·`update({ mustExist })` 더함), 1.3 멤버 전부, 서명 키 두 방식, 점 있는 서명 키 멤버(`signingKeyMeta`·`listSigningKeys`·`importSigningKeyRecord`: 쓰기마다 끊김, `expect`, 잠금 순서, `'off'` 거부), 1.6, 설정 오류, `changePassword`, REPORT 2026-12-22 §2 바(vault 둘이 각자 `memoryLocks()`: `create()` 하나만 20/20, `update()` 잃음 0/20, 대조군 `isolatedLocks()` 20/20 잃음)·§2 사(`importRecord`의 `undone` 표시) (Node, memory-level) | `test/logs/vault-unit.txt` |
| `node test/vault.prop.ts` | 무작위 100회(두 탭, 밖 쓰기, clear, 내보내기·가져오기, 무작위 끊김, N1 `open`·`create`) V-I1·V-I2·V-I4·V-I5·V-I7, `open`은 모형의 값 또는 `VaultStateMissingError`, `create`는 빈 키에만 씀 | — |
| `node test/vault.open.ts` | N1(1.3.7) 14가지 + REPORT §2 바 1가지(vault 둘이 각자 `memoryLocks()`, 10회): `open` 없음·지움 표시 → 오류·쓴 것 0, `check` 참·거짓·던짐·잠금 밖, `create` 새 키·있는 키(밖 쓰기 포함)·지움 표시 뒤·`null` 거부, 두 탭 동시 `create` 20회 하나만, 다른 망, `update({ mustExist })`, 오류에 상태 0, 쓰기마다 끊김. 변이 다섯(없음 숨김·덮어씀·`check` 무시·`mustExist` 무시·`memoryLocks()`가 부를 때마다 새 표) 모두 빨강 | `test/logs/vault-open.txt` |
| `node test/vault.q4.ts` | 1.6 = Q4 20/20(제네시스 바뀜: `foreign-network`, H(S)·세대 불변, 쓰기 12종 거부, 바뀐 줄 0, 대기 항목 `foreign`·남음) + 변이 "망 검사 빼기" 20/20 빨강 | `test/logs/vault-q4.txt` |
| `node test/vault.network.ts` | ACCEPTANCE-RC3 #9: 제네시스·`networkId`·블록 1만 다름 → `open`·`create`·쓰기·`checkNetwork` 거부, 바뀐 줄 0, 읽기 됨; 오프라인; 망이 덜 적힌 저장소 열기(블록 1 없음, 머리 줄 없는 공식 저장소, 오프라인); 시작 길 `join`·`joinAsNew` → `store-other-network`, 보낸 것 0; 다시 만든 devnet을 넘는 백업 → `foreign` | — |
| `node test/vault.secret.ts` | 1.5.1 `device-secret`(fake-indexeddb): 정책 통과, 탭 셋 동시 → 비밀 하나, 잃으면 열기 거부·바뀐 줄 0 | — |
| `node test/vault.browser.ts [v1 v2 race v3]` | V1 80/80 + META 받아들임, V2 두 탭 `update()` 50회씩 → 100·세대 +100(대조군 잃음), 소금 경주 상태·서명 키 각 0/10(대조군 10/10), V3 표식 0건(대조군은 보임) | `test/logs/vault-browser-{v1,v2,race,v3}.txt` |
| `node test/vault.v4.ts` | V4: 본체 브라우저 시험(`test/browser/run.ts`) 1–8 8/8, 전체 14/14를 vault 위에서. 블록마다 세대 = vault 쓰기 수, 밖 쓰기 0 | `test/logs/vault-browser-v4.txt` |

브라우저 시험은 `PLAYWRIGHT_PATH=/opt/node-tools/node_modules/playwright/index.js`가 필요해요.

`vault/stage.ts`(임시 저장소, 1.3.4)가 `memory-level`을 실행 때 써요(`archive()`, `deviceSecret()`). vault를 꾸러미에 넣으면 `memory-level` 3.x가 실행 의존성이어야 해요(0.1, 조정자 승인).

## 근거와 주장하지 않는 것

잰 것:

- V1 새로고침·탭 닫기·렌더러 크래시·브라우저 강제 종료 각 20회, 80/80 상태·서명 키 같음(`test/logs/vault-browser-v1.txt`).
- V2 두 탭 `update()` 50회씩, 3/3회 100 반영·세대 +100. 감싸지 않은 맨 Level 대조군은 3회 모두 쓰기를 잃었어요(7개, 18개, 14개, `test/logs/vault-browser-v2.txt`).
- 소금 경주 상태·서명 키 각 0/10, 맨 Level 대조군 10/10(`test/logs/vault-browser-race.txt`).
- V3 프로필 파일 표식 0건, 평문 대조군은 찾힘(`test/logs/vault-browser-v3.txt`).
- Q4 망 바뀜 20/20, "망 검사 빼기" 변이 20/20 빨강(`test/logs/vault-q4.txt`). Node 단위 시험 43/43(`test/logs/vault-unit.txt`).
- N1 lab 장면 28(`join-fresh-secret`, 가짜 체인 10회, `test/logs/n1-fix.txt`): 공식 예제식 join(plain-sdk·official-best·call-guard)은 #other-device·#store-wiped 60/60칸에서 오류 없이 새 비밀로 시작해 `lost`(체인 3 / 기기 1, 고치기 전 `test/logs/n1-repro.txt`는 vault 대상도 같았음). vault `open`/`create`로 붙는 vault-guard-portable은 30/30 `ok`, 조용한 새 비밀 0, 칸마다 사람 행동 1회(백업 가져오기, 새 참가자면 `create`). 새 참가자도 한 번 묻는 것이 이 방식의 비용이에요.
- lab 격자에서 vault + portable 대상은, 강한 직접 일지 C와 call-guard가 함께 잃은 두 칸(`device-store-wiped`, `move-pending-export`)을 10/10씩 지켰어요(`test/logs/lab-grid-summary.txt` 3·4절). 가짜 체인의 2칸 × 10회이고, 장면은 우리 명세로 썼어요.

주장하지 않는 것:

- 새 암호나 Level보다 강한 보호. 암호화·계정 분리·비밀번호 교체는 Level 것이에요.
- 브라우저 + devnet, 실제 Lace에서의 동작. 가짜 체인 + 실제 Chromium 1243에서 돌렸고, 로컬 devnet에서는 시작 길 안에서 Node로만 돌렸어요(`docs/gate3/ACCEPTANCE-RC3-R2.md`). 제3자 앱에 끼우기(V5)도 아직이에요.
- OS 크래시·전원 차단 뒤의 마지막 쓰기(한계 2).
- "직접 짠 구현으로는 못 지킨다." 격자의 두 칸은 백업·이동을 하지 않는 대상과 견준 결과예요.
