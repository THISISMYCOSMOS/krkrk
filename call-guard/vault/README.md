# vault — 공식 Level 저장소를 감싸는 얇은 층 (묶음 ①, MASTER-PLAN C5)

`@midnightntwrk/midnight-js-level-private-state-provider` 6.0.0의 `levelPrivateStateProvider`를 감싸요. 암호화·계정 분리·비밀번호 교체·남음은 **Level 것 그대로**이고 새 암호는 없어요(CONTRACTS 1.0, 0.6). `src/`는 건드리지 않고 call-guard 공개 진입점(`src/browser.ts`, `src/seal.ts`)만 써요.

vault가 더하는 것은 다섯이에요.

- **메타·상태 일관성과 `update()`.** 쓰기마다 메타에 `next` 표시 → Level 쓰기 → 본값(1.2.4). 끊긴 뒤 첫 접근이 상태 해시로 풀어요(1.2.5). `update(addr, id, fn)`은 키 잠금 안에서 읽고-고치고-써요. 잠금은 Web Locks 세 층(`…:all` → `…:<키>` → `…:index`, 1.2.6).
- **소금 경주 막기(PROBE L3).** 처음 열 때 `…:all`(exclusive) 안에서 `cg~canary`를 써서 상태 하위 저장소의 소금을 정하고, `signingKeys: 'include'`면 서명 키 하위 저장소의 소금도 정해요.
- **세대·계보.** 키마다 `generation`(끝난 쓰기·지우기·가져오기마다 정확히 +1)과 `lineage`·`ancestry`(백업 판정용, 3절).
  서명 키도 같은 메타(`cg~s~<주소>`)를 가져요. `signingKeys: 'include'`면 portable 전용 `signingKeyMeta(addr)`·`listSigningKeys()`·`importSigningKeyRecord(addr, key, point, expect, mode)`가 상태의 `meta`·`list`·`importRecord`와 같은 쓰기 순서(1.2.4)·잠금(1.2.6)·`expect` 검사(1.3.2)로 돌아요. `'off'`면 셋 다 `VaultSigningKeysOffError`.
- **망 기준점(Q4).** 제네시스 해시를 적고, 다르면 `foreign-network`: 읽기만 되고 쓰기는 `VaultForeignNetworkError`, **아무것도 지우지 않아요**(1.6).
- **`environment()`.** Web Locks·IndexedDB·`persist()`·서명 키 방식·망 상태·비밀번호 출처·범위 밖(`'opaque'`) 키.

앱 상태는 `forContract(앱 주소)`에 공식 형식 그대로 있어요. vault를 빼도 같은 `midnightDbName`·`accountId`·비밀번호의 맨 Level이 다 읽어요(V-I7). vault 메타는 고정 주소 `META`(32바이트 0)에 있고 Level이 같이 암호화해요.

```ts
import { createVault, deviceSecret } from '@proof-kit/call-guard/vault'; // Node: locks: memoryLocks(), levelFactory: () => new Level(dir)도 넘겨요(9.1.3)
const vault = await createVault({
  name: 'my-dapp', accountId: coinPublicKey,          // accountId = vault scope = guard scope (1.3.5)
  password: () => passphrase,                          // 또는 deviceSecret('my-dapp') (1.5.1, 기기 안 공격에 보호 0)
  networkId: 'preview', indexerUri,
  signingKeyDelegate: null,                            // 배포하지 않는 DApp. 배포하면 signingKeys: 'include' 또는 delegate
});
const providers = { ...rest, privateStateProvider: vault };
const guard = createCallGuard(providers, { ..., scope: vault.scope, scopeNow: () => vault.scope });
await vault.update(addr, 'state', (cur) => next(cur));  // 두 탭이 동시에 써도 잃지 않음(V2, Chromium 3/3회)
```

## 한계 (번호를 붙여 숨기지 않아요)

1. 앱 코드가 `get` 뒤 `set`을 따로 부르는 읽고-쓰기 경주는 못 막아요. 막으려면 `update()`를 써요.
2. OS 크래시·전원 차단은 마지막 쓰기를 잃을 수 있어요. 일지 DB(IndexedDB 일지)와 Level DB 사이의 쓰기 순서는 보장하지 않아요. V1의 80/80(새로고침·탭 닫기·렌더러 크래시·브라우저 강제 종료)은 이 둘 밖이에요.
3. vault를 거치지 않은 쓰기(맨 Level, 다른 코드)는 다음 접근에서 **감지만** 해요(`outsideWrites + 1`, 세대 +1, `warning`, 지우지 않음). 그런 쓰기끼리의 직렬화는 없고, `'opaque'` 값에서 `'opaque'` 값으로 바뀐 밖 쓰기는 해시가 같아 감지하지 못해요.
4. 소금 경주는 vault가 여는 저장소만 막아요. 같은 저장소를 vault 밖 코드가 처음 쓰면 Level 그대로의 경주가 남아요.
5. `device-secret`은 비밀번호를 IndexedDB에 평문으로 둬요. 같은 기기의 코드·사람에게 보호가 없어요(ui가 늘 표시, 5.4). 그 DB를 잃으면 새 비밀을 뽑지만 Level이 거부해 저장소는 읽기 불가로 멈추고, vault는 아무것도 덮어쓰거나 지우지 않아요. 백업에 실리지 않아요.
6. 망 검사는 열 때, `network()`, 그리고 `unchecked`일 때 다음 쓰기 전에 읽어요. 열린 vault가 쓰기마다 제네시스를 다시 읽지는 않아요(망이 바뀐 것은 `network()`나 다음 열기에서 보여요).
7. `archive()`는 범위 밖(`'opaque'`, I26 밖) 키를 싣지 못해요. 빠진 키는 `archive-skipped` 경고로 알려요(0.4: 백업·판정은 I26 안).
8. 프로필 복사·동기화로 같은 `vaultId`가 두 곳에 있으면 portable의 `newer`·`older` 판정이 틀릴 수 있어요(3.6).
9. `archive({ journal })`은 portable 가져오기와 같은 규칙(`portable/format.ts`의 `entryFault`, 2.2.2)을 지나는 항목만, 키마다 하나 실어요. `network`가 없거나 다른 망·다른 계정·`nextHash`가 안 맞는 항목, 같은 키의 둘째 항목은 빠지고 `archive-skipped` 경고에 개수가 나와요.

## 시험

| 시험 | 끝 기준 | 로그 |
|---|---|---|
| `node test/vault.unit.ts` | V-I1–V-I18, 1.3 멤버 전부, 서명 키 두 방식, 점 있는 서명 키 멤버(`signingKeyMeta`·`listSigningKeys`·`importSigningKeyRecord`: 쓰기마다 끊김, `expect`, 잠금 순서, `'off'` 거부), 1.6, 설정 오류, `changePassword` (Node, memory-level) | `test/logs/vault-unit.txt` |
| `node test/vault.prop.ts` | 무작위 100회(두 탭, 밖 쓰기, clear, 내보내기·가져오기, 무작위 끊김) V-I1·V-I2·V-I4·V-I5·V-I7 | — |
| `node test/vault.q4.ts` | 1.6 = Q4 20/20(제네시스 바뀜: `foreign-network`, H(S)·세대 불변, 쓰기 12종 거부, 바뀐 줄 0, 대기 항목 `foreign`·남음) + 변이 "망 검사 빼기" 20/20 빨강 | `test/logs/vault-q4.txt` |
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
- Q4 망 바뀜 20/20, "망 검사 빼기" 변이 20/20 빨강(`test/logs/vault-q4.txt`). Node 단위 시험 38/38(`test/logs/vault-unit.txt`).
- lab 격자에서 vault + portable 대상은, 강한 직접 일지 C와 call-guard가 함께 잃은 두 칸(`device-store-wiped`, `move-pending-export`)을 10/10씩 지켰어요(`test/logs/lab-grid-summary.txt` 3·4절). 가짜 체인의 2칸 × 10회이고, 장면은 우리 명세로 썼어요.

주장하지 않는 것:

- 새 암호나 Level보다 강한 보호. 암호화·계정 분리·비밀번호 교체는 Level 것이에요.
- 실제 devnet·Lace에서의 동작. 가짜 체인 + 실제 Chromium 1243에서만 돌렸어요. 제3자 앱에 끼우기(V5)도 아직이에요.
- OS 크래시·전원 차단 뒤의 마지막 쓰기(한계 2).
- "직접 짠 구현으로는 못 지킨다." 격자의 두 칸은 백업·이동을 하지 않는 대상과 견준 결과예요.
