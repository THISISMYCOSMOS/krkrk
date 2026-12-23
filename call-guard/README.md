# call-guard (0.1.1-rc3)

> English summary: [README.en.md](README.en.md)

**오류 없이 넘어가는 순간을 실행 중에 막고, 같은 시험기로 증명해요.**

Midnight DApp의 계약 호출 한 번이 **증명 → 제출 → 블록 → 비공개 상태 저장**까지 끝까지 가도록 지키는 midnight-js 6 래퍼예요.
Proof Kit이 "계약을 제대로 짰나"를 본다면, call-guard는 "그 호출이 체인과 기기에 똑같이 남았나"를 봐요.

호출이 도중에 끊기면 두 가지가 잘못될 수 있고, 둘을 같은 무게로 봐요. **상태를 잃는 것**(거래는 들어갔는데 기기에는 옛 비공개 상태가 남음)과, **같은 일이 모르게 두 번 들어가는 것**(결과를 못 들은 사람이 다시 눌러서)이에요. call-guard 없이 공개 앱 네 개를 일부러 끊은 시험에서 앱 그대로 돌린 240회 중 126회가 잘못됐고, 그중 102회에는 같은 일이 두 번 들어간 것이 있었어요(그중 25회는 상태는 잃지 않고 그것만 일어나는 앱에서 나왔어요). 다시 연 뒤 결과가 안 보이면 곧 다시 누르는 사람을 흉내 낸 시험이라, 실제 사용자의 빈도가 아니에요([시험 결과](#시험-결과)의 T1).

설계: [DESIGN.md](DESIGN.md) · 불변 조건: [docs/INVARIANTS.md](docs/INVARIANTS.md) · 쓰지 말아야 할 때: [docs/WHEN-NOT.md](docs/WHEN-NOT.md) · 무엇을 주장하고 무엇을 주장하지 않나: ["남는 것과 그 한계"](#남는-것과-그-한계), ["주장하지 않는 것"](#주장하지-않는-것)

## 공식 안내대로 만들었다면: 시작 길 (`@proof-kit/call-guard/start`)

**공식 안내대로만 만든 앱**(midnight-js 안내의 `submitCallTx`·`findDeployedContract`와 비공개 상태 저장소를 그대로 쓴 브라우저 DApp)을 위한 길이에요. 고를 것 없이 함수 하나가 guard·vault(공식 Level 저장소)·탭 사이 잠금·N1(이 기기에 비공개 상태가 없으면 새로 만들지 않음)·I50(결과를 못 들은 같은 요청을 모르고 두 번 보내지 않음)을 붙여요.

대상을 "처음 만드는 개발자"가 아니라 "공식 안내대로만 만든 앱"으로 적는 까닭: 평범한 과제만 받은 AI 개발자의 앱은 첫 연구에서 상태를 잃지 않았어요(8개 중 0개, [아래](#직접-짠-일지와의-비교)). 사람 개발자는 재지 않았어요. 그래서 누가 만드느냐가 아니라 앱이 어떻게 만들어졌느냐로만 말해요.

```ts
import { startCallGuard } from '@proof-kit/call-guard/start';

const cg = await startCallGuard({ providers, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL }); // 끊긴 요청 정리 + 감시
const voting = await cg.join({ contractAddress, privateStateId: 'voter', compiledContract });     // 저장된 상태를 열기만 함
if (!voting.ok) show(voting.advice.text);       // 예: 이 기기에 비공개 데이터가 없어요(아무것도 안 씀)
else {
  const r = await voting.contract.callTx.vote(choice);  // submitCallTx 대신. 던지지 않아요
  if (!r.ok) { show(r.advice.text); sendButton.disabled = !r.sendAgain && r.status !== 'already-done'; }
}
```

- **새로 고친 뒤에 같은 버튼을 또 눌러도 모르고 두 번 보내지 않아요.** 앞 요청이 들어갔는데 결과를 못 들었으면 다음 누름을 한 번 멈추고 말해요(`already-done`). 하나 더 원하면 한 번 더 눌러요. 다른 요청은 멈추지 않아요. 알아보지 못하는 경우(다른 기기, 지운 저장소, 누를 때마다 새로 만드는 인자)는 [docs/START.md](docs/START.md) "지키지 않는 것" 8이에요.
- 결과마다 기본 권고(`advice`)가 꼭 하나예요: 앱이 묻지 않고 해도 되는 일(`kind: 'auto'`, 체인을 다시 봄) 또는 사람에게 보일 문장 하나(`kind: 'show'`). `sendAgain`은 같은 요청을 다시 보내도 안전할 때만 참이에요.
- 설치는 아래 "설치"와 같고, 시작 길은 선택 peer인 공식 Level 저장소 `@midnightntwrk/midnight-js-level-private-state-provider` ^6.0.0도 깔아야 해요(vault가 써요).
- 전체 예시(20줄), 시작 길이 대신 정한 것, 지키는 것과 지키지 않는 것: [docs/START.md](docs/START.md).
- **주장은 "직접 짜지 않고, 잘 짠 직접 구현과 같은 만큼 지킨다"예요. 이 주장은 아직 재지 않았어요(새 기준 5판의 T3, 측정 예정).** "직접 짠 것보다 더 지킨다"는 주장하지 않아요. 0.1.1-rc2로 잰 T3(봉인 대조군보다 나은 칸이 있나)는 나은 칸 0으로 FAIL이었어요([docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)). 시작 길의 지금 근거는 가짜 체인 시험(`test/start.unit.ts` 26/26, `test/start.kill.ts` SIGKILL·새로고침 3장면 × 10회)과, 로컬 devnet에서 Node로 돌린 지갑 거절 장면 12회([docs/gate3/ACCEPT-R3A.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md) 1절), rc3 후보의 독립 합격 시험 2회차([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md))예요. 2회차에서 시작 길은 로컬 devnet의 끊김 5/5를 저장했고 lab 격자의 주장 범위 108칸에서 틀림이 0이었지만, 장면 H13(한계 27)이 10/10 틀리고 답 없는 제출에서 멈춰서 **표 전체는 통과하지 못했어요.** 답 없는 제출은 그 뒤 고쳤고 고친 쪽이 확인했어요(독립 회차 아님, 한계 12). 실제 Chromium·Lace에서는 아직 돌리지 않았어요.
- 아래부터는 guard를 직접 붙이는 길(Node·브라우저)과 모든 한계예요.

### 시작 길의 권고 코드 (`advice.code`)

`auto`는 앱이 묻지 않고 `advice.run()`으로 체인을 다시 보면 되는 것, `show`는 `advice.text` 한 문장을 보여 줄 것이에요. `sendAgain`이 "예"일 때만 다시 보내기 단추를 켜요. "–"는 보낼 요청이 없는 `join` 쪽이에요.

| `advice.code` | 언제 | `kind` | `sendAgain` |
|---|---|---|---|
| `saved` | 앞서 끊긴 요청을 지금 정리해 저장함. 그 요청을 다시 눌러 한 번 멈춘 때도 이것이에요(`status: 'already-done'`: 이번 것은 안 보냄) | `show` | 아니요 |
| `not-sent` | 노드에 넘기기 전에 멈춘 오류(`wasNotSent`) | `show` | 예 |
| `did-not-land` | 체인이 못 들어갔음을 증명함(`dropped`) | `show` | 예 |
| `checking` | 보냈고 아직 모름(`pending`·`busy`) | `auto` | 아니요 |
| `offline` | 체인에 물을 수 없음(`offline`) | `auto` | 아니요 |
| `previous-call-open` | 같은 상태의 앞 요청이 아직 열려 있어 보내지 않음 | `auto` | 아니요 |
| `landed-but-changed` | 착지했지만 저장된 값이 그사이 바뀜(`conflict`) | `show` | 아니요 |
| `partly-landed` | 일부만 성공했을 수 있음(`undecidable`) | `show` | 아니요 |
| `other-account` | 다른 계정의 요청이 남아 있음(`foreign`) | `show` | 아니요 |
| `other-network` | 다른 망의 요청이 남아 있음(`foreign`) | `show` | 아니요 |
| `unreadable` | 일지를 읽을 수 없음(`unreadable`) | `show` | 아니요 |
| `app-bug` | 앱이 일지에 못 적는 값을 넘김(`JournalValueError`), 보내지 않음 | `show` | 아니요 |
| `stopped` | 불변 조건이 깨져 멈춤(`InvariantError`) | `show` | 아니요 |
| `unknown` | 보냈는지 알 수 없는 오류 | `auto` | 아니요 |
| `wallet-refused` | 지갑이 거절했다고 답함(`WalletRefusedError`), 또는 앞 요청을 이어 보내는데 지갑이 잠겨 있음(`hand-over-refused`: 열고 다시 누르면 같은 거래가 감) | `show` | 예 |
| `refused-landed` | 거절됐다던 요청이 결국 착지해 저장함 | `show` | 아니요 |
| `refused-gone` | 거절됐던 앞 요청이 끝내 안 들어감. 그 뒤 요청은 그대로 | `show` | 아니요 |
| `double-landing` | 거절됐다던 요청과 그 뒤 요청이 둘 다 착지했을 수 있음 | `show` | 아니요 |
| `state-missing` | `join`: 이 기기에 저장된 상태가 없음(새로 만들지 않음) | `show` | – |
| `store-other-network` | 저장소가 다른 망의 것(`VaultNetworkError`). `join`·`joinAsNew`는 열지 않고, 연 뒤에 망이 바뀌었으면 호출이 증명하기 전에 멈춰요(아무것도 안 보냄). 이미 보낸 호출을 저장하지 못한 까닭일 때도 있어요 | `show` | 아니요 |
| `join-failed` | `join`·`joinAsNew`: 그 밖의 까닭으로 연결 실패 | `show` | – |
| `state-mismatch` | `join`: 저장된 상태가 체인의 계약과 안 맞음(`VaultStateMismatchError`) | `show` | – |
| `wrong-contract` | 그 주소에 계약이 없거나 앱과 안 맞음 | `show` | – |
| `changed-elsewhere` | 다른 탭이 방금 저장소를 바꿈(`VaultRaceError`) | `show` | 예 |
| `network-down` | 보내거나 붙기 전에 네트워크·지갑·증명 서버에 못 닿음 | `show` | 예 |
| `app-config` | 앱 설정 오류(`VaultConfigError` 등). 다시 해도 같음 | `show` | 아니요 |
| `signing-keys-off` | 저장소의 서명 키가 꺼져 있음(`VaultSigningKeysOffError`) | `show` | 아니요 |
| `wallet-locked` | 지갑이 잠겼거나 연결이 끊김(`startCallGuard`의 `StartError` 포함) | `show` | 예 |
| `device-secret-changed` | 기기 비밀이 바뀌어 저장된 것을 못 엶 | `show` | 아니요 |
| `storage-unavailable` | 이 창에 저장할 수 없음(시크릿 창, 가득 참 등) | `show` | 아니요 |
| `start-failed` | `startCallGuard`: 그 밖의 까닭으로 시작 못 함(`StartError`) | `show` | – |

## 왜

midnight-js `submitTx`는 거래가 블록에 들어간 걸 확인한 **뒤에야** 새 비공개 상태를 저장해요. 그 사이에 탭이 닫히거나 프로세스가 죽거나 연결이 끊기면, 거래는 체인에 들어갔는데 기기엔 옛 상태가 남아요. 그 뒤 같은 상태로 하는 호출은 계속 실패해요. 투표 DApp이라면 표가 사라져요(SDK 문서에도 "Private state updates are NOT stored"라고 적혀 있어요). 일반 SDK 대조 기록은 `test/logs/devnet-F5.txt`(로컬 devnet)와 `test/logs/lab-grid-summary.txt` 5절 (a)(가짜 체인, 넘긴 뒤 끊김 15/15칸 분실)예요. 공개된 앱 네 개를 call-guard 없이 로컬 devnet에서 일부러 끊었을 때도 240회 중 126회가 잘못됐어요(상태를 잃거나 같은 일이 두 번 올라감, [시험 결과](#시험-결과)의 T1).

이 틈은 짧지 않아요. Preview에서 증명·잔액 맞추기가 끝나 거래를 지갑에 넘긴 뒤 저장까지 중앙값 약 21.5초가 걸렸어요(끊김 없는 5회, testkit 지갑). 대부분은 지갑 제출 호출이 돌아오기를 기다린 시간이고, 제출이 돌아온 뒤 저장까지는 약 0.4초였어요. 노드가 거래를 받은 시각은 기록하지 않았어요. 사람이 그 사이에 탭을 닫을 수 있는 시간이에요(정의와 정정은 한계 4).

midnight-js #807(Durable Transactions)이 이 문제를 다루고 있고, call-guard는 #807이 다루는 문제의 한 구현이에요. 공식 SDK가 이 기능을 흡수하면 그걸 쓰세요.

## 설치

아직 npm에 공개하지 않았어요. 저장소에서 꾸러미 파일(tgz)을 만들어 설치해요. 저장소 폴더 안에서 빌드하면 `node_modules/`·`dist/`가 저장소에 생기니(둘 다 `.gitignore`에 있어 커밋되지는 않아요), 저장소를 깨끗하게 두려면 꾸러미 폴더를 임시 폴더에 복사해서 빌드해요.

```sh
cp -r krkrk/call-guard /tmp/call-guard-build   # 저장소 안의 이 꾸러미 폴더를 복사(그 자리에서 해도 돼요)
cd /tmp/call-guard-build
npm install                                   # 빌드 도구(tsc 등) 설치
npm pack --pack-destination /tmp              # prepack이 dist/를 빌드하고 /tmp/proof-kit-call-guard-0.1.1-rc3.tgz를 만듦
cd <내 DApp 폴더> && npm install /tmp/proof-kit-call-guard-0.1.1-rc3.tgz
```

- `--pack-destination`은 아무 폴더나 돼요. 빼면 tgz가 꾸러미 폴더에 생겨요. 파일 이름의 `proof-kit-call-guard`는 npm이 `@proof-kit/call-guard`를 파일 이름으로 바꾼 것이고, import는 `@proof-kit/call-guard`예요.
- 필요 조건: Node 22.18 이상. peer 의존성 `@midnightntwrk/midnight-js-contracts` ^6.0.0, `@midnightntwrk/ledger-v9`. npm 7 이상은 peer 의존성을 자동으로 깔아요(DApp에 이미 있으면 그걸 써요). `node_modules`에 `@midnight-ntwrk/…`(하이픈 있는 철자, 예: `compact-runtime`)도 보이는데, midnight-js가 스스로 끌어오는 꾸러미라 정상이에요.
- 시험한 midnight-js는 6.0.x뿐이에요. `^6.0.0` 범위로 6.1 이상이 깔릴 수 있지만 그 판은 시험하지 않았어요.
- 설치 확인: `CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <일지 폴더>` (읽기만 함)

## SDK 없이 먼저 돌려 보기

지갑·증명 서버·인덱서 없이, 꾸러미 하나로 "제출 뒤 끊김 → 다시 실행 → `stored`"를 직접 볼 수 있어요. 아래를 DApp 폴더(꾸러미를 설치한 곳)에 `try-call-guard.mjs`로 저장하고 돌려요. 가짜 체인·providers·SDK가 call-guard가 실제로 부르는 것의 전부예요.

```js
// try-call-guard.mjs: midnight-js 없이 call-guard 하나만 돌려 봐요.
//   node try-call-guard.mjs cut   # 호출 → 노드가 거래를 받은 직후 프로세스 종료(끊김)
//   node try-call-guard.mjs       # 다시 실행 → reconcile()이 체인을 보고 새 상태를 저장(stored)
//   node try-call-guard.mjs call  # 끊김 없는 호출: callTx가 { txId, status, blockHeight, journal, cleanup, result, private, public } 을 돌려줌
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createCallGuard, FileJournalStore } from '@proof-kit/call-guard';

const load = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {});
const save = (f, v) => writeFileSync(f, JSON.stringify(v));
const mode = process.argv[2];

// 1) 가짜 체인(ChainReader). 노드가 받은 거래는 fake-chain.json에 있고, 인덱서처럼 답해요.
const chain = {
  async genesis() { return 'fake-genesis'; },                       // 망 이름(진짜는 0번 블록 해시)
  async observe(txIds) {                                            // 답할 수 없으면 반드시 throw
    const landed = load('fake-chain.json');
    const id = txIds.find((t) => landed[t]);
    return {
      time: new Date(),                                             // 체인 시간(진짜는 머리 블록 시각)
      network: 'fake-genesis',
      found: id ? { txId: id, status: 'SucceedEntirely', blockHeight: landed[id] } : null, // null = "없음"이라는 명시적 답
    };
  },
};

// 2) providers. call-guard가 직접 부르는 건 이 둘뿐이에요(나머지는 SDK에 그대로 넘김).
const providers = {
  privateStateProvider: {                                           // forContract(addr)가 있으면 그걸 써요
    async get(id) { return load('fake-state.json')[id] ?? null; },
    async set(id, v) { const s = load('fake-state.json'); s[id] = v; save('fake-state.json', s); },
  },
  midnightProvider: {
    async submitTx(tx) {                                            // "노드"가 받아서 바로 블록에 넣음
      const landed = load('fake-chain.json');
      landed[tx.id] = Object.keys(landed).length + 1;
      save('fake-chain.json', landed);
      if (mode === 'cut') { console.log('노드가 거래를 받음 → 여기서 프로세스를 끊어요'); process.exit(1); }
      return tx.id;
    },
  },
};

// 3) 가짜 SDK(createCallGuard의 sdk 옵션). 진짜는 midnight-js-contracts + ledger-v9를 알아서 불러와요.
const sdk = {
  async createUnprovenCallTx(_providers, o) {                       // 증명 전 거래 + 새 비공개 상태
    const cur = (await providers.privateStateProvider.get(o.privateStateId)) ?? { votes: 0 };
    return { private: { nextPrivateState: { votes: cur.votes + 1 },
      unprovenTx: { id: randomBytes(32).toString('hex'), ttl: Date.now() + 600_000 } } }; // ttl: 밀리초 시각(지금+10분)
  },
  async submitTxAsync(p, o) { return p.midnightProvider.submitTx(o.unprovenTx); }, // 증명·서명은 생략
  inspect: (tx) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }),         // 거래 번호(16진수)와 TTL(ms)
};

const guard = createCallGuard(providers, {
  journal: new FileJournalStore('./journal', 'demo-password-123'), // 비밀번호 12자 이상
  chain,                                                            // 진짜로는 indexerUri: '<인덱서 GraphQL v4 주소>'
  sdk,                                                              // 진짜로는 빼요
});

console.log('reconcile:', (await guard.reconcile()).map((r) => `${r.outcome} (${r.detail})`));
if (mode) console.log('callTx:', await guard.callTx({ contractAddress: 'c1', privateStateId: 'ps1', circuitId: 'vote', args: [] }));
console.log('비공개 상태:', await providers.privateStateProvider.get('ps1'), '/ 일지:', (await guard.pending()).entries.length, '건');
```

실제 출력(0.1.1-rc3 꾸러미 tgz를 새 폴더에 설치해 돌림, Node 22.23. `node test/pack/smoke.mjs`는 README.en.md의 같은 예시를 영어 출력으로 돌려요. `callTx:` 줄은 한 줄로 줄였고 txId는 매번 달라요):

```text
$ node try-call-guard.mjs cut
reconcile: []
노드가 거래를 받음 → 여기서 프로세스를 끊어요
$ node try-call-guard.mjs
reconcile: [ 'stored (landed in block 1; saved)' ]
비공개 상태: { votes: 1 } / 일지: 0 건
$ node try-call-guard.mjs call
reconcile: []
callTx: { txId: 'fa2c6f11…63bc823', status: 'SucceedEntirely', blockHeight: 2, journal: 'removed', cleanup: [], result: undefined, private: { result: undefined, nextPrivateState: { votes: 2 } }, public: { txId: 'fa2c6f11…63bc823', status: 'SucceedEntirely', blockHeight: 2 } }
비공개 상태: { votes: 2 } / 일지: 0 건
```

- 이 예시에는 `providers.config.ttlSeconds`가 없어요. 진짜 midnight-js는 `ttlSeconds`(초)로 거래의 TTL을 정하고, call-guard는 그 거래에서 TTL을 밀리초 시각으로 읽어요. 이 예시에서는 가짜 SDK가 거래를 직접 만들면서 TTL을 밀리초 시각(`Date.now() + 600_000`, 지금부터 10분)으로 넣고 `inspect`가 그 값을 돌려줘서 `ttlSeconds`가 필요 없어요. `ttlSeconds: 600`과 `ttl: Date.now() + 600_000`은 같은 10분이에요.

첫 실행은 거래가 "체인"에 들어간 뒤 저장 전에 죽어요. 이 가짜 체인에서는 일지가 없으면 여기서 `votes: 1`을 잃어요(일반 SDK도 확정을 본 뒤에 저장해요). 다시 실행하면 일지와 체인을 맞춰 `stored`가 돼요. 다시 하려면 `journal/`, `fake-chain.json`, `fake-state.json`을 지워요. `MemoryJournalStore`(메모리 일지)는 프로세스가 끝나면 사라지니, 재시작을 흉내 내려면 위처럼 `FileJournalStore`를 써요.

다른 결과도 이 예시를 한두 줄 고쳐서 볼 수 있어요(새로 하기 전에 위 파일 셋을 지워요).

- `dropped`: 가짜 SDK의 `submitTxAsync` 첫 줄에 `if (mode === 'precut') process.exit(1);`을 넣고 `node try-call-guard.mjs precut`(노드에 넘기기 전 끊김) → `node try-call-guard.mjs`. `reconcile: [ 'dropped (never handed to the node)' ]`, 비공개 상태 `null`, 일지 0건이에요.
- `offline`: `chain.observe` 첫 줄에 `if (process.env.DOWN) throw new Error('fetch failed');`를 넣고 `node try-call-guard.mjs cut` → `DOWN=1 node try-call-guard.mjs`. `reconcile: [ 'offline (no answer from the chain: fetch failed)' ]`이고 일지 1건이 남아요. `DOWN` 없이 다시 실행하면 `stored`예요.

가짜를 진짜로 바꿀 때:

| 가짜 | 진짜 |
|---|---|
| `chain` | 빼고 `indexerUri`(인덱서 GraphQL v4 주소)를 줘요. 직접 만든 리더를 쓸 때의 규칙은 아래 "`chain` 모양" |
| `providers.privateStateProvider` | midnight-js 비공개 상태 공급자(`get(id)`/`set(id, 값)`, 또는 `forContract(주소)`가 그걸 돌려줌) |
| `providers.midnightProvider.submitTx` | 지갑(midnight-js `midnightProvider`). call-guard는 이 호출 하나만 감싸서 보내기 **직전에** 거래 번호와 TTL을 일지에 적어요 |
| 나머지 providers | 가짜에는 없지만 진짜에선 midnight-js가 써요(`zkConfigProvider`, `proofProvider`, `walletProvider`, `publicDataProvider`, `config`). call-guard는 그대로 넘겨요 |
| `sdk` | 빼요. call-guard가 `createUnprovenCallTx`·`submitTxAsync`(midnight-js-contracts)와 `Transaction`(ledger-v9)을 불러와요 |
| `callTx`의 `contractAddress: 'c1'`, `args: []` | 진짜 계약 주소와 회로 인자, 그리고 `compiledContract`(아래 "Node" 참고) |

## 쓰는 법

전제 네 가지:
- `createCallGuard`에 `indexerUri`(인덱서 GraphQL v4 주소) 또는 `chain`을 꼭 줘요. "안 들어간 거래"는 기기 시계가 아니라 체인 시간으로만 판정해요.
- `providers.config.ttlSeconds`가 있어야 해요. midnight-js 6이 거래 TTL을 여기서 정하고, call-guard는 TTL 없는 거래를 보내지 않아요. 짧게(예: 600초) 잡기를 권해요. `pending`(인덱서가 "아직 없음"이라고 답함)인 호출은 체인 시간이 TTL + 여유를 넘으면 `dropped`로 풀려서, 같은 상태의 다음 호출을 막는 시간이 짧아져요. 단 `offline`(체인에 못 물음)은 연결이 돌아올 때까지, `conflict`·`undecidable`은 사람이 정할 때까지 막아요. 이 둘은 TTL과 상관없어요. **마감이 있는 회로**(투표 공개, 경매 마감)는 TTL + 여유를 마감까지 남은 시간보다 짧게 잡아요. 앞 호출이 `pending`이면 그동안 같은 상태의 다음 호출(예: 공개)이 막혀요.
- **비공개 상태는 평범한 값이어야 해요**(I26): `null`, 불리언, 문자열, 유한한 수, `bigint`, `Uint8Array`, 그리고 이것들을 담은 배열·평범한 객체. `Map`·`Set`·`Date`·클래스 인스턴스·`Buffer`·다른 TypedArray·`NaN`·`Infinity`·객체 안의 `undefined`가 있으면 `callTx`가 **아무것도 보내기 전에** `JournalValueError`(`e.path`가 자리를 알려 줌, 예: `nextPrivateState.votes`)를 던져요. 일지가 이런 값을 정확히 되살리지 못해(예전에는 `Map`이 조용히 `{}`가 됐어요) 착지한 새 상태를 잃거나 망가뜨릴 수 있기 때문이에요. 상태를 평범한 객체·배열로 바꿔 저장하세요: `Map` → `[[k, v], …]`나 문자열 열쇠 객체, `Set` → 배열, `Date` → `getTime()` 수, `Buffer` → `new Uint8Array(buf)`, `undefined` 칸 → 지우거나 `null`. 열쇠가 `$b`나 `$u` 하나뿐인 객체도 일지 표지와 겹쳐서 거부해요.
  - 끼우기 전에 `assertJournalable(await provider.get(id))`로 확인하세요(지금 저장된 상태가 범위 안인지 한 번에 알려 줘요). 공식 Level 비공개 상태 공급자는 `Buffer`와 객체 안의 `undefined` 칸을 정확히 되살리지만 call-guard는 둘 다 거부해요: `Buffer`는 `new Uint8Array(buf)`로, `undefined` 칸은 지우거나 `null`로 바꿔 저장하세요.
- **계정이 둘 이상이면 `scope`를 넘겨요**(I27). 일지 저장소(같은 IndexedDB 이름·비밀번호, 같은 폴더)를 여러 계정이 볼 수 있으면 `scope`가 꼭 있어야 해요. 없으면 계정 B의 `reconcile()`이 계정 A의 후보를 B의 저장소에 저장할 수 있어요(두 계정의 시작 상태가 같을 때; 가짜 SDK로 재현, `test/settle.unit.ts` "I27 repro without scope"). 한 번 넘기기 시작하면 계속 넘겨요: `scope` 있는 항목은 `scope` 없는 guard에게도 `foreign`이에요.
  - **계정이 바뀌면 providers와 guard를 새로 만들어요**(I28). 지갑·제출자(`midnightProvider`)·비공개 상태 저장소가 모두 guard를 만든 계정에 묶여 있어야 해요. 저장소 객체 하나가 지갑의 "지금 계정"을 따라가면 `scope`만으로는 못 막아요. 그런 저장소를 꼭 써야 하면 `scopeNow`(지금 계정을 돌려주는 함수)를 같이 줘요. 그러면 다른 계정이 지금 계정일 때는 읽지도 쓰지도 않고(`foreign`), 증명 중에 계정이 바뀌면 제출하지 않아요(`NotSentError`, I28-1b). 아래 "브라우저"의 `connect()` 예시처럼 계정 하나로 모두 만드는 함수 하나를 두면 쉬워요.
  - **`scope`가 다르면 비공개 상태 저장소도 달라야 해요**(양방향 전제). 한 저장소를 두 `scope`가 쓰거나(같은 계정에 `scope` 값을 `id-1` → `id-2`로 바꿈), `scope` 있는 guard와 없는 guard가 같이 쓰면(`scope`를 주다가 뺌) 일지 키가 달라 서로 막지 못해서, 한 비공개 상태에 열린 호출이 둘이 돼요. 두 후보가 같으면 둘째 정리가 `stored`("already saved")로 조용히 지나가고, 다르면 `conflict`예요(Fable F4 탐침 P1·P2). call-guard는 이것을 코드로 막지 않아요: 일지만으로는 두 `scope`가 같은 저장소를 쓰는지(잘못 씀) 다른 저장소를 쓰는지(두 계정, 바른 쓰임) 가를 수 없어요. 그러니 같은 계정의 `scope` 값을 바꾸거나 `scope`를 빼려면 **먼저 옛 설정으로 `reconcile()`해서 일지를 비우세요**(`pending()`이 빈 것을 확인). 반대 방향(`scope` 없던 항목이 남은 채 `scope`를 주기 시작함)은 막아요(한계 14, 아래 "계정 이전 절차").

`chain` 모양(`ChainReader`, 직접 만들 때):

```ts
interface ChainReader {
  // 이 거래 번호들에 대한 명시적인 답 하나. 답을 못 받으면(HTTP 오류, 시간 초과, 이상한 데이터) 반드시 throw.
  observe(txIds: string[]): Promise<{
    time: Date;      // 체인 시간(머리 블록 시각). 거래 조회보다 먼저 읽은 값이어야 해요(docs/INVARIANTS.md I1)
    found: { txId: string; status: 'SucceedEntirely' | 'FailFallible' | 'FailEntirely'; blockHeight?: number } | null; // null은 "없음"이라는 명시적 답일 때만
    network?: string; // 같은 답에서 읽은 0번 블록 해시. 빠지면 망이 적힌 항목은 계속 offline
    origin?: { hash: string; time: Date } | null; // 선택: 같은 답에서 읽은 1번 블록(체인 인스턴스, I14). 아직 없으면 null(1번 블록을 적은 항목은 그동안 offline)
  }>;
  genesis(): Promise<string>; // 0번 블록 해시. 캐시하지 않아요
  identity?(): Promise<{ network: string; origin?: { hash: string; time: Date } | null }>; // 선택: 0번·1번 블록을 한 요청으로. 있으면 새 항목에 1번 블록 해시를 적어, 같은 제네시스로 다시 만든 망(로컬 devnet down + up)의 옛 항목을 foreign으로 봐요
}
```

`indexerUri`를 주면 call-guard가 이 규칙대로 만든 리더(`indexerChain`)를 써요.

### Node

```ts
import { createCallGuard, FileJournalStore, PendingCallError, RefusedCallLandedError, WalletRefusedError, CallNotStoredError, InvariantError, wasNotSent } from '@proof-kit/call-guard';

const providers = { /* 기존 midnight-js providers */ config: { networkId: 'preview', ttlSeconds: 600 } }; // 로컬 devnet은 'undeployed'
const guard = createCallGuard(providers, {
  journal: new FileJournalStore('./call-guard-journal', password), // 비밀번호 12자 이상. 짧으면 여기서 Error
  indexerUri: 'https://indexer.preview.midnight.network/api/v4/graphql', // 로컬 devnet: 'http://localhost:8088/api/v4/graphql'
});

const results = await guard.reconcile(); // 앱 시작 때 한 번: 지난번에 끊긴 호출 정리
// results: [{ key, entry?, outcome, detail, ms, retryAfterMs?, journal, storedHash? }, ...]. 정리할 게 없으면 [].

try {
  const found = await guard.callTx({ compiledContract, contractAddress, circuitId, privateStateId, args }); // submitCallTx 대신
  // found: { txId, status: 'SucceedEntirely', blockHeight, journal, cleanup, result, private, public }. 새 비공개 상태까지 저장된 뒤에만 돌아와요
  if (found.journal !== 'removed' || found.cleanup.length) log(found.journal, found.cleanup); // 저장은 끝남. 일지 정리만 덜 됨: 다음 reconcile()이 마저 함
} catch (e) {
  if (e instanceof RefusedCallLandedError) showDone(e.settled);                   // 보내지 않음: 지갑이 거절했다던 앞 호출이 결국 착지함(이미 됨, 다시 하지 않음)
  else if (e instanceof PendingCallError) showBusy(e.message, e.settled);          // 보내지 않음: 같은 상태에 진행 중이거나 정리 안 된 호출 있음(e.settled: 앞 호출을 정리해 본 결과)
  else if (e instanceof CallNotStoredError) showPending(e.outcome, e.retryAfterMs); // 노드에 넘겼지만 아직 저장 전. 일지가 지킴(dropped 제외)
  else if (e instanceof InvariantError) throw e;                                    // call-guard 버그: 아무것도 지우지 않고 멈춤. 일지는 남음
  else if (e instanceof WalletRefusedError) showRefused(e); // 지갑이 거절했다고 답함(e.cause.code 'Rejected'). 항목은 e.refusedEntry로 남음. 같은 guard로 다시 하면 앞 호출을 먼저 물음. wasRefused(e)로 갈라도 됨(wasNotSent는 거짓)
  else if (wasNotSent(e)) showNotSent(e); // 노드에 넘기지 않았음이 확인됨(인덱서 못 닿음, 증명·지갑 오류, 일지 못 읽음 등). 새 요청을 권해도 됨
  else showCheckAgain(e); // 넘겼는지 모름: 새 요청을 권하지 말고 reconcile()만
}
```

- **새 요청을 권해도 되는 것은 `wasNotSent(e)`가 참일 때와 결과가 `dropped`일 때, 그리고 `wasRefused(e)`가 참이고 같은 guard로 다시 할 때뿐이에요**(I35). **예외는 `RefusedCallLandedError`예요:** 이번 호출은 안 보냈으니 `wasNotSent`가 참이지만 앞 거래가 이미 들어갔어요. 새 요청을 권하지 말고 "이미 됐어요"를 보여요. `wasNotSent`는 이 호출의 바이트가 노드에 가기 **전에** 난 오류에만 참이에요. `PendingCallError`·`CoinConflictError`·`JournalValueError`·`JournalUnreadableError`도 참이에요. 노드에 넘기기 전에 난 남의 오류(인덱서, 증명, 지갑, 일지 쓰기)는 같은 문장의 `NotSentError`로 감싸 나오고, 원래 오류는 `e.cause`에 있어요. `midnightProvider.submitTx` 안에서 지갑이 **명시적으로 거절**한 것(`type: 'DAppConnectorAPIError'`이고 `code`가 `Rejected` 또는 `PermissionRejected`)은 `WalletRefusedError`예요. **`NotSentError`가 아니고, `wasNotSent(e)`는 거짓, `wasRefused(e)`가 참이에요.** 지갑이 바이트를 넘긴 **뒤에** 거절이라고 답할 수 있어서 그 항목은 **지우지 않고** 거절 표시(`refused`)를 적어 `e.refusedEntry`로 남겨요. TTL + 여유(`e.settlesAfter`)까지 체인에서 정하고 다시 보내지 않아요(I47). 다음 호출을 막지는 않아요: 같은 guard의 다음 `callTx`·`open()`이 먼저 그 항목을 체인에 묻고, 착지했으면 보내지 않고 `RefusedCallLandedError`(`PendingCallError`의 하위, `settled`가 보통 `stored`)를 던져요. 거절 바로 뒤라 아직 안 보일 수 있으면, 새 바이트가 나가기 직전에 거절부터 30초(`refusedSettleMs`)가 찰 때까지 계속 물어요. 그래서 "다시 해도 괜찮아요"는 **같은 일지를 쓰는 guard로** 다시 할 때만 맞는 말이에요(다른 기기·지운 일지로 다시 하면 이 확인이 없어요). 지갑의 오류가 `e.cause`예요("취소했어요"를 보일 수 있음). 지갑이 다른 모양으로 거절을 알리면 앱의 `submitTx`가 `NotSentError`를 던지면 같아요. `type` 없는 `{ code: 'Rejected' }`는 거절로 읽지 않아요: 모호한 쪽(`CallNotStoredError`, `pending`, `cause` 있음)이라 TTL + 여유까지 기다려요. 앱이 확실히 안 보낸 것을 알면 `NotSentError`를 던져요. 넘겼을 수 있는 지갑 오류(`Disconnected`, `InternalError`, `InvalidRequest`, 전송 오류)는 `CallNotStoredError`(`pending` 등)이고, 그 오류가 `e.cause`, 언제까지 기다리는지가 `e.settlesAfter`예요(`watch()`가 그때 정리). `CallNotStoredError`와 `InvariantError`는 거짓이에요. 그 밖에는 `reconcile()`만 다시 해요. 같은 요청을 두 번 보내면 두 번 반영되는 계약이면 아래 "같은 요청을 두 번 보내면" 절도 읽어요.
- 성공 값의 `journal`은 일지 정리 결과예요: `removed`(지움), `kept`(지우기 실패, 다시 읽어 남은 것을 확인함), `unknown`(지웠는지 확인 못 함). 셋 다 새 상태는 저장된 뒤라 `stored`예요. `kept`·`unknown`이면 다음 `reconcile()`이 쓰기·제출 없이 일지만 정리해요(I31). `cleanup`은 끝난 뒤 실패한 정리 단계(지금은 프로세스 간 잠금 해제 실패) 목록이고, 결과를 바꾸지 않아요(I30, `warning` 사건도 나감).
- **저장 뒤의 앱 뒤처리는 call-guard가 다시 해 주지 않아요.** 끊긴 호출을 `reconcile()`이 `stored`로 저장해도, 앱이 `submitCallTx` 뒤에 하던 일(화면 캐시, "내 기록" 목록, 알림)은 아무도 다시 안 해요. 뒤처리는 비공개 상태에서 다시 계산하거나, 두 번 해도 같게 짜요.
- `reconcile()`은 끊긴 호출이 착지했으면 그 자리에서 새 비공개 상태를 저장해요. 그래서 명령마다 시작할 때 부르면 `state` 같은 읽기 전용 명령에서도 저장이 일어날 수 있어요.
- 인덱서 주소: 시험에 쓴 값은 Preview `https://indexer.preview.midnight.network/api/v4/graphql`, 로컬 devnet(이 저장소의 `test/devnet/devnet.yml`, 인덱서 포트 8088) `http://localhost:8088/api/v4/graphql`이에요. DApp이 midnight-js `indexerPublicDataProvider`에 넘기는 http 주소(웹소켓 `…/ws`가 아닌 쪽)와 같은 값이에요. 다른 망의 주소는 그 망의 Midnight 안내에서 찾아요.
- `compiledContract`: call-guard가 만드는 게 아니라 DApp이 이미 `submitCallTx`에 넘기던 값을 그대로 넘겨요. 시험에서는 compactc가 만든 계약 꾸러미로 `CompiledContract.make('Voting', Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(zk폴더))`(`@midnightntwrk/midnight-js-protocol/v9/compact-js`)를 썼어요. 만드는 법은 midnight-js·Compact 문서 몫이에요.

투표 DApp(일반 midnight-js CLI, `submitCallTx`를 부르는 곳 하나)에 실제로 끼운 변경의 `git diff --stat`은 소스 파일 추가 15줄, 삭제 3줄이에요(import 1, guard 만들기 4, `reconcile()` 1, `submitCallTx` 줄과 그 결과를 찍던 줄 −2를 try/catch 8줄로: `PendingCallError`·`CallNotStoredError` 분기, 나머지는 `throw e`. 결과 모양이 `{ public: { status } }`에서 `{ txId, status, blockHeight }`로 바뀌어 결과 줄도 고쳐야 했어요. 권장값 `ttlSeconds` 3600→600 +1/−1). `ttlSeconds`를 그대로 두면 추가 14줄, 삭제 2줄이고, `package.json`은 의존성 1줄 추가예요. 화면 처리 코드와 일지 비밀번호를 고르고 보관하는 코드는 빼고 센 숫자예요. 줄별 diff는 꾸러미에는 없고 저장소의 [`packages/call-guard/test/logs/adopt-diff-F.txt`](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/test/logs/adopt-diff-F.txt)에 있어요. 이 숫자는 0.1.0 때 잰 것이고, 0.1.1 꼴은 `wasNotSent` 분기 한 줄과 `scope` 한 줄이 더 붙어요(다시 재지 않았어요). 어느 DApp에나 쓰는 짧은 꼴(0.1.1-rc1 + B 묶음, 손으로 센 추가 15줄, 삭제 1줄; `findDeployedContract` 핸들을 `guard.wrap()`으로 감싸면 호출하는 곳은 그대로라 둘째 호출부터는 0줄, `submitCallTx`를 바꾸는 꼴은 호출마다 +1/−1)은 [`test/pack/ADOPT.md`](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/test/pack/ADOPT.md)에 있어요.

### 브라우저

```ts
import { createCallGuard, IndexedDbJournalStore } from '@proof-kit/call-guard/browser';

// 계정 하나로 지갑·제출자·비공개 상태 저장소·guard를 함께 만들어요. 계정이 바뀌면 이 함수를 다시 불러요.
async function connect(account) {
  const providers = await makeProviders(account); // 앱 코드(이름은 예시): 이 계정에 묶인 walletProvider·midnightProvider·privateStateProvider
  const guard = createCallGuard(providers, {
    journal: new IndexedDbJournalStore('my-dapp', password),
    indexerUri: INDEXER_GRAPHQL_URL,                     // 위 "Node"의 인덱서 주소와 같음
    scope: providers.walletProvider.getCoinPublicKey(), // 계정마다 일지를 나눔 (I27)
    // scopeNow: () => currentCoinPublicKey(),         // 저장소나 제출자가 지갑의 지금 계정을 따라갈 때만 (I28)
  });
  // 앱에 열린 flow 의도가 있으면, 아래 reconcile()·watch()보다 먼저 await flow.resume(key) (flow/README.md)
  await guard.reconcile(); // 이 계정의 끊긴 호출 정리
  return { providers, guard };
}

let session = await connect(currentAccount);
onAccountChange(async (account) => { session = await connect(account); }); // 진행 중인 호출은 옛 session의 계정으로 끝까지 가요
// 이후 session.guard.callTx(...)는 Node와 같음
```

`scope`에는 지금 계정을 가리키는 값을 넣어요. 권장 값은 `walletProvider.getCoinPublicKey()`예요(midnight-js가 비공개 상태 저장소의 `accountId`로 쓰는 값이고, midnight-js 6에서는 동기 함수). 앱에 계정 id가 따로 있으면 그것도 돼요. 비밀 값이 아니에요: 사건과 `pending()`에도 나와요. Node에서도 같은 옵션이에요. 계정을 바꿀 때 진행 중인 호출의 일지는 그 계정의 `scope`로 남아 있다가, 그 계정으로 돌아와 `connect()`할 때 정리돼요.

- 보안 컨텍스트(https 또는 localhost)가 필요해요. WebCrypto, Web Locks, `randomUUID`를 써요.
- 탭 사이 겹침은 Web Locks로 막아요. 같은 상태에 두 탭이 동시에 호출하면 하나만 통과해요.
- **일지가 브라우저에서 지워질 수 있어요.** 시크릿 창은 창을 닫으면 지워지고, Safari는 한동안 안 쓴 사이트의 저장소를 지울 수 있고, 저장 공간이 모자라면 브라우저가 지울 수 있어요. 일지가 지워지면 끊긴 호출을 되살리지 못해요. call-guard는 `navigator.storage.persist()`를 부르지 않아요. 필요하면 앱이 불러요. 시험은 데스크톱 Chromium 한 판뿐이에요.
- 꾸러미 쪽이 아니라 DApp 쪽에서 준비할 것(실제 devnet 브라우저 시험에서 확인): Midnight WASM 꾸러미를 묶는 번들러 설정(vite-plugin-wasm 같은 것), 브라우저용 비공개 상태 저장소(midnight-js에 기본 제공 없음), 브라우저에서 읽는 ZK 설정 공급자. 시험에서 쓴 대용품은 꾸러미에 없고 저장소의 `packages/call-guard/test/browser-devnet/`에 있어요.

### `callTx`가 돌려주는 것과 던지는 것

| 결과 | 뜻 | 일지 | 비공개 상태 |
|---|---|---|---|
| 값 `{ txId, status: 'SucceedEntirely', blockHeight, journal, cleanup, result, private, public }` | 체인에 완전히 들어갔고 새 상태를 저장함. `result`는 회로의 반환값, `private`은 `{ result, nextPrivateState }`(저장한 상태의 사본), `public`은 SDK가 빌드에서 준 공개 호출 정보(예: `nextContractState`)에 체인의 `txId`·`status`·`blockHeight`를 더한 것(B2) | 지움(`journal`이 `kept`면 다음 `reconcile()`이 지움, `unknown`이면 지워졌는지 확인 못 함, I31) | 새 상태 |
| `PendingCallError` | 보내지 않음(`wasNotSent` 참). 같은 (계약, 비공개 상태)에 다른 호출·정리가 진행 중이거나, 앞선 호출이 아직 정리되지 않음. `callTx`는 자리에 남은 앞 호출을 먼저 한 번 정리해 보고(B1, 아래), 그래도 자리가 비지 않을 때(또는 앱의 `stopAfterLanded`가 멈추라고 했을 때(R5), 또는 `holdUntold`에서 같은 요청이 이미 들어갔고 아무도 못 들었을 때(I50, `settled.reason: 'landed-untold'`))만 이 오류예요. `e.settled`에 그 정리 결과(`reconcile()` 결과와 같은 모양, `conflict`·`undecidable`이면 `storedHash`)가 있어요. 잠금이 바빴으면 `settled`가 없어요 | 앞 호출의 것: 정리 결과대로. 이 호출의 것: 만들지 않음 | 앞 호출이 착지했으면 그 상태가 저장될 수 있음. 이 호출은 그대로 |
| `RefusedCallLandedError`(`PendingCallError`의 하위) | 보내지 않음(`wasNotSent` 참). 이 비공개 상태에서 지갑이 거절했다던 앞 호출이 결국 착지했어요(S8, I35). `e.entry`가 그 거절된 호출, `e.settled`가 그 정리 결과(보통 `stored`: 그 상태가 저장됨). 같은 동작을 한 번 더 원할 때만 다시 불러요 | 거절된 호출의 것: 정리 결과대로(`stored`면 지움). `reconcile()`·`watch()`가 먼저 정리해 표식만 남았어도 한 번은 이 오류로 멈추고 그때 표식을 지워요. 이 호출의 것: 만들지 않음 | 거절된 호출의 새 상태 |
| `CallNotStoredError` | 노드에 넘긴 뒤 저장하지 못함(`wasNotSent` 거짓: 새 요청을 권하지 말고 `reconcile()`). `outcome`은 `pending`·`offline`·`dropped`·`undecidable`·`conflict`·`foreign`·`busy` 중 하나(아래 결과 9종), `retryAfterMs`는 `pending`일 때 다시 볼 때까지의 시간(일지의 바이트를 다시 보낼 수 있는 새 호출이면 길어야 30초, 아니면 TTL + 여유까지. 언제까지 걸릴 수 있는지는 `settlesAfter`), `storedHash`는 `conflict`·`undecidable`일 때 판정에 쓴 저장값(`resolve`에 넘김), `cleanup`은 실패한 정리 단계, `reason`은 이유를 기계가 읽는 꼴(아래 "`reason` 칸"), `fault`는 정리가 던진 오류의 이름(예: 저장소가 다른 망의 것이면 `VaultNetworkError`. `offline`이지만 기다려도 안 풀리는 것을 갈라요) | `e.journal`이 말함: 다시 읽어 그 항목이 있으면 `kept`, 없거나 못 읽으면 `unknown`(예: 일지 폴더가 지워짐, 이유는 `detail`; 그 항목이 없으면 `reconcile()`도 정리 못 함), `dropped`는 `removed`. 제출이 오류로 끝났으면 그 원래 오류가 `e.cause` | 그대로 |
| `CoinConflictError` | Node에서 `coinCheck: true`일 때, 같은 지갑의 다른 진행 중 거래와 같은 코인을 써서 보내지 않음(`wasNotSent` 참) | 지움 | 그대로 |
| `JournalUnreadableError` | 이 상태의 일지 항목을 복호화하지 못함(비밀번호 틀림, 파일 손상). 고치거나 `discard()`할 때까지 이 상태의 호출이 막혀요(`wasNotSent` 참) | 그대로 | 그대로 |
| `JournalValueError` | 저장된 상태나 새 상태에 일지가 정확히 되살리지 못하는 값(`Map`·`Set`·`Date`·클래스 인스턴스 등)이 있어 **보내지 않음**(I26). `e.path`가 자리(예: `nextPrivateState{#1}[0]`), `e.kind`가 종류. `{#n}`은 그 객체의 n번째 열쇠예요: 열쇠 이름은 비밀일 수 있어 적지 않아요(`Object.keys(상태)[n - 1]`로 찾아요). 상태를 평범한 객체·배열로 바꾸세요(위 전제 셋째) | 지움 | 그대로 |
| `InvariantError` | 불변 조건 위반(버그). 아무것도 지우지 않고 멈춤. 다음 `reconcile()`이 체인으로 정해요 | 남김 | 그대로 |
| `WalletRefusedError`(`NotSentError`가 아님: `wasNotSent` **거짓**, `wasRefused` 참) | 제출 때 지갑이 거절했다고 답함(`type: 'DAppConnectorAPIError'`, `Rejected`·`PermissionRejected`, 또는 앱의 `submitTx`가 던진 `NotSentError`). 메시지는 "the wallet refused to send…", 지갑의 오류는 `e.cause`. `entry` 칸은 없고(앱이 `entry`를 "다른 호출이 자리를 쥠"으로 읽으니) 남긴 항목은 `e.refusedEntry`, `e.settlesAfter`까지 정해요. 새 요청을 권해도 되지만 **같은 guard로**: 그 guard가 먼저 앞 호출을 물어요 | **남김**(`refused` 표시, 다음 호출이 옆 `<자리>.r.<id>`로 옮김). 거절을 적지 못하면 이 오류가 아니라 `CallNotStoredError` | 그대로(앞 호출이 착지하면 그 상태가 저장됨) |
| `NotSentError`(그 밖의 오류, `wasNotSent(e)` 참) | **노드에 넘기기 전에** 실패: 인덱서 못 닿음, 앞을 잘라 낸 인덱서(block 1이 없음: "Point indexerUri at an indexer with the whole chain"), 증명·witness 오류, TTL 없는 거래, 초 단위로 보이는 TTL(`< 1e12`), 지금 계정이 `scope`와 다름(`scopeNow`), 거절된 앞 호출을 마지막에 물을 수 없음, 비공개 상태 저장소가 다른 망의 것(vault의 `VaultNetworkError`, I48: 증명 전에 물어요) 등. 원래 오류는 `e.cause`예요. 이 호출은 노드에 가지 않았으니 새 요청을 권해도 돼요 | 지움(또는 만들지 않음) | 그대로 |
| 그 밖의 값(`wasNotSent(e)` 거짓) | 넘겼는지 알 수 없음(예: 원시값을 던진 경우). 새 요청을 권하지 말고 `reconcile()`만 다시 해요 | 모름 | 모름 |

**인덱서에 못 닿을 때.** `callTx`는 일지에 아무것도 만들기 전에 인덱서에 망(0번 블록 해시)을 먼저 물어요. 그래서 인덱서가 꺼져 있으면 증명도 하지 않고 바로 인덱서 쪽 오류를 던져요. `PendingCallError`도 `CallNotStoredError`도 아니에요. 0.1.1부터는 `NotSentError`로 감싸 나와요: 메시지는 아래와 같고, 원래 오류는 `e.cause`(예: `e.cause.cause.code === 'ECONNREFUSED'`)이고, `wasNotSent(e)`가 참이에요. 아래 메시지는 0.1.0 꾸러미를 새 폴더에 설치해 확인한 값이에요(0.1.1-rc1에서는 같은 메시지가 감싸여 나오는 것을 단위 시험으로만 봤어요):

| 상황 | `callTx`가 던지는 것 |
|---|---|
| 연결 거부(서버 없음) | `fetch failed` (원래 오류 `TypeError`, 그 `cause.code === 'ECONNREFUSED'`) |
| 주소 이름을 못 찾음 | `fetch failed` (원래 오류 `TypeError`, 그 `cause.code === 'ENOTFOUND'`) |
| 응답 없음(`lookupMs`, 기본 10초) | `The operation was aborted due to timeout` (원래 오류 `TimeoutError` DOMException) |
| HTTP 오류 | `Error: indexer HTTP 500` 같은 것 |
| GraphQL 오류·이상한 답 | `Error: indexer error: …`, `Error: indexer returned no …` |

이 경우는 앞선 호출이 정리되지 않은 상태라도 같아요(인덱서를 먼저 묻기 때문에 `PendingCallError`보다 먼저 나요). 노드에 넘긴 **뒤에** 인덱서가 끊기면 `CallNotStoredError`(`outcome: 'offline'`)이고 일지는 남아요. 다른 API는 이렇게 돼요:

- `reconcile()`: 던지지 않아요. 제출된 항목마다 `offline`(`detail: 'no answer from the chain: fetch failed'`)을 돌려주고 일지를 남겨요. 일지가 비었으면 `[]`.
- `resolve()`: `Error('call-guard: cannot ask the chain, so nothing is changed: …')`. 아무것도 안 바뀌어요.
- `discard(key, { id })`: 읽히는 항목이면 인덱서 오류를 그대로 던지고 아무것도 안 바뀌어요(망을 먼저 묻기 때문). 키에 항목이 없으면 묻지 않고 `null`, 읽을 수 없는 항목의 `discard(key)`는 묻지 않고 지워요.

### 사건과 나머지 API

- 오류와 사건(`onEvent`: `journal`, `beforeSubmit`, `submitted`, `settled`, `resolved`, `warning`)에는 `EntryInfo`가 붙어요(`warning`은 키와 `code`(`'hold-release-failed'` 또는 `'invariant'`)만). `settled`에는 `journal` 칸, `conflict`·`undecidable`이면 `storedHash`, 이유가 있으면 `reason`도 있어요. 일지 항목에서 새 비공개 상태(평문)를 뺀 고정 사본이에요. `scope`(있으면)도 들어 있어요. 화면에서 지금 계정의 항목만 보이려면 `entry.scope === myScope`로 걸러요.
- 옵션 `scope?: string`(기본 없음): 이 guard의 계정. 항목에 적고 일지 키에 섞어요. 항목의 `scope`가 다르면 `foreign`(저장·삭제 안 함), `resolve()`·`discard()`는 거부. 다른 계정의 항목은 `discard(key, { force: true, reason, allowOtherScope: true })`로만 지울 수 있고(0.1.0-rc5부터; `force`만으로는 거부), 그때는 다른 망 항목·손상된 항목 규칙 그대로예요. 빈 문자열은 오류. `scope` 없이 적힌 항목도 `scope` 있는 guard에게는 `foreign`이에요(I29, 0.1.1).
- 옵션 `scopeNow?: () => string | Promise<string>`(기본 없음, `scope`가 있어야 함): 저장소·지갑이 **지금** 가리키는 계정. 주면 `callTx`는 시작할 때와 제출 직전에 지금 계정이 `scope`인지 보고, 아니면 보내지 않아요(`NotSentError`). `reconcile`·`resolve`는 저장소를 읽고 쓰기 직전에 보고, 다른 계정이면 읽기·쓰기 없이 `foreign`(항목 남김), 함수가 던지면 `offline`이에요. 쓰는 도중 바뀌면 `InvariantError('I28')`이고 항목은 남아요. providers를 계정마다 새로 만들면 필요 없어요.
- `guard.reconcile()`: 일지의 항목마다 `{ key, entry?, outcome, detail, ms, retryAfterMs?, journal, storedHash?, chainTime?, settlesAfter?, reason?, fault? }`를 담은 배열을 돌려줘요(`unreadable`이면 `entry` 없음). 결과 값은 아래 9종이에요. `storedHash`는 `conflict`·`undecidable`일 때만 있고 `resolve`에 넘겨요. **`[]`는 지금 열린 항목이 없다는 뜻일 뿐, 방금 한 작업이 됐다는 증거가 아니에요**(I33).
- **거절됐다던 호출이 착지했으면** `reconcile()`은 `outcome: 'stored'`, `reason: 'refused-landed'`, `journal: 'kept'`를 줘요. 상태는 저장됐고, 항목은 **사용자에게 알릴 때까지** 표식(`entry.landed`)으로 남아서 새로고침 뒤에도 계속 나와요. 다음 `callTx`·`open()`은 보내지 않고 `RefusedCallLandedError`로 한 번 멈춰요(그때 표식을 지움). 앱이 먼저 알렸으면 `guard.acknowledge(key, { id: r.entry.id })`로 지워요: 사람이 본 다음에만 부르세요(`onChange`에서 바로 부르면 표식이 없는 것과 같아요). 시작 길에서는 권고의 `acknowledge()`예요.
- `guard.pending()`: 지금 일지에 있는 항목 `{ entries: EntryInfo[], unreadable: { key, error }[] }`(읽기만 함).
- `guard.resolve(key, 'store' | 'drop' | { set }, seen)`: `conflict`·`undecidable`을 개발자가 정해요. `seen = { id: r.entry.id, storedHash: r.storedHash }`는 화면에 보여 준 그 결과(`reconcile()` 결과나 `CallNotStoredError`)에서 가져와요. **세 행동 모두 둘 다 필수예요**(`drop`도: "지금 저장된 값을 둔다"는 결정이라 그 값이 바뀌면 낡은 결정이에요, I32). 잠금 안에서 항목 id와 저장값을 다시 보고, 체인이 착지를 보여 주는지, 지금도 사람이 정할 일(`conflict`·`undecidable`)인지 다시 판정해요. 하나라도 어긋나면 아무것도 바꾸지 않고 `StaleDecisionError`(`e.current.storedHash`에 지금 값)를 던져요. 지금은 `reconcile()`이 스스로 정리할 수 있는 호출이면(예: 저장값이 호출 전 값으로 돌아감) 메시지가 "reconcile() settles it by itself"예요. 그러면 `reconcile()`을 다시 하고 새 결과로 화면을 다시 그려요. `{ set }`의 값도 값 범위(I26) 밖이면 아무것도 하기 전에 `JournalValueError`. 돌려주는 기록에도 `journal` 칸이 있어요.
  - **체인이 착지(`SucceedEntirely`)를 보이는 호출의 `'drop'`은 `resolve(key, 'drop', seen, { allowLanded: true })`로만 받아요**(I32 다). `conflict`는 모두 여기에 들어요. `'drop'`은 저장값을 그대로 두고 항목과 후보를 지워서, 저장값에 그 호출이 이미 들어 있지 않으면 착지한 호출이 기기에서 사라져요. call-guard는 그것을 가리지 못해요. 그래서 `allowLanded` 없이는 아무것도 바꾸지 않고 거부해요(`StaleDecisionError`가 아닌 `Error`, 메시지에 `allowLanded`). `allowLanded: true`는 "보여 준 저장값에 이 호출이 이미 들어 있다(저장한 뒤 바뀐 값)" 또는 "이 호출의 비공개 상태를 잃어도 된다"는 사람의 말이에요. 받은 기록과 `resolved` 사건에는 `droppedLanded: true`가 붙어요. 확인할 수 없으면 `'store'`(이 호출의 후보)나 `{ set }`(합친 값)을 써요. `FailFallible`(`undecidable`)의 `'drop'`에는 필요 없어요(아래). `allowLanded`는 `'drop'`에만 받아요.
  - **`undecidable`(FailFallible)에서 정하는 법:** call-guard는 거래 전체의 상태로만 판정해요. 이 호출의 효과가 체인에 들어갔는지는 판정하지 않아요. `'store'`는 호출 전체가 실행됐다고 가정한 후보(일지의 새 비공개 상태)를 그대로 저장해요. 그러니 계약의 공개 상태에서 이 호출의 효과를 확인한 뒤에만 `'store'`를 쓰고, 효과가 없음을 확인했으면 `'drop'`을 써요. 어느 쪽인지 확인할 수 없으면 정하지 말고 그대로 두세요(일지와 잠금이 남아요). 실제로도 생겨요: 체크포인트 없는 투표 계약의 같은 인스턴스에 `voteCommit` 두 개를 동시에 넣자 늦게 들어간 쪽이 `FailFallible`이 됐고 call-guard는 `undecidable`로 일지를 남겼어요(로컬 devnet, `test/logs/demo-run.txt:12-17`. 원인은 따로 증명하지 않았어요).
  - 인덱서가 주면 `detail` 끝에 `[indexer: segments 0 ok, 1 failed; calls 0200ab…:vote]`처럼 구간 성공 여부와 호출한 진입점이 붙어요. 읽기 전용 참고 정보이고 call-guard의 판정은 바꾸지 않아요(`FailFallible`은 여전히 `undecidable`): 이 호출의 효과는 계약의 공개 상태에서 확인하세요. 실제 인덱서(로컬 devnet 4.4.101, Preview)는 시험한 `SUCCESS` 거래마다 `segments: null`을 줬어요. 로컬 devnet의 `FailFallible`(`PARTIAL_SUCCESS`) 거래는 **채워진 구간 목록**을 줬어요(`segments 0 ok, 1 ok, 4235 failed`, 다시 만든 체인에서 `… 35709 failed`; 적대적 E2E 2026-12-21). 구간 id는 0..n 차례가 아니고, 성공한 구간이 많아도 "거의 성공"이 아니에요(실패한 구간에 이 호출의 효과가 있을 수 있어요). Preview의 `PARTIAL_SUCCESS`는 확인 못 했어요. 호출 진입점 `calls`는 둘 다에서 나와요. 이 칸들이 스키마에 없는 옛 인덱서에서는 조회 자체가 오류로 끝나 판정이 늘 `offline`이에요(안전한 쪽으로 닫힘, 저장·삭제 안 함). 직접 만든 `ChainReader`가 깨진 꼴을 주면 그 부분은 빼고 보여 줘요(판정·알림은 그대로).
- `guard.discard(key)`: 읽을 수 없는(`unreadable`) 항목만 지워요. 읽히는 항목은 보여 준 항목의 id가 있어야 해요: `guard.discard(key, { id: r.entry.id })`는 다른 망(`foreign`) 항목을 지워요. id가 다르거나 없으면 `StaleDecisionError`예요(I32). `discard`는 저장소를 읽지도 쓰지도 않아서 `{ id }`만 필수예요. 선택으로 `{ id, storedHash: r.storedHash }`를 주면 잠금 안에서 지금 저장값과 비교해, 그 사이 바뀌었으면 `StaleDecisionError`(아무것도 안 바뀜)예요(G 고침). 다른 계정(`scope`)의 항목은 거부해요(다른 망 것이어도). 그 계정이 없어졌을 때만 `discard(key, { id, force: true, reason, allowOtherScope: true })`로 가고, 그때도 다른 망 항목이나 체인으로 영영 정할 수 없는 손상된 항목만 지워요(아래 "계정 이전 절차"의 마지막 수단).
- `guard.discard(key, { id, force: true, reason })`: 파일 손상이나 다른 작성자 때문에 거래 번호·TTL이 빠지거나 깨져서 체인으로는 영원히 정할 수 없는 항목을 사람이 지우는 탈출구예요. `reason`(비지 않은 문자열)이 꼭 있어야 하고, 체인이 정할 수 있는 항목이나 체인이 착지를 보여 주는 항목은 거부해요. 다른 원장 시대의 멀쩡한 항목(아래 `era`)도 이 길로 나가지만, 체인 시간이 TTL + 여유를 넘고 착지가 안 보일 때만이에요(I38). 그 전에는 "can still land"로 거부해요. 지우면 `resolved` 사건과 같은 기록(`DiscardRecord`)을 돌려줘요. `doctor`가 이런 항목마다 `stuck:` 줄로 이 명령을 안내해요.
- **`discard`와 `force` discard는 되돌릴 수 없어요.** 항목에 들어 있던 새 비공개 상태(예: 투표 비밀, 새 잔액 비밀)가 함께 영구히 사라져요. 그 호출이 이미 체인에 들어갔다면, 기기에는 옛 상태가 남아 이 상태로 하는 다음 호출이 계속 실패할 수 있어요. 최종 사용자에게 맡길 때는 이 결과를 그대로 적은 확인창을 거쳐요.
- 기다림 상한: SDK는 블록까지 무한정 기다리지만 `callTx`는 `waitMs`(기본 120초) 뒤 `CallNotStoredError('pending')`를 던지고 일지를 지켜요. `waitMs`는 바이트를 지갑에 **넘긴 때부터** 세고, 그동안 지갑의 답과 상관없이 체인을 함께 봐요(I49). 지갑이 "받았다"고 답하면 그때부터 다시 `waitMs`예요.
- 내보내는 오류 판별: `wasNotSent(e)`, `wasRefused(e)`, `NotSentError`(보내지 않은 오류의 부모 클래스), `WalletRefusedError`, `RefusedCallLandedError`, `StaleDecisionError`(`resolve`·`discard`가 낡은 결정을 거부함), `PendingCallError`, `CallNotStoredError`, `InvariantError`, `JournalUnreadableError`, `JournalValueError`. 클래스마다 `name`이 제 이름이에요.
- 곁 검사(Node, 기본 꺼짐 `coinCheck: true`): 계약 호출의 코인은 증명 뒤 잔액 맞추기에서 정해져서 증명 시간은 못 아끼고, 노드 거부와 지갑 코인 잠김만 막아요.

### 0.1.1 B 묶음: 스스로 정리, `watch`, `wrap`, `open`

B 묶음(`3d364e0`, 0.1.1-rc1)에서 더한 것이에요. 그때 시험은 가짜 SDK의 `npm test`(B1–B9 단위, 모델, 변이 X36–X48)뿐이었어요. 그 뒤 판을 어디서 돌렸는지는 한계 3에 있어요.

- **`callTx`가 남은 앞 호출을 먼저 정리해요(B1).** 같은 비공개 상태의 자리에 앞 호출의 항목이 남아 있으면, `callTx`는 그 항목을 `reconcile()`과 **똑같이** 한 번 정리해요: 같은 잠금, 같은 판정표, 같은 실행 중 검사, `settled` 사건 하나. `stored`·`dropped`로 정리되고 항목이 남지 않았으면(`journal`이 `kept`가 아니면) 자리를 잡고 새 호출을 이어가요(앞 호출이 착지했으면 그 상태 위에서 새 호출을 만들어요. 그 앞 호출의 결과는 새 호출의 `earlier`에 실려요, 아래 R5). 아니면(`pending`·`offline`·`conflict`·`undecidable`·`busy` 등, 또는 정리했지만 항목이 남음) `PendingCallError`이고, `e.settled`가 그 정리 결과예요. `conflict`·`undecidable`이면 `e.settled.entry.id`와 `e.settled.storedHash`를 `resolve()`에 넘길 수 있어요. 죽은 주인의 예약도 이제 `settled` 사건을 내고 지워요. 그래서 시작 때 `reconcile()`을 빼먹어도 잃지는 않지만, 시작 때 `reconcile()`은 그대로 권해요(다른 비공개 상태의 항목은 `callTx`가 보지 않아요). `open()`도 같은 자리 규칙이에요.
- **`reconcile({ deadlineMs, signal })`(B1).** 앱 시작을 붙잡지 않으려면 마감(밀리초)이나 `AbortSignal`을 줘요. 그때까지 보지 못한 항목은 `offline`(`detail`이 `not looked at: …`, `reason: 'not-looked-at'`, 읽기·쓰기 없음)이고 `journal`은 `'unknown'`이에요(G 고침, I40: 안 봤으니 남았다고 말하지 않아요. 그 사이 다른 탭이 정리했을 수 있어요). 그리고 그 순간 정리 중이던 항목은 `busy`(`journal: 'unknown'`)예요. 그 정리는 잠금 안에서 끝까지 가서, 끝날 때 자기 `settled` 사건을 내요. 일지 목록 자체를 마감 안에 못 읽으면 던져요(아무것도 정리 안 함). `deadlineMs`는 0 이상의 유한한 수여야 해요.
- **`guard.watch(opts)`(B1).** `reconcile()`을 알아서 다시 불러요. 판정은 따로 하지 않아요. `pending`은 `retryAfterMs` 뒤, `offline`·`busy`·항목이 남은 정리는 `offlineMs`(기본 15초) 뒤, 사람 몫(`conflict`·`undecidable`·`foreign`·`unreadable`)은 `maxMs`(기본 60초) 뒤에 다시 봐요. 모든 간격은 [`minMs`(기본 1초), `maxMs`] 안이에요. 열린 항목이 없으면 쉬다가, `callTx`가 항목을 남기면(`CallNotStoredError`, `settled` 있는 `PendingCallError`: 그 결과대로), 다른 호출·`reconcile`·프로세스가 그 비공개 상태를 쥐고 있어 `callTx`가 거절되면(`settled` 없는 `PendingCallError`: `offlineMs` 뒤), 앱이 직접 부른 `reconcile()`(portable `importBackup`의 것, 시작 때의 것)이 열린 항목을 보이면(회차 뒤와 같은 규칙으로) 깨어나요. 어느 깨우기도 `minMs`보다 이르게 묻지 않고 다음 회차를 앞당기기만 해서, 거듭 깨워도 간격마다 한 번이에요. `open()`만으로는 깨지 않아요(portable처럼 `open()` 뒤 `reconcile()`을 부르거나 `check()`). 브라우저에서는 `online`·`visibilitychange`에도 깨어나요(`target`으로 바꿀 수 있음). 옵션: `onChange(results)`(결과의 키·id·결과·`journal`이 바뀔 때만, 첫 회는 늘), `onError(err)`(던진 회차, `offlineMs` 뒤 다시. `InvariantError`면 그 회차 결과 `err.results`가 먼저 `onChange`로 가요. 기한 뒤 백그라운드 정리의 `InvariantError`도 여기로 와요), `deadlineMs`(회차마다 `reconcile`에 넘김, 기본 20초), `signal`. 돌려주는 `{ stop(), check() }`로 멈추거나 바로 한 번 돌려요.
  ```ts
  const w = guard.watch({ onChange: (rs) => render(rs) }); // 앱 시작 때 한 번. 화면은 rs의 outcome으로 그려요
  // 끝낼 때: w.stop()
  ```
- **`guard.wrap(deployed, { privateStateId })`(B2).** `findDeployedContract`·`deployContract`가 돌려준 핸들을 그대로 감싸요. `wrapped.callTx.vote(a, b)`가 `guard.callTx({ compiledContract, contractAddress, privateStateId, circuitId: 'vote', args: [a, b] })`를 불러요. 돌려주는 값은 `CallResult`이고, `result`·`private`·`public`은 SDK `submitCallTx`가 주던 것 중 call-guard가 아는 부분이에요(`txHash`·식별자·구간 지도·거래 자체는 없어요). `privateStateId`는 핸들에 없어서 `findDeployedContract`에 준 값을 다시 줘요. 거래 문맥(여러 호출을 한 거래로)을 넘기면 아무것도 보내지 않고 `NotSentError`예요. 핸들의 `era`가 guard의 원장 시대와 다르면(예: v8 핸들) `wrap()`이 바로 거부해요(I43). `wrap`은 핸들의 함수를 부르지 않아서 `findDeployedContract({ circuitIds })`의 "확인 안 한 회로 거부"가 보이지 않아요. 같은 `circuitIds`를 `wrap(deployed, { privateStateId, circuitIds })`에 주면 그 밖의 회로는 `NotSentError`예요.
  ```ts
  const voting = guard.wrap(await findDeployedContract(providers, { contractAddress, compiledContract, privateStateId }), { privateStateId });
  const r = await voting.callTx.vote(choice); // r.result, r.private.nextPrivateState, r.public.txId
  ```
- **`beforeSubmit` 사건(B3).** 항목이 `submitting`(거래 번호와 TTL)으로 지속 저장되고 다시 읽어 확인된 뒤, 바이트가 노드의 `submitTx`로 가기 직전에 나가요. 호출마다 한 번이고, call-guard는 처리기를 기다리지 않아요(처리기가 제출을 붙잡을 수 없어요). 이름과 자리는 midnight-js #1746의 `beforeSubmit` 갈고리와 같아요. `open()`이 `submitting`으로 적을 때도 나가요(그때는 "이제 앱이 보낸다"는 뜻).
- **`chainTime`·`settlesAfter`(B3).** `CallNotStoredError`와 `reconcile()` 결과(`SettleResult`)에 붙어요. `chainTime`은 판정에 쓴 체인 답의 체인 시간(ISO), `settlesAfter`는 그 뒤로는 체인에 안 보이는 거래가 들어갈 수 없는 체인 시간(항목 TTL + `ttlMarginMs`, ISO)이에요. 둘을 서로 비교하세요. 기기 시계와 비교하지 않아요. 모르면(체인 답 없음, TTL 없음) 빠져요. "남은 시간 약 N분" 화면에 써요.
- **`guard.open(spec)`(B7).** `callTx` 밖에서 보내는 호출(SDK `beforeSubmit` 갈고리, 다른 기기에서 가져온 항목)을 `callTx`가 자기 호출을 적듯 일지에 적어요. `spec = { contractAddress, privateStateId, circuitId, txIds, ttl, nextPrivateState, prevPrivateState? | prevHash?, phase?, id?, era? }`. `txIds`는 완성된 거래의 식별자 전부(16진수, 앞의 `0x`는 뗌), `ttl`은 `Date`·**밀리초**·ISO, `phase`는 `'submitting'`(기본: 이제 보냄) 또는 `'submitted'`(이미 보낸 가져온 항목), `era`는 가져온 항목의 원장 시대(`EntryInfo.era`, 기본 이 guard의 것)예요. 규칙(G 고침, I42):
  - **TTL은 밀리초 시각이에요.** 어떤 꼴이든 2001-09-09 전(epoch ms < 1e12)이면 거부해요(아무것도 안 적음). 초를 밀리초로 읽은 값(1970년)으로 보고, 곱해서 짐작하지 않아요. 초가 있으면 `new Date(seconds * 1000)`으로 넘겨요.
  - **`phase: 'submitted'`는 `prevHash`나 `prevPrivateState`가 꼭 있어야 해요.** 없으면 거부해요(지금 저장값을 바탕으로 쓰면 더 새 저장값을 옛 후보로 덮을 수 있어서, I2). `'submitting'`에서 바탕을 안 주면 지금 저장값을 읽어 `prevHash`로 써요(SDK와 같음).
  - **같은 `id`는 같은 내용일 때만 "같은 호출"이에요.** 자리의 항목이 같은 `id`이고 단계·모든 거래 번호·TTL·후보 해시·era·망·(주었으면) 바탕 해시까지 같으면 아무것도 쓰지 않고 `opened: false`예요. 하나라도 다르면 다른 호출로 보고 `callTx`와 같은 자리 규칙(앞 호출 정리, 아직 열려 있으면 `PendingCallError`)으로 가요.
  - 돌려주는 값은 `{ key, entry, opened }`. **`open()`이 던지면 그 거래를 보내지 마세요**(`InvariantError` 말고는 모든 오류가 `wasNotSent` 참). 적힌 항목은 `reconcile()`이 `callTx`의 것처럼 정리해요.
- **원장 시대(`era`, B8).** 새 항목마다 guard의 SDK가 읽는 원장 시대를 적어요(기본 `'v9'`, `Sdk.era`). 이 칸이 없는 옛 항목은 `'v9'`로 읽어요. guard의 시대와 다른 제출된 항목은, 빈 답이나 `FailEntirely`가 TTL + 여유를 넘어도 `dropped`로 지우지 않고 `undecidable`로 남겨요(I37). 다른 시대의 코드가 읽은 "없음"은 "안 들어감"의 증거가 아니라서예요. 착지는 그대로 저장해요. 그런 항목은 체인이 착지를 보이지 않는 동안 `discard(key, { id, force: true, reason })`로 꺼내요. **SDK의 원장 시대를 올릴 때는 먼저 옛 SDK로 `reconcile()`해서 일지를 비우세요**("앱을 올릴 때"와 같은 순서). G 고침부터 그 `force`는 체인 시간이 TTL + 여유를 넘은 뒤에만 돼요(I38). 그 전에는 아직 착지할 수 있어서 거부하고, 착지하면 `reconcile()`이 저장해요. guard의 원장 시대는 guard를 만들 때 `sdk.era`(없으면 `'v9'`)로 한 번 정해요. 만든 뒤 바꾸면 보이지 않으니 새 guard를 만들어요(I46).
- **`@proof-kit/call-guard/seal`(B9).** 일지의 봉투와 코덱을 그대로 내보내요: `seal`, `unseal`, `deriveKey`, `newSalt`, `PBKDF2_ITERATIONS`, `encode`, `decode`. 일지 저장소가 쓰는 함수와 같아서, 여기서 봉한 상자는 같은 키로 파일·IndexedDB 일지가 열어요. 다른 꾸러미가 같은 바이트를 써야 할 때(백업 상자 등) 써요. 형식은 [docs/JOURNAL-FORMAT.md](docs/JOURNAL-FORMAT.md) 5절이에요.
- 새로 내보내는 형: `ReconcileOptions`, `WatchOptions`, `Watch`, `OpenSpec`, `OpenRecord`, 값 `LEDGER_ERA`·`UNMARKED_ERA`·`eraOf`(두 진입점 모두).

### Fable 검토 G 고침: `open()` 규칙, `force`의 때, `reason` 칸

[docs/FABLE-REVIEW-G.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/FABLE-REVIEW-G.md)의 필수 4건과 코드 쪽 권장을 고쳤어요(`39b1e63`·`ada94e7`, 판 번호는 아직 0.1.1-rc1). 바뀐 동작은 위 각 항목에도 적었어요. 조건은 [docs/INVARIANTS.md](docs/INVARIANTS.md) I38–I46이에요. 시험은 가짜 SDK의 `npm test`(ok 325줄, not ok 0줄, `e1bf292`)이고, model 30000개(위반 0)와 변이 전체(이름 12/12, 덤 73/73)는 조정자가 `934b23a`에서 다시 돌렸어요(로그 파일은 저장소에 없음).

- **`open()`(I42):** TTL은 밀리초 시각, 2001-09-09 전이면 거부. `phase: 'submitted'`는 `prevHash`·`prevPrivateState` 중 하나가 필수. 같은 `id`는 같은 내용일 때만 `opened: false`, 아니면 다른 호출. `era`로 가져온 항목의 원장 시대를 그대로 적어요.
- **다른 원장 시대 항목의 `force` discard(I38):** 체인 시간이 TTL + 여유를 넘고 착지가 안 보일 때만. 그 항목이 자리를 막으면 `PendingCallError`가 `resolve()`가 아니라 `discard(key, { id, force: true, reason })`를 안내해요.
- **`reconcile({ deadlineMs, signal })`(I40):** 안 본 항목은 `journal: 'unknown'`, `reason: 'not-looked-at'`. 기한 뒤 백그라운드 정리에서 난 `InvariantError`는 `warning` 사건(`code: 'invariant'`)과 `watch`의 `onError`로 나가요. 앞에서 난 `InvariantError`는 모든 항목을 본 뒤 던지고 `err.results`에 그 회차 결과를 실어요.
- **`callTx`:** 저장이 끝난 뒤에는 던지지 않아요(후보가 `undefined`여도, I44). SDK가 한 호출 안에서 `submitTx`를 두 번 부르면 둘째는 거부해요(노드에 한 번, `beforeSubmit` 한 번, I45). 이 실행 자신이 남긴 제출 전 항목은 `maxBuildMs`를 기다리지 않고 바로 지워요(`reason: 'never-sent'`).
- **`wrap()`(I43):** 다른 원장 시대의 핸들은 거부, `circuitIds`를 주면 그 밖의 회로는 `NotSentError`.
- **`discard(key, { id, storedHash? })`:** `storedHash`는 선택. 주면 지금 저장값과 비교해요(I32).

**`reason` 칸(`SettleReason`).** `SettleResult`, `CallNotStoredError`, `settled` 사건에 붙어요. 같은 이름의 결과를 화면이 `detail`을 읽지 않고 가를 수 있게 한 기계용 값이에요. `detail`은 사람용 글이라 문구가 바뀔 수 있어요. 결과의 뜻이 하나뿐인 곳(`stored`·`busy`·`foreign`·`unreadable`, `double-landing`이 아닌 `conflict`, 체인·저장소가 답하지 않은 `offline`)에는 없어요.

| `reason` | 결과 | 뜻 |
|---|---|---|
| `refused-until-ttl` | `pending` | 지갑이 거절했다고 답한 항목(`entry.refused`)이고 아직 체인에 안 보여요. TTL + 여유까지 남지만 다음 호출을 막지 않아요(다음 호출이 옆으로 옮기고 먼저 물어요). 그 사이 `stored`가 되면 "결국 됐어요"예요(`entry.refused`가 있는 `stored`) |
| `refused-landed` | `stored` | 지갑이 거절했다던 호출이 착지해서 저장했어요. 사용자에게 알릴 때까지 표식으로 남아요(`journal: 'kept'`, 위 `acknowledge()`) |
| `landed-untold` | `stored` | `holdUntold`를 켠 guard(시작 길)에서만. 끊긴 호출이 들어가 저장됐는데 그 누름이 결과를 못 들었어요(I50). 사용자에게 알릴 때까지 표식으로 남아요(`journal: 'kept'`, `acknowledge()`). 같은 요청의 다음 누름은 한 번 멈춰요 |
| `resent` | `pending` | 번호가 TTL 전에 체인에 없어서, 일지에 적은 **같은 바이트**를 다시 넘겼어요(I47: 다시 만들거나 다시 증명하지 않음, 스스로는 최대 3번, `refused`가 있는 항목은 안 함). 아직 안 보여요 |
| `hand-over-refused` | `pending` | 마지막으로 넘긴 것을 지갑이 거절했어요(대개 지갑이 잠겨 있음, I47). 끝이 아니에요: "지갑을 열고 다시 눌러 주세요"를 보여요. 다음 `callTx`가 **같은 바이트**를 바로 이어 보내요(두 번 들어갈 수 없음) |
| `no-wallet-answer` | `pending` | `callTx`에서만. 지갑에 바이트를 넘겼는데 `waitMs` 안에 답이 없고 체인에도 안 보여요(I49). 보냈는지 모르고, 지갑이 아직 사람에게 묻는 중일 수도 있어요: "지갑을 확인해 주세요"를 보여요. 그 뒤 `reconcile()`은 `not-on-chain`이라고 말해요 |
| `fail-entirely-until-ttl` | `pending` | 체인이 `FailEntirely`로 적었지만, 같은 바이트가 TTL + 여유(`settlesAfter`)까지 아직 착지할 수 있어요. 아직 최종 실패가 아니에요(새 요청 금지, `wasNotSent` 거짓) |
| `not-on-chain` | `pending` | 거래 번호가 아직 체인에 없고, 체인 시간이 TTL + 여유 전이에요 |
| `fail-entirely` | `dropped` | `FailEntirely`이고 TTL + 여유가 지났어요. 끝, 바뀐 것 없음 |
| `expired` | `dropped` | 번호가 체인에 없고 TTL + 여유가 지났어요. 이제 들어갈 수 없어요 |
| `never-sent` | `dropped` | 제출 전 항목이고 그 호출이 끝났어요. 노드에 넘긴 것이 없어요 |
| `fail-fallible` | `undecidable` | 일부만 성공(`FailFallible`). `resolve()`로 정해요 |
| `double-landing` | `conflict` | 거절된 호출과 그것이 열려 있을 때 나간 뒤 호출(`passedBy`·`passedRefused`)이 둘 다 착지했을 수 있어요(I35 8). 후보가 같아도 혼자 저장하거나 "이미 저장됨"으로 지우지 않아요. `resolve()`로 기기가 무엇을 가질지 정하고, `drop`이면 `allowLanded`가 있어야 해요 |
| `cross-era` | `undecidable` | 버릴 자리지만 다른 원장 시대의 답이에요(I37). 확실하면 `force` discard(바로 이때 허용, I38) |
| `no-tx-ids-or-ttl` | `undecidable` | 거래 번호나 읽히는 TTL 없이 제출된 손상된 항목(I21). `force` discard |
| `not-looked-at` | `offline` | `reconcile({ deadlineMs, signal })`이 이 항목 전에 멈췄어요. 읽기·쓰기 없음(`journal: 'unknown'`). 다시 `reconcile()` |
| `invariant` | `offline` | 실행 중 검사(`InvariantError`)가 이 항목의 정리를 멈췄어요. `warning` 사건(`code: 'invariant'`)으로도 나가요. 알려 주세요 |

### 0.1.1-rc3 고침(S8): 지갑 거절, 같은 바이트 다시 보내기, 잘린 인덱서

적대적 검토(2026-12-22)와 T3 결과에서 나온 것을 고쳤어요. 자세한 문장과 시험은 [docs/INVARIANTS.md](docs/INVARIANTS.md) I14·I35·I42·I47의 "S8" 줄과 [docs/gate3/ACCEPT-S8.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-S8.md)예요.

- **지갑 거절은 항목을 남겨요(I35).** 위 `WalletRefusedError`·`RefusedCallLandedError` 줄이에요. 다음 호출은 자리를 잡기 전에, 그리고 바이트가 나가기 직전에 한 번 더 거절된 항목을 체인에 물어요. 아직 안 보이면 그 항목을 `<자리 키>.r.<id>`(`sideKey`, `isSideKey`, `lockKeyOf`)로 옆에 옮기고 새 호출이 가요. 옆 항목도 `pending()`·`reconcile()`·`settled` 사건에 나오고, `entry.slot`이 원래 자리 키예요. `callTx`의 거절 자체는 `settled` 사건을 내지 않아요(`journal`·`beforeSubmit`까지). 그 항목이 나중에 정해질 때(`reconcile()`·`watch()`·다음 `callTx`) `entry.refused`가 붙은 `settled`가 나가요. `outcome: 'stored'`면 "결국 됐어요"이고, 화면은 "다시 해 보세요"를 보이면 안 돼요.
- **둘 다 착지하면 사람에게 가요(I35 8).** 거절된 호출이 실은 넘겨졌고 그 옆을 지나간 뒤 호출도 착지하면, 두 항목에 `passedBy`·`passedRefused`가 적혀 있어서 후보가 같아도 `conflict`(`reason: 'double-landing'`)예요. `resolve()`로 정하고, `drop`이면 `allowLanded`가 있어야 해요.
- **같은 바이트를 다시 보내요(I47).** `submitting`을 적을 때 노드에 넘길 바이트(`tx`, `Sdk.txBytes`)도 적어요. 끊긴 호출의 번호가 TTL 전에 체인에 없으면 `reconcile()`과 B1 자리 정리가 그 바이트를 그대로 다시 넘겨요(`reason: 'resent'`, 최대 3번, 다시 만들거나 다시 증명하지 않음, 거절된 항목은 안 함). 다시 보낸 것을 지갑이 거절하면 `refused`가 아니라 `noResend`를 적어요(R5). 다음 누름이 같은 바이트를 이어 보내요(R7). 이미 들어간 사본은 원장이 두 번 받지 않아요.
- **앞을 잘라 낸 인덱서(I14).** 머리는 있는데 block 1이 없는 인덱서로는 보내지 않아요(`NotSentError`: "Point indexerUri at an indexer with the whole chain"). 그 전에 보낸 항목은 그런 답의 "없음"으로 지우지 않고(`offline`), 체인 시간이 TTL + 여유를 넘으면 `discard(key, { id, force: true, reason })`가 나갈 길이에요.
- **초 단위 TTL을 거부해요(I42).** `sdk.inspect`가 준 TTL이 `< 1e12`면 `submitting`을 적기 전에 `NotSentError`예요.
- **노드 거절 판정을 좁혔어요(I35 7).** 노드 거절이라는 말(오류 문장에만 써요)은 "Invalid Transaction" 또는 `1010:` 꼴이고, 전송 낱말(timeout·ECONN·ETIMEDOUT·socket·network·disconnect)이 없을 때만이에요.
- **일지 항목은 27칸이에요.** `refused`·`landed`·`slot`·`tx`·`resent`·`passedBy`·`passedRefused`와 R5의 `noResend`, R7의 `req`가 더해졌어요([docs/JOURNAL-FORMAT.md](docs/JOURNAL-FORMAT.md)). 예전 항목은 그대로 읽어요.
- **옆 도구도 따라왔어요(FIX12).** ui는 `WalletRefusedError`(`not-sent.wallet-refused`, 보낼 수 있지만 "앞 요청을 먼저 확인해요")와 `RefusedCallLandedError`(`done.refused-landed`)를 따로 보이고, `entry.refused`가 붙은 `stored`는 "결국 반영됐어요"로 바꿔요. 시작 길(`start`)은 `wallet-refused`·`refused-landed`·`refused-gone`·`double-landing` 권고를 줘요([docs/START.md](docs/START.md)). flow는 지갑 거절을 "안 보냄" 증거로 받지 않고 사람에게 넘기며, 다시 보내기는 `guard.callTx`로만 해요. portable은 S8 표시가 있는 항목과 옆 항목이 있는 키를 옮기지 않아요(분명한 거부, [docs/BACKUP-FORMAT.md](docs/BACKUP-FORMAT.md) 5절).

### 0.1.1-rc3 고침(독립 인수): 다시 누름, 표식, 다른 망의 저장소

독립 인수가 rc3에서 찾은 것을 고쳤어요([ACCEPTANCE-RC3](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3.md), 고친 뒤의 재기 [ACCEPT-R3A](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPT-R3A.md)). 고친 뒤 독립 합격 시험 2회차([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md))에서 1회차의 무거운 실패(조용한 두 번 착지, 착지했는데 `wasNotSent=true`, `fastDrop` 분실)는 다시 나오지 않았어요. 그래도 표 전체는 통과하지 못했어요(답 없는 제출은 아래 R5에서 고침, 한계 27, E2E 일부 안 돌림).

- **거절은 "안 보냄"이 아니에요.** `WalletRefusedError`는 `NotSentError`가 아니고 `wasNotSent`가 거짓, 새 `wasRefused`가 참이에요.
- **거절 뒤 바로 다시 누르면 앞 거래를 기다려요(`refusedSettleMs`, 기본 30초).** 새 요청의 증명은 그대로 하고, 새 바이트가 나가기 직전에 거절부터 이 시간이 찰 때까지 앞 거래의 번호를 물어요. 보이면 보내지 않고 `RefusedCallLandedError`, 끝까지 체인이 답하지 않으면 `NotSentError`예요. 0이면 꺼요. 남는 틈은 한계 24예요.
- **착지한 거절 호출은 표식으로 남아요.** 위 `reason: 'refused-landed'`와 `guard.acknowledge()`예요. `doctor`는 이런 항목을 "saved, the app has not told the user yet"이라고 말해요. 표식은 백업을 막지 않아요.
- **노드의 `1010`을 보고 항목을 바로 지우던 선택 사항을 없앴어요.** 이미 착지한 거래의 사본에도 `1010`이 와서 상태를 잃었어요. 그 옵션을 넘기면 `createCallGuard`가 까닭을 말하고 던져요.
- **알림은 한 번이에요.** 거절된 호출을 옆으로 옮기다 페이지가 죽으면 같은 호출의 항목이 둘 남는데, 이제 `acknowledge()`나 다음 누름이 표식을 둘 다 지워요. 그리고 `open()`이 앞 거절된 호출의 상태를 저장하지 못해 던질 때 제 항목을 남기지 않아요(보내지 않은 호출을 TTL까지 지켜봤어요). 둘 다 무작위 모델이 찾았어요.
- **다른 망의 저장소로는 보내지 않아요(I48).** `callTx`·`open()`은 증명·일지 전에, 끊긴 호출을 다시 보내기 전에도 `privateStateProvider.checkNetwork?.()`를 불러요(vault에 있어요). 던지면 아무것도 보내지 않고 `NotSentError`(`cause`가 그 오류)예요. 이 메서드가 없는 저장소는 묻지 않아요.
- **시작 실패도 권고 하나예요.** `startCallGuard()`는 `StartError`를 던지고 `advice`가 있어요(`wallet-locked`·`device-secret-changed`·`storage-unavailable`·`start-failed` 등).
- **`retryAfterMs`가 짧아졌어요.** 다시 보낼 수 있는 새 호출은 TTL + 여유(TTL 10분이면 12분)가 아니라 길어야 30초 뒤에 다시 보라고 해요.
- **일지 비밀번호는 NFC·NFD 어느 꼴로 쳐도 열려요.** 친 그대로로 봉하고, 읽을 때만 다른 꼴도 시도해요. 예전 일지도 그대로 열려요. 봉투의 `kdf`·`it`가 이 판과 다르면 틀린 비밀번호가 아니라 "unsupported journal envelope"라고 말해요.

### 0.1.1-rc3 고침(R5): 답하지 않는 지갑

[ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md)의 N1(지갑의 `submitTx`가 답하지 않으면 거래가 착지해도 `callTx`가 끝나지 않고 모든 탭이 `busy`)을 고쳤어요. 문장과 시험은 [docs/INVARIANTS.md](docs/INVARIANTS.md) I49와 I14·I18·I35의 "R5" 줄이에요.

- **지갑이 답하지 않아도 끝나요(I49).** 넘긴 뒤 체인을 함께 봐서, 거래가 보이면 지갑의 답 없이 저장하고 돌아와요(이때 `submitted` 사건은 없을 수 있어요). 안 보이면 `waitMs` 뒤 `pending`, `reason: 'no-wallet-answer'`예요. 늦게 온 답은 아무것도 보내거나 저장하지 않아요.
- **기다리는 동안 비공개 상태의 잠금을 놓아요(I18).** 다른 탭의 `reconcile()`은 블록을 기다리는 호출을 `busy`가 아니라 `pending`으로 보고, 착지했으면 저장해요. 호출마다 따로 잡는 호출 잠금이 있어서 다른 탭의 새 누름은 여전히 바로 `PendingCallError`예요. 직접 만든 `hold`·`withLock`은 잡혀 있으면 기다리지 말고 바로 `null`·`BUSY`를 줘야 해요.
- **`earlier`.** 자리에 남은 앞 호출을 정리하고 간 호출은 그 결과를 `CallResult.earlier`(오류와 `open()`의 결과에도)에 실어요. `earlier.outcome`이 `stored`면 앞 호출과 이번 호출이 **둘 다** 들어간 것이에요.
- **`stopAfterLanded(earlier, { circuitId, sameRequest? })`(guard 옵션).** 앞 호출이 착지해 저장됐을 때 불려요. `true`를 주면 새 호출을 보내지 않고 `PendingCallError`(`settled`가 앞 호출)예요. 안 주면 보내요. 같은 요청인지는 `sameRequest`가 말해요(R7). 시작 길은 이것 대신 아래 `holdUntold`를 써요.
- **알리지 않은 거절은 `refused`가 아니에요(I35).** 다시 보낸 것의 거절과 호출이 끝난 뒤 온 거절은 `noResend`예요. 그 거래가 착지해도 사람이 원한 다음 동작을 `RefusedCallLandedError`로 막지 않아요.
- **block 1이 아직 없는 망에는 보내지 않아요(I14).** `NotSentError`예요.

### 0.1.1-rc3 고침(R7): 새로 고친 뒤의 같은 요청, 잠긴 지갑

문장과 시험은 [docs/INVARIANTS.md](docs/INVARIANTS.md) I50·I47과 I13·I18·I35의 "R7" 줄이에요.

- **`holdUntold`(guard 옵션, 기본 끔, 시작 길은 켬, I50).** 끊긴 호출이 들어갔는데 그 누름이 결과를 못 들었으면 항목이 표식으로 남아요(`reason: 'landed-untold'`, `journal: 'kept'`). **같은 요청**(회로와 인자)의 다음 `callTx`·`open({ args })`는 한 번 멈춰요: `PendingCallError`, `settled.reason`이 `'landed-untold'`, `wasNotSent` 참. 그다음은 보내요. 다른 요청은 멈추지 않아요. 요청이 안 들어갔으면(`dropped`) 바로 보내요.
- **"알렸다"는 둘뿐이에요.** 그 요청의 `callTx`가 결과를 돌려줬거나, 앱이 `guard.acknowledge(key, { id })`를 불렀을 때예요. `reconcile()`의 결과, `watch`의 `onChange`, 사건으로 나간 것은 치지 않아요: 사람이 봤는지 guard는 몰라요.
- **끈 guard도 말은 해요.** `earlier.sameRequest`가 앞 호출과 이번 호출이 같은 요청이었는지 알려요(`true`·`false`, 모르면 없음: 옛 항목, 비교할 수 없는 인자). `earlier.outcome === 'stored' && earlier.sameRequest`면 같은 일이 두 번 들어간 것이에요.
- **인자는 적지 않아요.** 일지에는 항목마다 새 난수로 만든 지문(`req`)만 있어요. 사건·오류·백업·진단 묶음에는 지문도 없어요. 다만 일지를 열 수 있는 사람은 짐작한 인자를 맞춰 볼 수 있어요([docs/JOURNAL-FORMAT.md](docs/JOURNAL-FORMAT.md) 2절).
- **잠긴 지갑이 거절해도 막히지 않아요(I47).** 다시 보낸 것이나 늦은 답이 거절이면 `pending`, `reason: 'hand-over-refused'`예요. 지갑을 열고 다시 누르면 **같은 거래**를 이어 보내요(전에는 약 12분 막혔어요). 스스로는 다시 보낸 것이 거절된 때만, 많아야 3번이에요. 호출 자체의 거절은 사람이 누를 때만 다시 보내요.
- **진단 묶음(`support`)** 에 `origin`·`slot`·`passedBy`·`passedRefused`가 실려요. `req`는 안 실려요.

### doctor

```sh
CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer <url>]
```

일지를 항목마다 한 줄로 보여 주고 아무것도 바꾸지 않아요. 저장·버림은 DApp의 `reconcile()`이 해요(비공개 상태 저장소는 DApp만 열 수 있음).

## 결과 9종

`reconcile()` 결과의 `outcome`과 `CallNotStoredError.outcome`이 내는 값이에요(`unreadable`은 `reconcile()`에서만, `busy`는 `reconcile()`과 드물게 `callTx`(제출 뒤 프로세스 간 잠금을 빼앗김, I34)에서 나와요). "최종 사용자 문구"는 예시이고, "꼭 필요한 화면"은 빠지면 사용자가 상태를 잃거나 헷갈리는 것이에요. 결과의 `detail`(예: `landed in block 1; saved`, `never handed to the node`)과 오류 메시지는 개발자용 영어 문장이고 바뀔 수 있어요. 최종 사용자 화면에는 그대로 보이지 말고 `outcome` 값으로 고른 문구를 보여요(`detail`은 기록·지원용).

| 결과 | 뜻 | 일지 | DApp이 할 일 | 최종 사용자 문구(예) | 꼭 필요한 화면 |
|---|---|---|---|---|---|
| `stored` | 거래가 완전히 성공(SucceedEntirely)했고 새 비공개 상태를 저장함(또는 이미 저장돼 있음) | 지움(`journal`이 `kept`·`unknown`이면 다음 `reconcile()`이 정리) | 없음 | "반영됐어요." | 완료 표시 |
| `dropped` | 노드에 넘기기 전에 끊겼거나, 체인 시간이 TTL + 여유(기본 120초)를 넘었는데 거래가 없거나 완전히 실패함. 이 거래는 이제 체인에 들어갈 수 없어요. 비공개 상태는 그대로 | 지움 | 필요하면 새로 호출 | "이번 요청은 반영되지 않았어요. 다시 해 주세요." | 다시 하기 버튼. 이번 거래는 들어갈 수 없음이 확인돼서 새 요청을 권해도 돼요. 다만 잔액 맞추기까지 하고 보내기 전에 끊긴 경우 지갑이 그 코인(DUST)을 잠시 묶어 둘 수 있어요(testkit 지갑에서 봄, Lace는 미확인). 바로 다시 했는데 지갑이 잔액 부족이라고 하면 "앞서 보내다 만 요청이 수수료를 잠시 잡고 있어요. 조금 뒤에 다시 하거나 지갑을 다시 열어 주세요"로 안내해요 |
| `pending` | 인덱서가 "없음"이라고 답했지만 아직 TTL + 여유 전 | 남김 | `retryAfterMs` 뒤 `reconcile()` | "보낸 요청을 확인하고 있어요. 몇 분 걸릴 수 있어요." | 진행 중 표시. 같은 상태를 쓰는 버튼 잠금(누르면 `callTx`가 한 번 더 정리해 보고, 아직이면 `PendingCallError`). 확인은 자동으로(`watch()`) |
| `offline` | 체인에 물을 수 없었음(답 없음), 또는 기기 저장소·일지 읽기가 실패함, 또는 `scopeNow`가 던짐 | 남김(`journal: 'kept'`) | 연결이 돌아오면 `reconcile()` | "연결이 끊겨 확인하지 못했어요. 연결되면 다시 확인해요." | 오프라인 표시. 같은 상태를 쓰는 버튼 잠금. 새 요청을 권하지 않음 |
| `undecidable` | 일부만 성공(FailFallible) | 남김 | **기본 권고: 그대로 두고 운영자에게 알려요.** 계약의 공개 상태에서 이 호출의 효과를 확인한 뒤에만 `resolve(key, action, { id, storedHash })`로 결정 | "요청의 일부만 반영됐어요. 확인이 필요해요." | 같은 상태 잠금 + 운영자·개발자가 `resolve()`로 정하는 경로. 최종 사용자에게 자동 선택을 맡기지 않음. call-guard는 거래 전체 상태만 보므로, `store`는 계약 공개 상태에서 이 호출의 효과를 확인한 뒤에만, 효과가 없음을 확인했으면 `drop`, 모르면 그대로 둠(위 `resolve` 설명) |
| `conflict` | 착지했지만 그 사이 저장된 비공개 상태가 바뀜(또는 저장된 상태에 값 범위 밖의 값이 있어 비교할 수 없음, I26) | 남김 | **기본 권고: 백업을 내보낸 뒤 `resolve(key, 'store', seen)`**(체인이 착지를 증명한 상태를 저장). `reason`이 `double-landing`이면 고르지 말고 그대로 두고 운영자에게 알려요. 자동으로 덮어쓰지 않아요 | "다른 곳에서 바뀐 내용과 겹쳐요. 어느 쪽을 남길지 정해야 해요." | 고르는 화면. 결과의 `entry.id`와 `storedHash`를 확인창에 쥐고 있다가 `resolve`에 넘겨요. `StaleDecisionError`면 `reconcile()`을 다시 하고 화면을 다시 그려요. `store`는 그 사이 바뀐 저장 상태를, `drop`은 체인에 들어간 이번 호출의 새 상태를 영구히 버려요. 그래서 `drop`은 `{ allowLanded: true }`를 줄 때만 받아요(I32 다: 저장값에 이 호출이 이미 들어 있음을 확인했거나 잃어도 될 때). 앱이 둘을 합칠 수 있으면 `{ set }`. 앱을 올린 뒤의 `conflict`는 아래 "앱을 올릴 때" |
| `busy` | 다른 탭·프로세스가 이 비공개 상태를 짓거나 정리하는 중, 또는 이 guard 자신의 호출이 아직 도는 중(그 호출이 정리해요), 또는 이 프로세스가 프로세스 간 잠금을 빼앗김(I34: 더 쓰지 않음). 다른 탭의 호출이 블록을 기다리는 동안은 `busy`가 아니라 `pending`이에요(R5, I49) | 남김(`journal`이 `unknown`일 수 있음: 다른 쪽이 정리 중) | 나중에 다시 | "다른 창에서 진행 중이에요." | 잠시 뒤 자동으로 다시 `reconcile()` |
| `unreadable` | 일지 항목을 복호화할 수 없음(비밀번호 틀림, 파일 손상) | 남김 | **기본 권고: 지우지 말고 비밀번호를 다시 받아 `reconcile()`.** 되살릴 길이 없음을 확인했을 때만 `discard()` | "복구 기록을 열 수 없어요. 비밀번호를 확인해 주세요." | 비밀번호 다시 입력. `discard()` 전에는 **영구 손실 경고** 확인창: "지우면 이 요청의 새 비공개 상태가 영구히 사라지고 되돌릴 수 없어요" |
| `foreign` | 다른 망(제네시스가 다름, 또는 같은 제네시스로 다시 만든 망: 1번 블록이 다르거나 항목의 TTL+여유 뒤에 생김, I14)에서 만든 항목, 다른 계정(`scope`)의 항목, `scope` 없이 적힌 옛 항목(`scope` 있는 guard에게, I29), 또는 지금 계정이 이 guard의 계정이 아님(`scopeNow`, I28). 그대로 두고 보여 줘요 | 남김 | **기본 권고: 지우지 말고, 항목을 만든 망·계정으로 바꿔 `reconcile()`**(그쪽에서 저절로 정리돼요). 그럴 수 없을 때만: 다른 망이면 그 망이 없어졌을 때 확인 뒤 `discard(key, { id })`, 다른 계정이면 그 계정의 guard로 정리, 옛 항목이면 "계정 이전 절차" | "다른 네트워크나 다른 계정에서 남은 기록이에요." | 망·계정을 잘못 고르지 않았는지 확인. `discard()` 전에 같은 **영구 손실 경고** |

손상된 항목을 지우는 `discard(key, { id, force: true, reason })`도 같은 영구 손실 경고를 거쳐요. 사람이 `reason`을 적고 고르는 손실이에요.

`reconcile()`의 `[]`는 지금 열린 항목이 없다는 뜻일 뿐, 방금 한 작업이 됐다는 증거가 아니에요. 됐는지는 그 호출의 결과(`stored`)나 계약의 공개 상태로 확인해요.

판정 원칙: 체인이 증명할 때만 지우고, 시작 때와 다른 저장 상태는 덮어쓰지 않고, 체인에 못 물으면 판정하지 않아요. 일지는 증명 전에 바뀔 비공개 상태를 AES-256-GCM으로 암호화해 적고, 노드에 보내기 **직전에** 거래 번호와 TTL을 적어요.

## 같은 요청을 두 번 보내면 두 번 쌓이는 계약

앞 호출의 결과를 **들은 뒤** 같은 인자로 또 부른 `callTx`는 새 작업이에요. 막지 않아요. 결과를 **못 들은** 같은 요청은 시작 길(`holdUntold`)이 한 번 멈추고 알려요(I50, 위 R7). 직접 붙인 guard는 기본으로는 보내고 `earlier.sameRequest`로 말해요. 앞 호출이 끝난 뒤(`stored`·`dropped`) 같은 요청을 또 보내면, 누적형 계약(잔액 더하기, 카운터, 같은 사람의 여러 표를 받는 계약)에서는 두 번 반영돼요.

- 새 요청을 권해도 되는 것은 `wasNotSent(e)`가 참일 때와 결과가 `dropped`일 때뿐이에요(지갑 거절 `wasRefused(e)`는 같은 guard로 다시 할 때만). 예외는 `RefusedCallLandedError`예요: `wasNotSent`가 참이어도 앞 거래가 이미 들어갔으니, 또 보내면 두 번 반영돼요.
- `CallNotStoredError`(`pending`·`offline`·`busy` 등)나 넘겼는지 모르는 오류 뒤에는 새 요청을 권하지 말고 `reconcile()`만 다시 해요. 앞 거래가 아직 들어갈 수 있어요.
- 응답을 잃은 뒤 "같은 작업"임을 알아보는 것은 같은 기기, 같은 일지, 같은 인자일 때만이에요(`holdUntold`). 다른 기기, 지운 저장소, 누를 때마다 새로 만드는 인자(임의 수, 시각)까지 막아야 하면 call-guard 밖에서 풀어야 해요. 앱이 작업 식별자와 결과를 따로 보관하거나, 계약이 같은 작업을 두 번 받지 않게(일회용 값, 순번) 만들어요.
- 모델 시험은 이 규칙대로만 다시 요청하는 모의 사용자로 이것을 봐요: N번 의도하면 체인 반영 N = 기기 합계 N, 남은 일지 0(`P-intent`, 1000명). 규칙을 모르고 "됐다"는 답을 들을 때까지 같은 버튼만 누르는 사용자도 `holdUntold`면 N번 원해서 N번 들어가요(`P-press`, 1000명; 결과를 돌려주는 몇 ms 사이에 죽은 경우는 따로 셈). 사람 사용자로는 재지 않았어요.

## 앱을 올릴 때

새 판의 앱이 비공개 상태의 모양(형식)을 바꾸면, 옛 판이 남긴 일지 항목의 후보는 옛 모양이에요(I36). 순서를 지켜요.

1. 새 판이 시작하면 먼저 `reconcile()`해요. 옛 판이 남긴 후보는 옛 모양 저장소에 한 번 들어가요.
2. `pending()`이 비었는지 확인해요.
3. 비었으면 저장값을 새 모양으로 옮겨요(이전).
4. 안 비었으면(`pending`·`offline`·`conflict` 등) 이전을 미뤄요. 다음 시작 때 1부터 다시 해요.

함께 지킬 것:

- **비공개 상태 안에 형식 번호 칸을 둬요**(예: `{ v: 2, … }`). 그러면 순서를 틀려 먼저 이전했더라도 옛 후보는 `conflict`가 돼요(쓰기 0, 삭제 0). 사람이 **`resolve(key, 'store', seen)`으로 풀고, 시작 함수가 다시 이전하게 둬요**(1부터 다시). 옛 후보는 옛 모양에 그 호출이 반영된 값이라, 저장한 뒤 이전하면 새 모양 값에 그 호출이 들어가요.
- **`resolve(key, 'drop', seen)`은 쓰지 않아요.** 옛 판이 제출 직후 저장 전에 끊긴 항목(미저장)이면, 먼저 이전한 값은 그 호출의 **시작값**이라 `drop`은 착지한 호출 한 번을 잃어요(올림 시험표 A16-U3b: 5000이어야 할 값이 4000, 체인에는 있음). 이 판부터 착지한 호출의 `drop`은 `{ allowLanded: true }` 없이는 거부해요(I32 다). 저장한 뒤 지우기 전에 끊긴 항목이면 이전한 값에 이미 그 호출이 있어 `drop` + `allowLanded`도 맞지만(A16-S3b), call-guard는 둘을 가리지 못하고 `store` + 다시 이전은 둘 다에서 맞아요(A16-U3a·S3a).
- **올릴 때 일지 저장소 이름·비밀번호·`privateStateId`를 바꾸지 않아요.** 바꾸면 옛 일지가 숨어서, 옛 판이 남긴 착지한 호출을 아무도 정리하지 못해요.
- 한계: 형식 번호가 없고, 순서도 틀리고, 이전 뒤 바이트가 같은 값이면 call-guard는 구별하지 못해요. 옛 단위의 후보가 저장돼요(unit "I36 …"이 이 틈을 재현으로 남겨요).

## 계정 이전 절차

`scope` 없이 쓰던 앱이 `scope`를 주기 시작할 때, 또는 계정별 저장소로 옮길 때의 순서예요. `scope` 없이 적힌 옛 항목은 `scope` 있는 guard가 건드리지 않아요(`foreign`, I29). 옛 항목의 `prevHash`는 옛 위치 저장값 기준이라, 옛 위치에서 정리해야 해요.

1. **구판과 신판을 동시에 돌리지 않아요.** 다른 탭·프로세스에서 구판이 같은 일지를 쓰고 있지 않게 해요.
2. 옛 항목을 만든 계정에서, **옛 위치의 비공개 상태 저장소로 `scope` 없는 guard**(옛 설정 그대로)를 만들어 `reconcile()`해요.
3. `pending()`이 비었는지 확인해요. 안 비었으면 결과대로 처리하고(`pending`이면 기다림, `conflict`면 `resolve`) 2를 다시 해요.
4. **확인할 수 없거나 읽기가 실패하면(`unreadable`, `offline`, 읽기 오류) 원본 일지와 저장소를 그대로 두고 중단해요.** 지우거나 옮기지 않아요.
5. 비공개 상태를 새 위치(계정별 저장소)로 옮겼으면, **새 위치에서 읽어 옛 값과 같은지 확인한 뒤에** 전환해요.
6. 그다음부터 `scope`를 주고 계속 줘요. 계정이 바뀌면 providers와 guard를 새로 만들어요(위 `connect()`).

**마지막 수단(번호 절차 밖):** 옛 항목을 만든 계정이 영영 없어졌을 때만 `discard(key, { id, force: true, reason, allowOtherScope: true })`를 써요. 이것도 다른 망 항목이나 체인으로 영영 정할 수 없는 손상된 항목만 지워요. 멀쩡한 항목은 거부해요(그 항목은 2의 방법으로만 정리돼요). 지우면 항목의 새 비공개 상태가 영구히 사라져요.

## 공식 도구와의 경계

| 공식 쪽 | 하는 일 | call-guard와의 관계 |
|---|---|---|
| midnight-js #807 (Durable Transactions) | 오류 없는 끊김 복구를 SDK에 넣자는 제안. 2026-12-20 확인: 열림, 연결된 PR 없음, 최신 릴리스(v6.0.0) 노트에도 없음 | call-guard는 #807이 다루는 문제의 한 구현. #807이 병합되면 공식 기능을 쓰세요 |
| midnight-js #1690·#1807 수정 | 오류가 **났을 때** 상태·서명 키를 돌려줌 | 겹치지 않음. call-guard는 오류조차 나지 않는 끊김(탭 닫기, 프로세스 종료, 연결 끊김) 뒤를 맡음 |
| Passport SDK | 백업, 기기 이동, 복구 흐름 | 본체는 손대지 않음. 옆 도구 portable은 Level 비공개 상태의 백업 파일만 다루고, 기기 이동·복구 흐름은 Passport 몫 |
| midnight-js 안내서(`docs/guides/submitting-transactions-and-handling-failure.md`) | 실패 처리를 안내해요. 새로고침·재시작·충돌 뒤 복구는 언급이 없어요(2026-12-20 확인, `docs/outbound/807-check.md`) | 그 빈칸을 부품으로 채운 것 |

**공식이 흡수하면 그걸 쓰세요.**

## 다른 면들

call-guard 꾸러미 옆에 같은 저장소에서 만드는 도구들이에요. 다섯째 물결(`dfe54ef`)부터 꾸러미 안에 들어 있어요: 진입점 `./flow`·`./ui`·`./support/schema`·`./vault`·`./portable`, 명령 하나 `npx call-guard audit|lab|doctor [--bundle]`. `.` 진입점은 이것들을 불러오지 않아요(꾸러미 smoke가 확인). 꾸러미는 아직 npm에 올리지 않았어요(`private: true`).

**설치:** `./vault`·`./portable`은 선택 동료 의존성 `@midnightntwrk/midnight-js-level-private-state-provider@^6`이 있어야 해요. 쓰는 앱이 직접 설치해요(`npm i @midnightntwrk/midnight-js-level-private-state-provider@^6`). `memory-level` 3.x는 실행 의존성이라 꾸러미와 같이 깔려요(vault의 임시 저장소).

### flow: 오류 분류와 안전한 다시 하기

- call-guard 위에 얹는 작은 층(`flow/`)이에요. 오류·결과를 다시 해도 됨 / 기다림 / 사람이 정함 / 끝 넷으로 가르고, 다시 보내기는 언제나 `guard.callTx`로 가요. 자세한 표와 API는 [flow/README.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/flow/README.md)예요.
- 다시 보내는 것은 call-guard가 "안 보냄"(`wasNotSent`)이라 하거나 체인으로 `dropped`를 증명했을 때뿐이에요. 의도에는 비공개 상태 대신 그 해시만 적어요(일지의 `prevHash`와 같은 종류).
- **guard의 `onEvent`를 `flow.onEvent`로 이어 줘요**(`createCallGuard(providers, { …, onEvent: (e) => flow.onEvent(e) })`). flow는 이벤트로 자기 항목 id를 적어서, 끊긴 뒤 다시 켰을 때 자기 보내기를 알아봐요. 이어 주지 않아도 안전한 쪽은 같지만 사람에게 넘기는 일이 늘어요. 지갑 거절(S8)은 "안 보냄" 증거로 받지 않아요: 거절된 항목 id를 의도에 적고 사람에게 넘기며, 거절된 호출이 착지했으면(`RefusedCallLandedError`) 그 id가 이 의도의 것일 때만 끝으로 봐요.
- 시험(가짜 체인, `test/logs/flow-F1F2.txt`): 끊는 지점 9개 × 10회에서 flow는 90/90 체인 반영 = 기기 반영, 이중 반영 0이에요. 같은 격자에서 단순 백오프 재시도는 6개 지점 60칸에서 이중 반영됐어요.
- **정직한 상태:** 이중 반영을 막는 힘은 주로 `guard.callTx`의 자리 정리(B1)에서 와요. flow가 "안 보냄"을 거짓으로 믿게 해도(격자 확인 M1) guard를 거치는 한 0칸이었고, guard를 우회하면(M2) 20칸이 이중 반영됐어요. 실제 devnet·Lace로는 안 돌렸어요.

### support: `doctor --bundle`

- 지원 요청용 진단 묶음을 만들어요. Node는 `CALL_GUARD_PASSWORD=... node support/cli.ts --journal <dir> [--indexer <url>] [--out file.json]`, 브라우저는 저장소의 `support/browser.ts`에 있는 `browserBundle()`이에요(꾸러미의 공개 진입점이 아니에요, 한계 29). 둘 다 같은 스키마(`call-guard-support/1`, `support/schema.json`)를 써요.
- 일지를 읽기 전용으로 열고 `EntryInfo`(새 비공개 상태 없음)만 담아요. 비밀번호는 길이 등급만 적어요.
- 시험(`test/logs/support-unit.txt`): 24개 검사, 두 생산자 모두 스키마 통과, 표식 4개로 찾은 평문 0건.
- `npx call-guard doctor --bundle --journal <dir>`로도 돌아요(아래 "명령 하나").
- **정직한 상태:** Lace 시험 페이지의 내보내기를 새 꼴로 바꿨지만 실제 브라우저로는 안 돌렸어요.

### audit: DApp 소스에서 확인할 곳 찾기

- `node audit/cli.ts <폴더> [--json] [--include-tests] [--notes]`는 소스를 읽기만 하고, DAPP-SCAN(12개 저장소)에서 손으로 찾은 패턴을 파일:줄로 알려 줘요. 규칙과 거짓 양성·음성 예는 [audit/RULES.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/audit/RULES.md)예요.
- 결과는 **확인할 곳**이지 취약점 판정이 아니에요. 줄 단위 정규식 점검이라 문맥을 몰라요. 네트워크 호출은 0건이에요.
- **정직한 상태:** DAPP-SCAN 밖 앱 3개(midnight-examples)에서 정밀도는 13.6%(조정 전), 조정 뒤 31.3%(15/48)예요. 조정 뒤 숫자는 그 앱들을 보며 맞춘 것이라 낙관적이에요. 조정 중 안 본 투표 예제에서는 5곳을 알렸고 맞은 것은 0곳이었어요(`test/logs/audit-outside-midnight-examples.txt`). `npx call-guard audit <폴더>`로도 돌아요.

### vault: 공식 Level 저장소를 감싸는 얇은 층

- `@proof-kit/call-guard/vault`의 `createVault({ name, accountId, password, networkId, indexerUri, signingKeyDelegate })`는 공식 `levelPrivateStateProvider`(6.0.0)를 감싼 `PrivateStateProvider`를 돌려줘요. 암호화·계정 분리·비밀번호 교체는 **Level 것 그대로**이고 새 암호는 없어요. vault를 빼도 같은 이름·계정·비밀번호의 맨 Level이 앱 상태를 다 읽어요.
- 더하는 것: 쓰기마다 메타 표시로 끊긴 쓰기를 다음 접근에서 풀기, `update(addr, id, fn)`(Web Locks 안에서 읽고-고치고-쓰기, 두 탭이 동시에 써도 안 잃음), 처음 열 때 소금 경주 막기, 키마다 세대·계보(백업 판정용), 망 기준점, `environment()`.
- **다른 망의 저장소는 붙이지 않아요.** 저장소에 망 id, 제네시스(0번 블록), 1번 블록을 함께 적고, 다르면 `open()`·`create()`와 모든 쓰기가 `VaultNetworkError`(`storedNetwork`, `currentNetwork`)를 던져요. 아무것도 안 지우고, 맨 `get()`은 읽기가 되고, 원래 망으로 돌아가면 그대로 열려요. 같은 망 id와 제네시스로 다시 만든 devnet도 1번 블록으로 갈라요. 이 칸이 없는 옛 저장소는 그대로 열리고 다음에 망을 읽을 때 채워요. 옛 망의 상태를 치우고 새 망에서 시작하려면 `archive()` 뒤 `rebaseNetwork()`예요.
- guard와는 `privateStateProvider: vault`, `scope: vault.scope`로 묶어요. 쓰는 법과 한계 전부: [vault/README.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/vault/README.md).
- 시험(실제 Chromium 1243, `test/logs/vault-*.txt`): V1 새로고침·탭 닫기·렌더러 크래시·브라우저 강제 종료 × 20 = **80/80** 상태·서명 키 같음. V2 두 탭 `update()` 50회씩 → **3/3회** 100 반영·세대 +100(감싸지 않은 대조군은 3회 모두 쓰기를 잃음: 7개, 18개, 14개, `test/logs/vault-browser-v2.txt`). 소금 경주 상태·서명 키 각 **0/10**(대조군 10/10). V3 프로필 파일 전체 표식 **0건**(대조군은 찾힘). V4 본체 브라우저 시험이 vault 위에서 8종 8/8, 전체 **14/14**. 망 바뀜 Q4 20/20, "망 검사 빼기" 변이 20/20 빨강(`test/logs/vault-q4.txt`).
- **정직한 상태:** 가짜 체인 + 실제 Chromium이에요. 실제 devnet에서는 시작 길 안에서 Node로만 돌렸고(합격 시험 2회차), 브라우저 + devnet과 Lace로는 안 돌렸어요. 제3자 앱에 끼우기(V5, bboard)는 아직이에요. 서명 키 멤버 셋(`signingKeyMeta` 등)은 VAULT3(`ac0ff11`)에서 더했어요. 서명 키가 든 백업의 내보내기·가져오기는 Node + memory-level의 진짜 vault 위에서만 시험했어요(`test/logs/portable-realvault.txt`).

### portable: 백업 내보내기·가져오기

- `@proof-kit/call-guard/portable`의 `exportBackup({ password, vault: fromVault(vault), journal, networkId, indexerUri })`가 `.cgbackup` 파일(글자)을 만들고, `inspectBackup(file, ctx)`이 키마다 판정만, `importBackup(file, ctx, choices?)`가 쓰기까지 해요. 안은 공식 `PrivateStateExport`, 겉은 `call-guard/seal` 봉투라 새 암호가 없어요. 대기 중인 호출의 일지 항목도 실려서 가져온 기기가 체인에 물어 마저 정해요.
- 판정은 키마다 10가지(`unreadable`·`foreign`·`busy`·`same`·`fresh`·`newer`·`older`·`diverged`·`unknown`·`carried`). 오래된 백업(`older`)·갈라진 상태(`diverged`)·알 수 없음(`unknown`)은 덮지 않고, 사람이 그때 본 값(`seen`)을 들고 고를 때만 써요. 쓰기는 비교 후 쓰기 하나뿐이라 그 사이 바뀐 키는 `race`로 남아요.
- 형식 문서: [docs/BACKUP-FORMAT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/BACKUP-FORMAT.md). 규칙 원본: `docs/product/CONTRACTS.md` 2·3절.
- **지갑 거절(S8)과 옮기기:** 거절된 호출, 옆으로 옮긴 호출(`<자리>.r.<id>`), 거절된 호출을 지나간 호출(`passedBy`·`passedRefused`)은 싣지 않아요. 두 번 착지를 지키는 것이 원래 기기 일지의 옆 항목이라서, 반만 옮기지 않고 분명히 거부해요: 내보내기는 그 키를 `busy`로 빼고, 그런 표시가 든 파일은 `unreadable`, 옆 항목이 있는 기기로 가져오면 그 키는 정해질 때까지 `busy`예요(BACKUP-FORMAT 5절). 거절됐다던 호출이 착지해 저장까지 끝난 표식은 내보내기를 막지 않고 싣지도 않아요. 표식이 있는 기기로 가져오면 `busy`이고, 사용자에게 알리고 `acknowledge()`하라고 말해요.
- 시험(`test/logs/portable-*.txt`): P1 판정표 **28/28**(`test/logs/portable-P1-verdicts.txt`, 줄마다 "바뀐 것 없음" 또는 "정확히 이 키만"). P3 오래된 백업 덮기 **20/20** 거부·상태 해시 불변. P4 가져오기 도중 끊기 같은 프로세스 **87곳**(가져오기 7종)과 실제 SIGKILL **15/15**에서 잃은 상태 **0**. P5 백업 파일·사건·오류에 표식 **0건**, 디스크 임시 파일 0. P6 이름 붙은 변이 **5/5**, 덤 **48/48**를 시험이 잡음(`test/logs/portable-P6-mutants.txt`). 진짜 vault 위 **17/17**(S8 넷 포함)(서명 키 포함, `test/logs/portable-realvault.txt`).
- **정직한 상태:** Node + memory-level에서만 돌렸어요(브라우저 가져오기·실제 망 없음). 프로필 복사로 같은 vault id가 두 곳에 있으면 `newer`·`older`가 틀릴 수 있어요(vault 한계 8). 기기 이동 모드는 없어요.

### lab: 손실 시험기

- `npx call-guard lab`(저장소에서는 `node lab/cli.ts lab`)이 대상(DApp 구현)을 장면 25개(1–26, 22는 별칭; [lab/README.md](lab/README.md))에 돌려 "체인에 착지한 호출을 기기가 잃는지"를 격자로 보여 줘요. 결과는 `report.json`·`report.html`·`runs.jsonl`. `--runner kill`은 자식 프로세스 SIGKILL, `--runner tab`은 Chromium 탭 닫기, `all`은 셋 다예요. **설치한 꾸러미에서는 `fake`와 `kill`만 돌아요**(한계 29). `--subject-module 내파일`로 내 대상을 붙여요. 자세한 것: [lab/README.md](lab/README.md).
- **정직한 상태:** 가짜 체인만이에요(devnet·testkit 실행기는 아직). `@tab` 실행기는 내장 대상 둘만 돌려요.
- 격자는 세 벌이고 숫자가 서로 달라요(격자가 달라서예요). 셋 다 출처와 잰 것을 아래 ["격자 숫자 셋"](#격자-숫자-셋)에 적었어요. 390/390 같은 통과 수는 자기 명세 적합 시험이고, 비교 우위가 아니에요.

### 명령 하나: `npx call-guard`

```sh
CALL_GUARD_PASSWORD=... npx call-guard doctor --journal <dir> [--indexer <url>]                    # 일지 읽기만, 항목마다 한 줄
CALL_GUARD_PASSWORD=... npx call-guard doctor --bundle --journal <dir> [--indexer <url>] [--out f.json]  # 지원 묶음(support)
npx call-guard audit <폴더> [--json] [--include-tests] [--notes]                                     # 소스 읽기만(audit)
npx call-guard lab [--runner fake|kill] [--runs N] [--out DIR]                                       # 손실 시험기(lab)
```

`audit`·`lab`은 부를 때만 불러와서 `doctor`는 그 코드를 읽지 않아요. 꾸러미 smoke(`node test/pack/smoke.mjs`)가 설치한 꾸러미로 네 명령과 진입점 9개(`./start` 포함)를 돌려요.

## 한계

1. **사람이 실제로 겪은 기록은 0건이에요.** 모든 근거는 일부러 끊은 시험이에요. 호출당 실제 유실 빈도는 몰라요.
2. **call-guard를 실제 Lace에 붙여 돌린 적은 없어요.** 지갑은 testkit 지갑(wallet-sdk-facade)을 따로 띄워 대신했어요. Lace만 따로 본 것은 있어요(2026-12-22, 스토어 배포판 2.5.3, 자체 devnet, NIGHT 이체. 계약 호출 아님): 노드 연결을 끊으면 거래가 들어갔는데도 약 40초 동안 답이 없었고(1회), 만료된 거래의 거절은 이름 `Error`, 빈 메시지, `code` 없음이었어요(2/2). 거절 답은 한계 24예요.
3. **midnight-js 6.0.x에서만 시험했어요.** 0.1.1-rc2로 다시 돌린 것은 `npm test`, 꾸러미 설치 smoke, T3(lab 격자 + 로컬 devnet, [docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md))예요. 0.1.1-rc3 후보(`70ac09b`, 판 고정 아님)는 독립 합격 시험 2회차에서 자동 시험 묶음과 로컬 devnet 장면을 돌렸어요([ACCEPTANCE-RC3-R2](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/ACCEPTANCE-RC3-R2.md)). 아래 "시험 결과"의 나머지 기록은 0.1.0 이전 판이에요. Preview·실제 Lace에서는 rc2·rc3를 돌리지 않았어요.
4. **약 21.5초라는 틈은 testkit 지갑, 계약 1개, 끊김 없는 5회 기준이고, 잰 구간은 "지갑에 넘긴 뒤(증명·잔액 맞추기 끝) → 저장"이에요.** 지갑 제출이 돌아온 뒤 저장까지는 약 0.4초이고, 노드가 거래를 받은 시각은 기록하지 않았어요. 21.5초의 대부분은 testkit 지갑의 제출 호출이 돌아오기까지의 시간이라, Lace가 더 빨리 돌려주면 줄 수 있어요. 로컬 devnet(브라우저 시험)에서는 제출 뒤 저장까지 약 1초였어요. **정정:** `test/logs/preview-RESULT.md`의 "거래가 기기를 떠난 뒤 … 약 21.5초", "노드가 받고 최종 확정될 때까지 기다림 약 21초"는 잰 구간이 아니에요. 원본 `test/logs/preview-run2.txt`의 `bal`·`sub`·`saved`는 지갑 `/balance` 반환, 지갑 `/submit` 반환, 저장 시각이에요(`test/rolling.ts:33-34`). 끊김 없는 5회(#9·#11·#23·#24·#29)에서 `bal`→`saved` 중앙값 21,515ms(18,460~22,251), `sub`→`saved` 중앙값 407ms예요. 그 로그는 시험 장치 기록이라 고치지 않고 여기서 정정해요.
5. **다른 기기에서 바꾼 비공개 상태는 감지하지 못해요.** 한 기기의 일지와 저장소만 봐요.
6. **부하 분산기 뒤에 높이가 다른 인덱서 복제본이 여럿이면** 착지한 거래를 "없음"으로 볼 수 있는 틈이 남아요. `indexerUri`를 인덱서 하나(또는 고정 세션)로 두면 없어져요. 이런 인덱서로는 시험하지 않았어요. 인덱서의 전제(착지한 거래는 결과와 함께 찾음, 없는 번호는 명시적 빈 답, 연속 100회 높이가 줄지 않고 같은 높이의 해시가 같음, 제네시스 해시가 읽힘)는 실제 인덱서 하나씩으로 확인했어요: Preview 8/8(rc5 조회와 구간·호출 정보 검사 P5 포함, `test/logs/indexer-live-F5.txt`; 앞선 7/7 `test/logs/indexer-live.txt`는 rc4 이전 조회), 로컬 devnet 8/8(`test/logs/indexer-live-devnet-F5.txt`), 두 망의 제네시스가 다름(`test/logs/indexer-live-devnet.txt`).
7. **전원 차단·OS 충돌은 시험하지 않았어요.** 파일 일지는 fsync 순서까지만 시험으로 봤고, 디스크에 닿는지는 OS·파일 시스템 전제예요. 디렉터리 fsync를 못 하는 플랫폼에서는 전원 차단 때 이름 바꾸기가 사라질 수 있어요. 잠금 파일(`.lock`·`.hold`)은 fsync하지 않아요(충돌 뒤엔 주인 없는 잠금으로 깨져요).
8. **가상 사용자 시험은 대용 검증이에요.** README와 꾸러미(tgz)만 받은 에이전트가 끼워 본 시험이고 사람 시험이 아니에요. 가상 사용자 4(새 맥락의 Sonnet)는 README, 꾸러미, call-guard가 들어 있지 않은 일반 SDK 투표 DApp(기준 커밋 741256d)만 받고 도움 0회, 막힘 0으로 끼웠어요(그때 꾸러미는 0.1.0-rc1 이름이었어요. `git diff --stat` +16/−2; 끊는 시험 장치 1줄 포함). 제출 직후 프로세스를 끊고 → 다시 실행 → `reconcile: stored (landed in block 1057; saved)`, 공개 단계에서 그 표가 집계됐어요(yes=1, `test/logs/virtual-user-4.md`). 가상 사용자 3은 call-guard 사용부가 이미 들어 있는 `test/vote.ts`를 받아서 근거에서 뺐어요.
9. **조사한 제3자 DApp 26개 중 일지가 꼭 필요한 건 6개예요.** 나머지는 상태가 체인에 다 있거나, 비밀을 주 비밀에서 파생하면 일지 없이 풀려요(DESIGN.md).
10. **비공개 상태의 값 범위가 닫혀 있어요**(I26, "쓰는 법" 전제 셋째). 범위 밖 값이 든 상태로는 호출이 시작되지 않아요(`JournalValueError`, 아무것도 안 보냄). 저장된 상태가 대기 중에 범위 밖 값으로 바뀌면 `reconcile`은 해시로 정하지 않고 `conflict`(아무것도 안 씀, 항목 남김)로 돌려주니 `resolve()`로 정하세요. `stateHash`는 0.1.0-rc2부터 객체 열쇠 순서와 무관해요. 그래서 rc1이 남긴 일지 항목은 `conflict`로 보일 수 있으니, 올리기 전에 rc1로 `reconcile()`해서 일지를 비우세요. 그런 항목도 `resolve()`로 정할 수 있어요(0.1.0-rc3부터 `resolve(key, 'store')`가 저장 뒤 거짓 I5 오류 없이 항목을 지워요). 실제 DApp 상태에 이런 값이 얼마나 흔한지는 조사하지 않았어요.
11. **인덱서가 확정된(finalized) 블록만 보여 준다는 전제에 기대요.** `stored`(저장)와 `dropped`(버림의 근거인 체인 시간)는 인덱서가 보여 준 블록이 되돌려지지 않는다는 뜻이에요. Midnight 인덱서(`midnight-indexer` v4.4.0)는 노드의 확정 블록 구독만 원천으로 써요(코드 읽기: `chain-indexer/src/application.rs:422`, `src/domain/node.rs:36-43`; 돌린 이미지 4.4.101과 같은 판인지는 확인 못 함). 확정 전 블록을 보여 주는 인덱서나 직접 만든 `ChainReader`라면 되돌려진 블록 때문에 착지하지 않은 거래를 저장할 수 있어요(docs/INVARIANTS.md I1 "전제").
12. **지갑에 넘기기 전에는 시간 제한이 없어요.** 넘긴 뒤는 끝이 있어요(I49): 체인에 보이면 그때, 아니면 `waitMs` 뒤에 끝나고, 지갑이 답하지 않아도 같아요. 합격 시험 2회차가 찾은 답 없는 제출(N1, `70ac09b`에서 10/10 저장 안 됨)은 그 뒤 고쳤고, 고친 쪽이 따로 띄운 devnet에서 대역 지갑으로 88회 돌려 확인했어요(`test/logs/devnet-r5-silent-wallet.txt`). 독립 회차로는 아직 확인하지 않았고 실제 Lace로도 안 돌렸어요. **넘기기 전:** `createUnprovenCallTx`, 증명 서버, 지갑의 잔액 맞추기, 비공개 상태 저장소가 답하지 않으면 그 `callTx`는 끝나지 않아요. 그 비공개 상태의 다음 호출은 그 프로세스를 끝낼 때까지 `PendingCallError`, `reconcile`은 `busy`예요(같은 일지 폴더를 쓰는 다른 프로세스에서도: 멈춘 호출도 `hold`를 계속 새로 적어요). 아무것도 보내지 않았으니 잃는 것은 없고, 프로세스를 끝내거나 페이지를 새로 열면 다음 호출이 그 예약을 지우고 시작해요. 필요하면 증명 공급자 쪽에 시간 제한을 두세요. 넘긴 뒤 저장소가 답하지 않는 것도 제한 밖이에요(항목은 일지에 남아요).
13. **해시와 일지 쓰기는 동기이고 상태 크기에 비례해요.** 정규 해시(`stateHash`)는 1MB 상태에 한 번 약 0.25초(8MB 약 1.9초) 이벤트 루프를 멈춰요. 호출 하나가 해시 4번쯤과 일지 쓰기 3번을 하니 1MB 상태면 합쳐 1초가 넘어요. 보통의 비공개 상태(열쇠, 카운터; 투표 DApp 크기면 범위 검사와 해시를 합쳐 호출당 약 0.014ms)에서는 무시할 만해요(Fable F2 측정, `docs/FABLE-REVIEW-F2.md` "성능").
14. **`scope` 없이 적힌 항목은 `scope` 있는 guard가 건드리지 않아요**(I29, 0.1.1). rc3 이하나 `scope` 없이 만든 항목은 `scope` 있는 guard에게 `foreign`이에요(저장·삭제·`resolve` 안 함). 그 항목을 만든 계정에서 `scope` 없는 guard로 `reconcile()`해 비운 뒤 `scope`를 주기 시작하세요("계정 이전 절차"). 0.1.0까지는 `scope` 있는 guard도 옛 항목을 예전처럼 정리해서, 다른 계정의 guard가 열면 그 계정 저장소에 쓸 수 있었어요. `scope`를 준 guard는 같은 (계약, 비공개 상태 id)에 그런 옛 항목이 남아 있으면 새 호출을 `PendingCallError`로 막아요. 옛 항목이 읽히지 않으면(비밀번호가 다름, 파일 손상, 읽기 오류) `discard(key)` 전까지 막혀요(0.1.0-rc5부터). 반대로 `scope`를 빼거나 값을 바꾸는 쪽은 막지 못해요("쓰는 법" 전제 넷째의 양방향 전제). `scope` 값이 계정을 제대로 가르는지는 앱 몫이고, 실제 Lace 계정 전환으로는 시험하지 않았어요(가짜 SDK, 실제 Chromium + 가짜 인덱서 `test/browser/run.ts`; I28·I29의 Chromium 시험 9–14번은 A13에서 돌려 14/14, `test/logs/browser-A13.txt`).
15. **인덱서 세부 정보(`detail`) 글자에 길이 상한이 없어요.** 직접 만든 `ChainReader`가 구간·호출을 수천 개 주면 `detail`이 수만 자가 되고, 16자 이하 주소·진입점의 제어 문자는 걸러지지 않아요. 판정과 저장 상태에는 닿지 않고 이벤트·오류 글자만 길어져요(Fable F5 권장 2, `docs/FABLE-REVIEW-F5.md`; `src/`를 고정하려고 0.1.0에서 고치지 않음). 모델 시험의 무작위 생성기에 읽기 실패 단계(`corrupt`·`eio`)는 0.1.1-rc1에 더했어요. 올림은 여전히 고정 시나리오 3개로만 봐요(F5 권장 3).
16. **멈춘 프로세스의 지원 범위**(I34). 같은 파일 일지 폴더를 쓰는 다른 프로세스가 있을 때, `holdStaleMs`(기본 30분)보다 오래 멈췄다 깨어난 프로세스는 비공개 상태 저장과 일지 삭제 직전에 잠금을 다시 보고, 잃었으면 쓰지 않아요(0.1.1). 그 확인과 쓰기 사이의 밀리초 창에 멈췄다 깨어나는 경우는 지원 범위 밖이에요. 판정 뒤 저장 전에 멈추는 실제 두 프로세스 시험은 아직 안 했어요(MASTER-PLAN A15).
17. **제출 직전 계정 확인 뒤의 창**(I28-1b). `scopeNow`를 주면 제출 직전에 지금 계정을 한 번 더 봐요. 그 확인과 지갑이 실제로 서명·제출하는 사이에 계정이 바뀌면, A의 호출이 B의 제출자로 나갈 수 있어요(A에 한 번 저장, B가 수수료를 냄). 이 창은 지갑 몫이고, Lace가 승인 창에서 어느 계정으로 서명하는지는 확인하지 않았어요.
18. **형식 번호 없이 앱을 올리면 남는 틈**(I36). 형식 번호가 없고, `reconcile()` 전에 이전했고, 이전 뒤 바이트가 같은 값이면 옛 단위의 후보가 저장돼요("앱을 올릴 때").
19. **Node `worker_threads`는 지원 범위 밖이에요.** 한 프로세스의 두 워커가 같은 파일 일지를 쓰면 서로를 "같은 pid, 다른 실행 = 죽은 주인"으로 봐서 살아 있는 워커의 잠금을 깰 수 있어요. I34가 제출·저장 직전에 막지만 시험하지 않았어요. 워커마다 다른 비공개 상태를 쓰거나, guard는 한 스레드에서만 쓰세요.
20. **vault: 앱이 `get` 뒤 `set`을 따로 부르면 읽고-쓰기 경주를 못 막아요.** 막으려면 `update()`를 써요(vault 한계 1).
21. **vault: OS 크래시·전원 차단은 마지막 쓰기를 잃을 수 있어요.** 일지 DB(IndexedDB 일지)와 Level DB 사이의 쓰기 순서는 보장하지 않아요. V1의 80/80은 새로고침·탭 닫기·렌더러 크래시·브라우저 강제 종료이고 이 둘 밖이에요(vault 한계 2).
22. **vault: vault를 거치지 않은 쓰기는 감지만 해요.** 맨 Level이나 다른 코드의 쓰기는 다음 접근에서 `outsideWrites + 1`, 세대 +1, `warning`으로 알리고 지우지 않아요. 그런 쓰기끼리 직렬화는 없고, 범위 밖(`'opaque'`) 값에서 범위 밖 값으로 바뀐 쓰기는 해시가 같아 감지하지 못해요(vault 한계 3).
23. **vault: `deviceSecret()`은 비밀번호를 IndexedDB에 평문으로 둬요.** 같은 기기의 코드·사람에게 보호가 없어요. 그 DB를 잃으면 저장소는 읽기 불가로 멈춰요(덮어쓰거나 지우지는 않음). 백업에 실리지 않아요(vault 한계 5).
24. **지갑 거절 뒤 "다시 해도 괜찮아요"는 같은 일지에서만 맞아요**(I35 S8). 거절된 항목을 먼저 묻는 것은 같은 일지를 쓰는 guard예요. 다른 기기·다른 도구·지운 일지로 다시 보내면 앞 요청이 늦게 착지해 두 번 될 수 있어요. **같은 일지에서도 30초 창 뒤가 남아요:** 다시 누르면 거절부터 30초(`refusedSettleMs`)까지 앞 거래를 기다렸다 보내는데, 거절됐다던 거래가 그보다 늦게 보이면 둘 다 착지해요. 조용하지는 않아요: `conflict`(`double-landing`)로 사람에게 가요. 잰 것(로컬 devnet, 6초 블록): 넘긴 뒤 보이기까지 25번에서 13.1–19.7초(중앙값 16.7초), 부하가 걸린 한 번은 거절 뒤 22.6초라 여유는 7초쯤, 블록 하나예요. 창을 끄면 2/2가 둘 다 착지했고, 창을 켠 뒤 30초를 넘긴 사례는 나오지 않았어요. 더 느린 망이면 `refusedSettleMs`를 늘리세요. 완전히 막으려면 TTL + 여유(약 12분)를 기다려야 해서 고르지 않았어요. **비용:** 진짜 거절 뒤 바로 다시 누르면 창의 나머지만큼 느려요(devnet 3/3에서 약 17.5초 → 44.5–46.4초). **언제 생기나:** 실제 Lace 2.5.3을 devnet에서 돌려 보니(2026-12-22, call-guard 없이) 한 번의 `submitTransaction`이 보낸 뒤 `Rejected`로 답한 적은 없었고 소스에도 그런 길이 없었어요. **같은 바이트를 다시 내면** 생겨요: 보낸 뒤 확장이 꺼졌거나(5회) 자동으로 잠겼을 때(1회) 다시 내자 6/6이 `Rejected`였는데 거래는 모두 들어갔어요. 그래서 앱이 `submitTx`를 자기 재시도로 감싸면 만날 수 있어요. 실제 사용에서 얼마나 잦은지는 몰라요.
25. **`open({ phase: 'submitted' })`는 옆의 거절된 호출을 지나간 것으로 적지 않아요**(I35 8 남은 틈). 이미 보낸 호출을 다른 기기에서 옮겨 와 옆으로 옮긴 거절된 호출 곁에 열면 `passedRefused`가 없어요. 둘 다 착지하면 연 호출은 혼자인 듯 `stored`, 옆 호출은 `conflict`(이유 `double-landing`이 아님)로 사람에게 가요(`test/portable.realvault.ts` "limit"). portable은 이 길에 들어가지 않아요: 옆 항목이 있는 키는 내보내지도 가져오지도 않아요(`busy`, open 직전에 다시 물어 `race`). 앱이 `open()`을 직접 부를 때만 남아요.
26. **`type` 없는 `{ code: 'Rejected' }`는 거절이 아니에요**(S8 좁힘). 모호한 쪽(`CallNotStoredError`, `pending`)이라 TTL + 여유까지 그 비공개 상태의 다음 호출을 기다리게 해요. 진짜 DApp connector 오류는 `type`을 실어요. 앱이 확실히 안 보낸 것을 알면 `submitTx`에서 `NotSentError`를 던져요.
27. **앱이 저장이 끝난 상태를 스스로 덮어써도 기본으로는 막지 않아요(엄격 모드 없음)**(심사 장면 H13, 합격 시험 2회차에서 10/10 분실). 끊긴 호출을 다음 시작 때 정리해 저장한 **뒤에** 앱이 새로 만든 값을 `set()`으로 쓰면, 열린 항목이 없고 원해서 한 쓰기와 구별할 표시도 없어요. 첫 값은 `set()` 대신 vault `create()`(시작 길 `joinAsNew()`)로 쓰세요: 저장된 상태가 있으면 거부해요. 정리가 **끝나기 전에** 덮어쓰면 조용하지 않아요: `conflict`로 남고 `resolve(key, 'store', seen)`로 되살려요(`test/vault.h13.ts`).
28. **vault 저장소의 비밀번호는 한글·악센트 글자의 꼴(NFC·NFD)이 다르면 다른 비밀번호예요.** 앱이 비밀번호를 받을 때 `.normalize('NFC')`를 하세요. 틀리면 읽기 불가로 멈추고 지우지 않아요. 일지와 백업 파일(portable)은 두 꼴을 다 시도해요.
29. **설치한 꾸러미에서 안 되는 것 둘.** `lab --runner tab`·`all`, `lab --bench`, `lab --mutants`는 저장소의 소스와 시험 파일이 있어야 해서 한 줄 오류로 멈춰요(종료 4). 브라우저용 `browserBundle()`은 공개 진입점이 없어요: 앱에서 진단 묶음이 필요하면 저장소의 `support/browser.ts`를 복사하거나 Node에서 `npx call-guard doctor --bundle`을 쓰세요.
30. **답하지 않는 지갑과 두 번 보냄을 고친 뒤 남은 것**(R5·R7). ① 지갑이 잠긴 채면 그 비공개 상태는 지갑을 열고 누를 때까지, 아무도 안 누르면 TTL + 여유(TTL 10분이면 약 12분)까지 기다려요. ② **같은 요청을 알아보는 것(I50)은 이 기기의 이 일지, 같은 인자, `holdUntold`를 켠 guard(시작 길)에서만이에요.** 다른 기기, 지운 저장소, 누를 때마다 새로 만드는 인자(임의 수, 시각), 시작 길을 안 쓰는 앱에서는 둘 다 들어갈 수 있어요. 인자가 아니라 비공개 상태나 witness로만 다른 요청은 거꾸로 같아 보여 한 번 멈춰요. 결과를 돌려주는 순간의 몇 ms 사이에 죽으면 못 들은 것이 남지 않아 다음 누름이 나가요. 일부러 똑같은 일을 하나 더 하려는 사람은 앞 결과를 못 들었을 때 한 번 더 눌러야 해요. ③ 옛 코드를 연 탭은 옛 잠금만 알아서, 새 탭의 호출이 기다리는 동안 누르면 그 호출을 앞 호출로 정리해요: 저장은 하지만 `earlier`로 알리지 않고 I50 표식도 남기지 않아요. 새 판을 올리면 열린 탭을 새로 고치게 하세요. ④ `no-wallet-answer`는 지갑이 아직 사람에게 묻는 중일 수도 있어요: 그 뒤 승인하면 거래가 나가요(일지가 지켜요).

불변 조건 문서(docs/INVARIANTS.md)에 적힌 남은 틈, 전부:

여러 프로세스가 같은 일지를 쓸 때
- **같은 파일 일지 폴더**를 쓰는 OS 프로세스 둘은 막아요(키별 `hold`·작업 잠금, 두 프로세스 시험 3경우 × 50회 × 씨앗 7개 모두 50/50). 아래는 막지 않거나 시험하지 않았어요.
- 프로세스마다 **다른 일지 폴더**로, 또는 `hold`가 없는 직접 만든 `JournalStore`로 같은 비공개 상태 저장소를 쓰면 프로세스 사이 겹침을 못 막아요.
- 앱이 guard 밖에서 비공개 상태 저장소에 직접 쓰면 `conflict`로 잡히지만, 읽고 쓰는 사이의 짧은 창은 남아요.
- 잠금은 **새로 적힌 뒤로** 한도가 지나면 깨요: `hold`는 `holdStaleMs`(기본 30분), 작업 잠금은 30초. `hold`를 쥔 쪽은 `holdStaleMs / 3`마다 시각을 새로 적으니(0.1.0-rc2부터; rc1은 같은 호스트의 살아 있는 주인의 `hold`도 30분 뒤 깼어요) 호출이 오래 걸려도 깨지지 않아요. 깨지는 것은 새로 적지 못하는 쪽뿐이에요: **다른 호스트(NFS 같은 네트워크 파일 시스템)** 의 죽은 주인, 그리고 한도보다 오래 **멈춘(얼어붙은) 프로세스**. 멈췄던 프로세스가 깨어나 계속하면 겹칠 수 있어요. 0.1.0-rc3부터 파일 일지는 새로 적으려다 남의 잠금을 보면 `hold`를 잃은 것으로 표시하고, `callTx`는 보내기 직전에 그 표시를 보면 보내지 않아요(`PendingCallError`, 아무것도 안 보냄). 그 확인과 보내기 사이, 그리고 깨어난 주인이 잠금을 읽고 새로 적는 사이의 아주 좁은 창은 남아요. 0.1.1부터는 `reconcile`·`resolve`·`discard`도 저장·삭제 직전에 같은 표시를 보고, 잃었으면 더 쓰지 않아요(`busy`, 한계 16). 해제에 실패한 자기 잠금(`.hold`)은 같은 프로세스가 곧바로 다시 잡아요(I30). `holdStaleMs`는 유한한 양수여야 해요(`Infinity`는 생성자가 거부).
- 충돌 직후 같은 호스트에서 **pid가 재사용**되면(다른 프로그램이 그 pid를 받음) 그 `hold`는 `holdStaleMs`까지 살아 있는 것으로 보여 그 상태가 막혀요.
- 주인이 죽은 잠금을 **셋 이상**이 같은 순간 깨려 하면 둘이 동시에 쥘 수 있어요(충돌 직후 + 3프로세스 + 마이크로초 창, 시험 안 함). 같은 경합에서 살아 있는 주인이 최대 30초·`holdStaleMs` 동안 막힐 수 있어요.
- **세 개 이상 프로세스**는 시험하지 않았어요.
- 파일 일지는 `link()`·`rename()`이 원자적인 로컬 파일 시스템을 전제해요. **`link()`를 못 하는 파일 시스템**(일부 FAT·exFAT, 일부 네트워크 파일 시스템)에서는 `create`가 던져서 호출이 시작되지 않아요(안전한 쪽이지만 쓸 수 없음).

판정과 정리
- 제출 전 실패 뒤 일지 항목 지우기 자체가 실패하면 예약이 남아, Node에서 같은 상태를 `maxBuildMs`(기본 30분) 동안 막을 수 있어요. 파일 일지 `create` 뒤 디렉터리 fsync가 `EIO`로 실패할 때도 같아요.
- 노드 거절 판정은 오류 문구(`Invalid Transaction` 또는 `1010:` 꼴, 전송 낱말이 없을 때만: S8에서 좁힘)에 기대요. 오류 문장에만 쓰고, 거절과 전송 오류는 같은 길(체인에 물음)이라 판정에는 영향이 없어요.
- 거래 번호·TTL이 빠지거나 깨진 손상된 항목은 `discard(key, { force: true, reason })`로만 나가요. 인덱서가 뒤처져 착지한 거래를 아직 못 보여 주는 동안이면, 깨진 TTL + 번호가 있는 항목을 `force`가 지울 수 있어요(깨진 TTL로는 체인 증명이 원리적으로 불가능해서, 사람이 고르는 손실로 둬요).
- 직접 만든 `ChainReader`가 16진수가 아닌 거래 번호에도 답한다면, 실제로는 정할 수 있는 항목을 손상으로 보고 `force`를 허용해요(guard는 그런 번호를 적지 않으니 외부 작성자일 때만).
- 제출 전 손상된 항목을 `force`로 지우는 순간 다른 프로세스가 같은 호출을 만들고 있었다면, 그 호출이 항목을 다시 만들어요. 잃는 것은 없지만 겹침 검사(`create`)를 거치지 않아요.
- 직접 만든 `ChainReader`가 답에 `network`를 주지 않으면 망이 적힌 항목은 영원히 `offline`이에요(안전한 쪽).
- 제출 전 실패로 이 호출이 자기 항목을 지운 경우에는 `settled` 사건이 없어요(화면·측정이 그 경우를 못 봐요. 안전 문제는 아님). 죽은 주인의 예약을 넘겨받는 경우는 B 묶음부터 `settled` 사건이 나가요.
- IndexedDB 일지에 평문이 남지 않는다는 건 실제 Chromium 프로필 파일 전체에서 표식 문자열을 찾아 0건으로 확인했어요(암호화를 끈 대조 실행에서는 찾힘, `test/logs/browser-plaintext-F5.txt`). Chromium 한 판(1243)에서만 봤어요. DApp이 자기 `JournalStore`를 직접 읽으면 평문 후보 상태를 볼 수 있어요(guard 밖).

본체가 안 하는 일: 백업·기기 이동(Passport SDK 몫. Level 상태 백업 파일은 옆 도구 portable), 서명 키, 배포(deploy) 감싸기, 검증키 검사(midnight-js 6.0.0이 증명 전에 막음), 일지 없이 이미 잃은 상태 되살리기.

## 필요 없는 경우

- **비밀이 주 비밀에서 파생되는 DApp.** 비공개 상태가 "주 비밀 + 공개 값"으로 다시 만들어지면 끊겨도 다시 계산하면 돼요. 예: 투표 비밀을 지갑 주 비밀과 회차 번호로 만드는 경우. 비밀이 난수 하나뿐인 DApp은 이 설계로 바꾸는 쪽이 call-guard보다 나아요.
- **상태가 체인에 다 있는 DApp.** 잃을 비공개 상태가 없으면 체인을 다시 읽으면 끝나요. 예: 공개 카운터, 공개 게시판. `privateStateId` 없는 호출에는 call-guard를 쓰지 않아요(`callTx`가 거부함).

자세한 예와 빠른 판단 질문: [docs/WHEN-NOT.md](docs/WHEN-NOT.md)

## 시험 결과

기록 경로는 저장소 기준이에요(`test/`는 꾸러미에 없어요). 이 글의 `test/`·`docs/gate3/`·`docs/product/`·`lab/*.ts` 같은 코드 글꼴 경로는 저장소에서 찾아요. 꾸러미에 든 문서는 링크로 걸었어요. 저장소 CI(`.github/workflows/ci-call-guard.yml`)가 `npm test`, 망가뜨리기(이름 붙은 12개와 덤 전부 요구), 두 프로세스, Chromium 8종과 평문 검사, 꾸러미 설치 smoke를 돌려요. 아래 표의 기록은 손으로 돌린 결과예요. **0.1.1-rc2로 다시 돌린 것은 `npm test`, 꾸러미 smoke, T3이고, rc3 후보로 돌린 것은 아래 합격 시험 2회차 줄, 그 뒤 고침(R5)은 그다음 줄이에요.** 판이 따로 적히지 않은 줄은 0.1.0(=rc5) 이전 판의 기록이에요(lab 격자 비교와 T1은 빼고요).

| 시험 | 환경 | 결과 | 기록 |
|---|---|---|---|
| `npm test` | 가짜 SDK·체인, 판정·예외 경로·일지·불변 조건(속성·모델), vault·portable·flow·ui·audit·support·start 시험 | **0.1.1-rc3 + 독립 인수 고침(R3A·R3B·R4; 로그 머리의 커밋에서 돌렸고, 그 뒤로는 이 표와 로그만 바뀜): ok 519줄, not ok 0줄, exit 0.** 시작 길 시험 `test/start.unit.ts`(22/22)·`test/start.kill.ts`(기본 3회 × 3장면)도 이제 `npm test` 목록에 있어요. 앞선 판: 0.1.1-rc3 + FIX12 ok 469줄(`test/logs/npm-test-fix12.txt`), 0.1.1-rc2 + 시작 길(`4956373`) ok 405줄(`test/logs/npm-test-begin.txt`). 적대적 검토(2026-12-22)가 같은 rc2 소스의 사본(봉인 폴더 둘을 뺌)에서 ok 402줄을 봤어요. 앞선 판: 0.1.1-rc1(`bd2afb7`) ok 216줄, 0.1.0-rc5 ok 139줄. 모델 단독 30000개(`FC_RUNS=30000 FC_ONLY=model`)는 `934b23a`에서 위반 0(조정자 기록, 로그 파일 없음) | `test/logs/npm-test-r4.txt`(앞선 판 `test/logs/npm-test-begin.txt`, `test/logs/npm-test-F5.txt`) |
| 망가뜨리기 (`npm run test:mutants`) | 불변 조건 문서가 적은 망가뜨리기 12가지와 덤 탐침을 코드 사본에 하나씩 넣고 시험을 돌림 | CI가 이름 붙은 **12/12**와 덤 탐침 전부를 요구해요(개수는 `.github/workflows/ci-call-guard.yml`에 있고, 탐침을 더할 때마다 같이 올라가요). CI 로그는 저장소에 없어요. 저장소에 있는 마지막 로그는 0.1.0-rc5의 12/12, 덤 21/21이에요. 그 사이 커밋 기록: `934b23a` 덤 73/73, 0.1.1-rc1(`bd2afb7`) 덤 43/43(둘 다 로그 파일 없음) | `test/logs/mutants-F5.txt` |
| 두 OS 프로세스, 같은 파일 일지 | 실제 프로세스 2개, 같은 일지 폴더·저장소, 가짜 체인. (1) 동시 `callTx` (2) 동시 `reconcile` (3) 한쪽 `callTx` 중 다른 쪽 `reconcile` | 3경우 × 씨앗 7개 모두 50/50(마지막 코드에서는 씨앗 1개, 나머지 6개는 앞선 판): 착지한 상태 덮어쓰기 0, 남의 새 일지 지움 0, 착지한 거래 버림 0 | `test/logs/twoproc-fixed.txt`, `test/logs/twoproc-fixed2.txt`, `test/logs/twoproc-F.txt`, `test/logs/twoproc-F2.txt`(0.1.0-rc2), `test/logs/twoproc-F3.txt`(0.1.0-rc3), `test/logs/twoproc-F4.txt`(0.1.0-rc4), `test/logs/twoproc-F5.txt`(0.1.0-rc5) |
| 실제 Chromium 종료 4종 + 두 탭 (`npm run test:browser`) | Chromium 1243, 가짜 체인 | 8/8: 정상 닫기·새로고침·렌더러 크래시·브라우저 강제 종료 모두 `stored`, 두 탭 동시 호출은 하나만 통과, 다른 탭 호출 중 `reconcile`은 `busy`(R5부터는 블록을 기다리는 동안 `pending`), 한 프로필의 두 계정(`scope`)은 서로 `foreign`(7), 제출 뒤 새로고침과 `reconcile` 도중 새로고침 3번도 `stored`(8) | `test/logs/browser-B3-F5.txt` |
| 브라우저 일지 평문 (`npm run test:browser-plaintext`) | Chromium 1243, 표식 문자열을 담은 비공개 상태로 제출 단계까지 | IndexedDB·프로필 파일 전체에서 표식 0건(살아 있을 때, 강제 종료 뒤, 다시 연 뒤). 암호화를 끈 대조 실행은 찾힘 | `test/logs/browser-plaintext-F5.txt` |
| 실제 인덱서 전제 (읽기만) | Preview 인덱서와 로컬 devnet 인덱서, `indexerChain` | Preview 8/8, 로컬 devnet 8/8(둘 다 rc4·rc5 조회, 구간·호출 정보 P5 포함): 착지한 거래 찾음, 없는 번호는 명시적 `[]`, 연속 100회 높이·해시 어긋남 0, 제네시스 해시 읽힘, 둘 다 `SUCCESS` 거래에 `segments: null`. 두 망의 제네시스가 다름 | `test/logs/indexer-live-F5.txt`(Preview, rc5), `test/logs/indexer-live-devnet-F5.txt`(rc5), `test/logs/indexer-live-devnet.txt`. 앞선 기록 `test/logs/indexer-live.txt`(Preview 7/7, rc4 이전 조회), `test/logs/indexer-live-devnet-F4.txt` |
| 브라우저 + 실제 로컬 devnet | 페이지 안에서 midnight-js·ledger WASM·IndexedDB 일지, 남이 만든 투표 DApp | 11/11: 제출 직후 탭 크래시·브라우저 강제 종료 → 다시 열면 `stored`, 증명 전 끊김 → `dropped`, 끊김 없음 정상. 일반 SDK 대조는 표 분실. 최종 집계 찬3 반1 | `test/logs/browser-devnet-F.txt`(F, 61ff2ce). 앞선 기록 `test/logs/browser-devnet-B4.txt` |
| Node + 실제 로컬 devnet | 남이 만든 투표 DApp | 5/5: 일반 SDK 끊김은 표 분실, call-guard 제출 뒤 끊김·인덱서 연결 끊김은 `stored`, 보내기 전 끊김은 `dropped`, 끊김 없음 정상. 찬3 반1, 남은 일지 0 | `test/logs/devnet-F5.txt`(0.1.0-rc5). 앞선 기록 `test/logs/devnet-F4.txt`(rc4), `test/logs/devnet-F3.txt`(rc3), `test/logs/devnet-F2.txt`(rc2), `test/logs/devnet-F.txt`, `test/logs/devnet-0.1.0.txt` |
| Preview 공개망 끊김 | 자체 계약, testkit 지갑, 무작위 시점 끊김 | 일반 SDK 끊김 12/12 분실, call-guard 13/13 복구, 잘못 저장 0 (0.1.0 이전 판, 변경 기록 참고). 0.1.0-rc1(cd83ca5) 재시험: 15회 중 끊김 13회, stored 11·dropped 2(노드에 안 간 거래, TTL 120초 뒤 약 4~5분), 잘못 저장 0·착지한 거래 버림 0·덮어쓰기 0, 체인 사용 횟수와 기기 상태 15/15 일치. 인덱서 없이 먼저 복구 시도 13회는 모두 offline(일지·상태 그대로). rc4(97965a6) 재시험: 끊김 12회, stored 10·dropped 2, 잘못 저장·착지한 거래 버림·덮어쓰기·FailFallible 0, 15/15 일치(rc5는 decide·인덱서 조회가 rc4와 같음) | `test/logs/preview-RESULT.md`, `test/logs/v010/RESULT.md`, `test/logs/v010/RESULT-rc4.md` |
| 꾸러미 설치 smoke (`node test/pack/smoke.mjs`) | `npm pack` tgz를 새 폴더에 설치, README.en.md의 "Try it without the SDK" 예시를 그대로 돌림 | 0.1.1-rc2(이 갈래): 끊김 → `stored`(votes 1) → 정상 호출(votes 2, `journal: 'removed'`), 진입점 9개(`./start` 포함) 가져오기, `audit`·`lab`·`doctor` 명령 | `test/logs/pack-smoke-begin.txt`, CI의 같은 작업 |
| 기존 DApp에 끼우는 변경 | `npm pack` 꾸러미를 투표 DApp(일반 SDK)에 설치, 실제 `git diff --stat`, 로컬 devnet 호출 | 소스 추가 15줄, 삭제 3줄(`package.json` +1). 끼운 뒤 호출 3회 모두 `SucceedEntirely`, 저장됨 | `test/logs/adopt-diff-F.txt`; 0.1.0-rc5 꾸러미로 다시 `test/logs/adopt-F5.txt`(앞선 `adopt-F4.txt`, `adopt-F3.txt`) |
| 직접 짠 일지와의 비교(lab 격자) | 가짜 체인. 격자 셋, 강한 직접 일지 C(`lab/subjects/journal-c.ts`)와 call-guard | 격자마다 숫자가 달라요: 격자 1은 39칸 중 38칸 같음, 격자 3은 64칸 중 23칸 갈림(그중 8칸은 C가 정상인데 call-guard가 사람을 기다림), bench/1은 146칸 중 0칸 갈림. 무엇을 쟀는지는 아래 ["격자 숫자 셋"](#격자-숫자-셋). 비교 우위의 근거가 아니에요 | `test/logs/lab-grid-summary.txt`, `test/logs/lab-grid3-summary.txt`, `test/logs/gate3-bench-fake-summary.txt` |
| T3: 봉인 대조군보다 나은가 (0.1.1-rc2, 2026-12-22) | lab 격자 146칸 + 다른 출처 장면, 칸마다 10회; 로컬 devnet 18칸 86회. 대조군 B4 = 봉인된 `official-best-real` | **FAIL**: 나은 칸 0(합격선 3칸 이상), 나쁜 칸 lab 1(BS4, 사람 개입) + devnet 7(다음 호출까지 시간, 그중 3칸은 구조적). 기준 5판의 T3는 아직 안 쟀어요 | `docs/gate3/T3-RESULT.md`, `test/logs/gate3-T3/` |
| 독립 합격 시험 2회차 (0.1.1-rc3 후보 `70ac09b`, 판 고정 아님, 2026-12-22~23) | 가짜 체인, lab, 실제 Chromium, 로컬 devnet(대역 지갑). Preview·실제 Lace는 안 돌림 | **표 전체는 통과 못 함.** 거절 뒤 30초 안에 보이면 두 번 착지 0·분실 0, flow와 시험 빈틈 통과, 자동 시험 묶음 모두 exit 0, 변이 12/12 + 156/156. 미달: 답 없는 제출 devnet 10/10 저장 안 됨(그 뒤 고침, 다음 줄), H13 10/10 분실(한계 27), E2E 6건 중 지갑 거절은 기대가 낡음·devnet 다시 만들기는 안 돌림 | `docs/gate3/ACCEPTANCE-RC3-R2.md` |
| 답하지 않는 지갑 (R5, `8e7bd6a` 꾸러미, 2026-12-23) | 따로 띄운 로컬 devnet, Node, 시험용 지갑 앞에 세운 대역 지갑(답 없음·늦은 답·거절). 실제 Lace 아님. **고친 쪽이 돌렸고 독립 회차가 아니에요** | 88회 모두 체인 수 = 기기 수, 남은 항목 0. 답이 영영 없을 때 guard 5/5·시작 길 5/5가 누른 뒤 17.0–22.0초에 저장까지 끝남(보통 호출 18.0–23.5초) | `test/logs/devnet-r5-silent-wallet.txt` |
| 새로 고친 뒤의 같은 요청, 잠긴 지갑 (R7, 2026-12-23) | 따로 띄운 로컬 devnet, 시작 길, Node, 시험용 지갑(잠긴 지갑은 대역, 실제 Lace 아님). 새로 고침은 프로세스 종료로 흉내 냈어요. **고친 쪽이 돌렸고 독립 회차가 아니에요** | 35회 모두 뜻하지 않은 두 번 착지 0, 체인 수 = 기기 수, 남은 항목 0. 전송 뒤 새로 고침·SIGKILL → 다시 열어 같은 요청(바로 10회, 30초 뒤 10회): 첫 누름은 0.1초 안에 멈추고 알림(체인 1), 한 번 더 누르면 17.4–22.1초에 들어감(체인 2). 다른 요청 10회: 멈추지 않고 17.4–19.4초. 잠긴 지갑 5회: 연 뒤 첫 누름에 16.3–16.4초, 한 번만 들어감(`test/logs/devnet-r7-same-request.txt`) |
| T1: 있는 앱이 끊기면 실제로 잘못되나 (call-guard 없음, 2026-12-21~22) | 고른 공개 앱 네 개, 로컬 devnet, Chromium, 시험용 지갑. 끊김 6가지 × 앱 그대로(B0)·진행 표시와 떠나기 경고(B1), 480회 | 잘못(상태를 잃음 또는 두 번 올라감) **B0 126/240, B1 124/240**. 앞 196회는 56/90·65/106, 장치를 다시 만들어 돌린 뒤 284회는 70/150·59/134. 통과선 셋 모두 넘음: 잘못이 나온 앱 4/4, B0 새로고침 25/40, B1 강제 종료 + 브라우저 닫기 54/80. 상태를 잃은 앱은 셋이고, capacity-exchange의 45/120은 모두 두 번 올라간 것이에요. 같은 일이 두 번 올라간 회차는 B0 102/126(그중 25는 capacity-exchange), B1 94/124예요. 다시 연 뒤 3초 읽고 결과가 안 보이면 다시 누르는 사람 모형이에요. **일부러 끊은 비율이라 모든 Midnight 앱이나 실제 사용자의 빈도가 아니에요** | `docs/gate3/SEALS.md`(해시. 원자료는 저장소 밖) |

### 직접 짠 일지와의 비교

비교는 두 번 했어요. 둘 다 "call-guard 없이는 못 지킨다"를 보이지 않아요. 보인 것은 거래 번호를 보낸 **뒤에** 적은 일지 둘이 잃었다는 것, 그리고 규칙을 아는 직접 짠 일지는 거의 같은 결과를 낸다는 것이에요.

**우리 쪽에 불리한 결과도 있어요(2026-12-22).** 끊김 이야기를 하지 않고 평범한 과제만 준 AI 개발자의 앱 8개는 비공개 상태를 하나도 잃지 않았어요(끊겼는데 착지한 60회에서 분실 0). 2개가 한 번씩 두 번 착지했어요. 8개 모두 midnight-js의 비공개 상태 저장소를 쓰지 않아서, 그것을 쓰는 앱에 대해서는 말해 주지 않아요.

#### Preview 3군 비교 (실제 공개망, 2026-12-20)

무엇을 견줬는지 먼저 적어요.

- **call-guard 쪽은 0.0.2 계열이에요.** 0.0.2에 조회 시간 제한만 더한 판이에요. 0.1.0도 0.1.1-rc1도 아니에요(`test/logs/3arm-RESULT.md` "조건").
- **직접 일지 A·B**는 call-guard를 보지 않은 개발자 역할 둘(Sonnet, 서로 독립)이 짰어요. 둘 다 거래 번호를 지갑 제출이 돌아온 **뒤에** 적었어요.
- **직접 일지 C는 짧은 판이에요.** 33줄이고, 요령 하나(보내기 직전에 거래 바이트에서 번호를 계산해 적기)만 알아요. 버리는 규칙이 없어요. 아래 lab 격자의 강한 C와 다른 것이에요.
- 칸당 1~4회이고, 끊긴 회차만 세요.

| 예외 칸 | 직접 일지 A | 직접 일지 B | 직접 일지 C (짧은 판) | call-guard (0.0.2 계열) |
|---|---|---|---|---|
| 증명 중 끊김 | 1/1 정상 | 1/1 정상 | 1/1 정상 | 1/1 정상 |
| 지갑에 넘긴 뒤, 제출이 돌아오기 전 끊김 | **3/3 분실** | **3/3 분실** | 2/2 복구 | 3/3 복구 |
| 무작위 시점(5~35초) 끊김 | **3/3 분실** | **3/3 분실** | 2/2 복구 | 4/4 복구 |
| 제출이 돌아온 뒤 인덱서 끊김, 2~20초 뒤 포기 | 2/2 복구 | 2/2 복구 | 2/2 복구 | 2/2 복구 |
| 인덱서가 안 닿을 때 복구 시도 | 일지 지킴 | 일지 지킴 | 일지 지킴 | 일지 지킴(`offline`) |
| 넘기다 끊겨 거래가 노드에 안 감(TTL 120초) | 1/1 정상(일지 없음) | 안 돌림(A와 같은 경로) | **2/2 7분 넘게 막힘**, 다음 호출 거부(버리는 규칙 없음) | 2/2 체인 시간이 TTL + 여유를 넘은 뒤 버림(약 3~4분), 정상 |
| 두 프로세스 동시 호출 | 무효 | 유효 1: 상태는 맞음, 한쪽 증명 낭비 후 지갑이 거절 | 안 돌림 | 2/2: 둘째 호출을 증명 전에 거절 |

- 일반 SDK는 넘긴 뒤·무작위·인덱서 끊김 칸에서 8/8 분실이었어요.
- 재서 나온 것: A·B를 합치면 지갑에 넘긴 뒤 끊긴 12번 중 12번 분실이에요. 같은 칸에서 call-guard(0.0.2 계열)는 7번 중 7번 복구했어요. 지갑 제출은 확정까지 기다렸다 돌아와서(19.5~26.5초, n=4), 돌아온 뒤에 적으면 그 사이 끊김에서 번호가 없어요.
- 이것이 뜻하는 것: 이 비교에서는 번호를 적는 때가 결과를 갈랐어요. 직접 짜면 잃는다는 뜻도, call-guard라는 코드가 꼭 있어야 한다는 뜻도 아니에요. 요령 하나만 안 33줄 C도 같은 칸 4번을 모두 되살렸어요.
- C가 진 칸(거래가 노드에 안 감)은 짧은 C에 버리는 규칙이 없어서예요. 버리는 규칙을 넣은 강한 C로는 이 차이가 재현되지 않았어요(아래 격자).
- 한계: 칸당 1~4회라 큰 차이(12/12 대 7/7)만 믿을 만해요. 부분 성공(FailFallible)과 동시 호출 칸은 Preview에서 제대로 재현하지 못했어요(동시 호출 4회는 Node LevelDB 잠금 때문에 무효). 저장 직후 죽음 칸은 Preview에서 노려 끊지 않았어요. 직접 일지는 모델이 개발자 역할로 쓴 것이고, 실제 브라우저·Lace가 아니라 프로세스 강제 종료와 provider 차단으로 끊었어요. 부분 성공은 이 비교 밖에서 로컬 devnet에서 1회 관측했어요(call-guard는 `undecidable`로 일지 보존, `test/logs/demo-run.txt:12-17`, 원인은 따로 증명 안 함).
- 기록: `test/logs/3arm-RESULT.md`(결과 문서의 사본. 회차 기록 `preview-3arm-run1~4.jsonl`과 직접 일지 코드는 저장소 밖).

#### 격자 숫자 셋

lab 격자는 세 벌이고, 강한 직접 일지 C와 call-guard를 견준 숫자가 서로 달라요. 틀린 숫자가 아니라 격자(장면·칸·세는 법)가 달라서예요. 셋 다 가짜 체인이에요.

| 격자 | 기록 | 잰 것 | C와 call-guard |
|---|---|---|---|
| 격자 1 (LABGRID, 2026-12-21) | `test/logs/lab-grid-summary.txt` 4절 | 장면 18개, 대상 6개, 칸마다 10회(@block). 잃음·정상만 세고, 다음 호출이 막히는지·사람이 나서는지는 세지 않음 | 39칸 중 38칸 같음. 갈린 칸 `device-two-tabs`(C 분실). 체인 변형 `fail-entirely-relands`(C 분실)는 `test/logs/lab-chain-variants-summary.txt` |
| 격자 3 (LAB3, 2026-12-21) | `test/logs/lab-grid3-summary.txt` 1·3절 | 장면 25개, 대상 9개, @block 10회 + @kill·@tab 1회 = 64칸. 장면마다 다음 호출까지 하고, 막힘(stuck)과 사람 개입을 셈 | 64칸 중 23칸 갈림: C가 잃거나 틀리고 call-guard가 지킨 칸 12, **C는 정상인데 call-guard가 사람을 기다린 칸 8**(`fail-fallible`, `network-restart`, `ledger-era-mismatch#unlanded`), 둘 다 사람이 필요했고 C만 그 뒤에도 막힌 칸 3(`account-switch#later`). call-guard 전체 406회: ok 308, lost 54, stuck 44 |
| bench/1 (LAB4, 2026-12-21) | `test/logs/gate3-bench-fake-summary.txt` "journal-c vs call-guard" | `docs/gate3/BENCH.md`의 146칸(끊는 점 × 끊는 법 × 뒤 동작), 칸마다 10회(@block), 판정은 따로 둔 검사기 `lab/judge/check.ts` | 칸 판정이 다른 칸 **0/146**. 둘 다 같은 38칸에서 틀림(모두 백업 가져오기 뒤). 다음 호출이 60초를 넘는 칸은 C만 2 |

봉인 대조군(`official-best-real`)과 견준 것은 T3예요(위 표 T3 줄, [docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)).

#### 격자 1: 강한 직접 일지 C (가짜 체인, 2026-12-21)

- 강한 C는 `lab/subjects/journal-c.ts`예요. 버리는 규칙, 이미 저장됐는지 확인, 쓰기 전 비교를 짧은 C에 더했어요. 논리는 약 34줄이고 보통 서식으로 풀면 60줄 안팎이에요. 체인 읽기, 값 저장 코덱, 거래 번호 뽑기는 lab이 주는 call-guard 코드를 써요(`docs/FABLE-JUDGE-GRID.md` 1.2).
- **결과: 강한 C는 39칸 중 38칸에서 call-guard와 같았어요.** 예외 칸으로 세면 19칸 중 18칸이에요(둘 다 정상 16, 둘 다 분실 2). 칸마다 10회예요(`test/logs/lab-grid-summary.txt` 4절).
- 옛 문장 "C는 노드에 안 간 칸에서 풀리지 않게 잠긴다"는 강한 C로 재현되지 않았어요. 그 칸(`cut-before-submit` 세 방법)에서 강한 C는 10/10 정상이고, call-guard처럼 TTL + 여유 뒤에 버려요(같은 파일 5절 (b)).
- **지금까지 갈린 칸은 둘이에요.**
  - `device-two-tabs`: 강한 C 10/10 분실, call-guard 10/10 정상(`test/logs/lab-grid-summary.txt` 4절). 다만 진짜 두 탭이 아니라 한 프로세스 안의 기기 둘이에요. C에 잠금 몇 줄(브라우저는 `navigator.locks`)을 더하면 닫힐 칸이에요. 가짜 체인이 같은 이전 상태에서 만든 두 거래를 둘 다 착지시키니, 누적형 앱에서만 분실이에요(`docs/FABLE-JUDGE-GRID.md` 1.1).
  - `fail-entirely-relands`: 강한 C 10/10 분실, call-guard 10/10 `stored`(`test/logs/lab-chain-variants-summary.txt`). C는 첫 `FailEntirely`에서 바로 버리는데, 같은 바이트가 90초 뒤 착지해요. call-guard는 TTL + 여유까지 기다려요. 이 장면의 전제(FailEntirely 뒤 같은 바이트가 다시 착지할 수 있음)는 저장소 안의 주석에 기대고, 원장 명세로 확인하지 않았어요(`docs/FABLE-JUDGE-GRID.md` 5절). 실제 망에서는 돌리지 않았어요.
- 같은 결과지만 행동이 다른 칸도 있어요. `fail-fallible`에서 강한 C는 버리고, call-guard는 `undecidable`로 남겨 사람이 `resolve()`할 때까지 다음 호출을 막아요(`test/logs/lab-chain-variants-summary.txt` notes). 이건 이득으로 세지 않아요. 안전 쪽으로 기운 선택이고, 값은 사람 개입 1회예요.
- 이 격자는 가짜 체인뿐이에요. 지연·복제본·재편·계약 상태 검사가 없어서 call-guard가 값을 할 수 있는 곳 상당수를 밟지 않아요. 판정(M3: C가 틀린 칸 2개 이상)은 devnet에서 내야 하고, 아직 안 했어요.

### 남는 것과 그 한계

위 두 비교를 놓고 남는 주장이에요. 각 줄은 측정한 결과로만 받쳐요.

1. **규칙 목록과, 그 목록이 맞다는 시험.** 넘기기 전에 적기, 모든 거래 번호, 체인 시간 + 여유, 실패는 "없음"이 아님, 쓰기 전 비교, 계정·망을 열쇠와 판정에 넣기, 잠금이에요(`docs/DECISIONS.md`, `docs/INVARIANTS.md`). 근거: 번호를 보낸 뒤에 적은 일지 둘(A·B)은 12/12 잃었고(`test/logs/3arm-RESULT.md`. 개발자 일반의 이야기가 아니에요: 위 비교 절의 앱 8개는 분실 0), 규칙을 안 강한 C는 격자 1에서 38/39칸, bench/1에서 146/146칸 같은 판정이었어요(격자 3에서는 23/64칸이 갈렸고 그중 8칸은 call-guard가 사람을 기다린 쪽, 위 ["격자 숫자 셋"](#격자-숫자-셋)). 한계: 목록이 빠짐없다는 증명은 없어요. 갈린 칸은 가짜 체인에서만 봤어요.
2. **그 목록의 시험된 구현.** 망가뜨리기(`test/logs/mutants-F5.txt`), 모델 30,000회 위반 0(`test/logs/npm-test-F5.txt:153`), 로컬 devnet 브라우저 11/11(`test/logs/browser-devnet-F.txt`)·Node 5/5(`test/logs/devnet-F5.txt`). 직접 짜도 돼요. 이 시험 기록은 call-guard 코드의 것이라, 직접 짠 것은 `lab`으로 따로 재 볼 수 있어요. 한계: devnet·Preview 기록은 0.1.0 이전 판이에요(한계 3).
3. **체인 읽기 순서(`indexerChain`).** 시간을 먼저 읽고, 그다음 번호를 찾고, 명시적인 빈 답만 "없음"으로 봐요. 실제 인덱서 전제는 Preview 8/8, 로컬 devnet 8/8로 확인했어요(`test/logs/indexer-live-F5.txt`, `test/logs/indexer-live-devnet-F5.txt`). 한계: 이 순서를 안 지킨 직접 읽기가 실제로 잃는다는 것은 아직 재지 않았어요. 그래서 "이 순서가 값을 한다"는 가설이에요.
4. **lab 자체.** 내 일지가 어느 칸에서 틀리는지 재는 도구예요(위 "lab: 손실 시험기"). 한계: 가짜 체인뿐이고, 장면과 합격 문장은 call-guard 쪽 명세로 썼어요.
5. **vault·portable.** 격자에서 강한 C와 call-guard가 **함께 잃은** 두 칸(`device-store-wiped`, `move-pending-export`)을 vault + portable 대상이 10/10씩 지켰어요. 공식 내보내기·가져오기(`official-best`)는 `move-pending-export`에서 잃었어요(`test/logs/lab-grid-summary.txt` 3·4절). 한계: 가짜 체인의 2칸 × 10회이고, 장면을 자기 명세로 썼어요. vault·portable의 다른 시험은 위 "vault"·"portable" 절과 한계 20–23에 있어요.

`flow`·`audit`·`support`에 대해서는 이 격자가 아무것도 말해 주지 않아요.

### 주장하지 않는 것

- **"직접 짠 구현보다 더 지킨다"고 하지 않아요.** 0.1.1-rc2의 T3에서 봉인 대조군보다 나은 칸이 0이었어요([docs/gate3/T3-RESULT.md](https://github.com/thisismycosmos/krkrk/blob/claude/project-thread-m2hx9r/call-guard/docs/gate3/T3-RESULT.md)). 지금 주장은 "직접 짜지 않고, 잘 짠 직접 구현과 같은 만큼 지킨다"(시작 길)이고, **아직 재지 않았어요.**
- **"직접 짠 일지로는 이 결과를 못 낸다"고 하지 않아요.** 강한 C가 격자 1에서 39칸 중 38칸, bench/1에서 146칸 모두 같은 판정이었어요(위 ["격자 숫자 셋"](#격자-숫자-셋)).
- **"C는 한 칸에서 영원히 잠긴다"고 하지 않아요.** 짧은 33줄 C의 결과였고, 강한 C로는 재현되지 않았어요(같은 파일 5절 (b), `docs/COMPLETION-CRITERIA-V2.md` L3 메모).
- **"call-guard 없이는 잃는다"를 일반 문장으로 쓰지 않아요.** 잰 범위까지만 말해요. 우리가 만든 가짜 체인 장면에서 midnight-js 6.0.x의 `submitCallTx`만 쓴 대상은 넘긴 뒤 끊김 15/15칸에서 잃었어요(`test/logs/lab-grid-summary.txt` 5절 (a)). 번호를 보낸 뒤에 적은 일지 둘은 Preview에서 12/12 잃었어요(`test/logs/3arm-RESULT.md`). T1의 앱 넷 가운데 셋이 상태를 잃었어요. 반대로 AI 개발자가 짠 앱 8개는 분실 0이었어요.
- **390/390을 비교 우위로 쓰지 않아요.** 격자 장면의 합격 문장은 call-guard 쪽 명세로 썼어요. 그래서 그 숫자는 자기 명세 적합 시험이에요. 장면 17·18은 call-guard의 "다음 호출 막힘"을 재지 않아요(`docs/FABLE-JUDGE-GRID.md` 4절 A1·A2).
- **코드 양을 가치로 쓰지 않아요.** call-guard 코드가 강한 C보다 훨씬 길어도, 격자 1에서 결과가 갈린 칸은 둘뿐이었고 bench/1에서는 0이었어요(위 격자).
- **보수적인 답을 이득으로 세지 않아요.** `FailFallible` 뒤의 `undecidable`, 다른 원장 시대 항목의 `undecidable`(I37)은 안전 쪽으로 기운 선택이고, 값은 사람 개입이에요.
- **Preview 약 21.5초를 지갑 제출이 돌아온 때부터 잰 값으로 쓰지 않아요.** 잰 구간은 "지갑에 넘긴 뒤 → 저장"이고, 끊김 없는 5회의 중앙값이에요. 지갑 제출이 돌아온 뒤 저장까지는 약 0.4초예요(한계 4).

### 다시 돌리는 법
- 로컬 devnet: `docker compose -f test/devnet/devnet.yml up -d`. 프록시 뒤라면 `-f test/devnet/devnet.override.yml`도 붙이고 CA 묶음을 `test/devnet/certs/`에 복사해요(안 하면 증명 서버가 srs.midnight.network에서 UnknownIssuer로 멈춤). 투표 DApp은 `COMPACTC=... test/fetch-voting.sh`로 받아 컴파일해요(라이선스가 없어 저장소에 넣지 않음).
- Node devnet: 장치 폴더마다 `node test/vote.ts ...`
- 브라우저 devnet: `COMMIT_S=480 node test/browser-devnet/run.ts`
- 두 프로세스: `npm run test:twoproc`
- 망가뜨리기: `npm run test:mutants` (`--ref HEAD`로 커밋된 판을 돌릴 수 있음)
- 브라우저(가짜 체인): `npm run test:browser`, `npm run test:browser-plaintext` (Playwright가 전역에 없으면 `PLAYWRIGHT_PATH=<playwright/index.js>`)
- Preview: `test/wallet-daemon.ts` + `test/trials.ts`

## 변경 기록

- **0.1.1-rc3 뒤 고침 R7 (2026-12-23, 판 번호는 아직 0.1.1-rc3):** **바뀐 동작:** 시작 길은 끊긴 뒤 들어간 요청을 새로 고친 뒤에도 기억해, 같은 요청의 다음 누름을 한 번 멈추고 알려요(I50, `already-done`; 전에는 보내고 `earlier`로만 말함). 지갑이 다시 보낸 것을 거절해도 다음 누름이 같은 바이트를 이어 보내요(`hand-over-refused`; 전에는 TTL + 여유까지 막힘). 새로 생긴 것: guard 옵션 `holdUntold`(기본 끔), `earlier.sameRequest`, `stopAfterLanded`의 `sameRequest`, `reason` 둘, 일지 칸 `req`(27칸). 진단 묶음에 `origin`·`slot`·`passedBy`·`passedRefused`. 기다리는 사이 사라진 앞 호출을 `dropped`라고 성급히 말하지 않아요. START.md 코드의 마지막 줄이 바뀌었어요. 옛 일지는 그대로 읽어요. 위 "0.1.1-rc3 고침(R7)" 절.
- **0.1.1-rc3 뒤 고침 R5 (2026-12-23, 합격 시험 2회차 N1, 판 번호는 아직 0.1.1-rc3):** **바뀐 동작:** 지갑의 `submitTx`가 답하지 않아도 `callTx`가 끝나요(I49, `reason: 'no-wallet-answer'`). `waitMs`는 넘긴 때부터 세고, 기다리는 동안 비공개 상태의 잠금을 놓아요(다른 탭은 `busy` 대신 `pending`). 새로 생긴 것: 결과의 `earlier`, 옵션 `stopAfterLanded`, 일지 칸 `noResend`(26칸, 진단 묶음에도 `resent`와 함께 실려요). 알리지 않은 거절은 `refused`로 적지 않아요. block 1이 없는 망에는 보내지 않아요. 위 "0.1.1-rc3 고침(R5)" 절.
- **0.1.1-rc3 뒤 고침 (2026-12-22, 심사 ACCEPTANCE-RC3, 판 번호는 아직 0.1.1-rc3):** **바뀐 동작:** 지갑 거절(`WalletRefusedError`)은 `NotSentError`가 아니고 `wasRefused`가 참이에요. 거절 뒤 바로 다시 누르면 `refusedSettleMs`(30초)까지 앞 거래를 기다려요. 거절됐다던 호출이 착지하면 표식을 남겨 한 번 알려요(`refused-landed`, `guard.acknowledge()`). 노드의 `1010`에 바로 지우던 선택 사항을 없앴어요. `callTx`·`open()`·다시 보내기는 다른 망의 저장소면 증명 전에 멈춰요(I48). `retryAfterMs`는 다시 보낼 수 있는 새 호출이면 길어야 30초예요. 일지 비밀번호를 NFC·NFD로도 시도하고 일지 봉투의 `kdf`·`it`를 확인해요. `JournalValueError.path`는 열쇠 이름 대신 `{#n}`이에요. `fault`, `StartError`가 새로 생겼고 오류마다 `name`이 있어요. `doctor`가 표식을 따로 말해요. 표식은 백업을 막지 않아요. lab은 호출 하나를 60초까지 기다리고, 가짜 체인의 빨리 감기에 한도가 있어요([lab/README.md](lab/README.md) "시간"). vault `open()`·`create()`가 다른 망의 저장소를 거부해요(`VaultNetworkError`; 옛 이름 `VaultForeignNetworkError`도 같은 클래스). 그래서 시작 길 `join()`도 `store-other-network`로 멈춰요(전에는 읽어서 붙였고, 그 망에서 착지한 호출을 저장할 수 없었어요). 망에 1번 블록을 더해 다시 만든 devnet을 갈라요. portable: 봉투의 `kdf`·`it`를 확인하고, 비밀번호를 NFC·NFD로도 시도하고, 오류마다 `name`이 있어요. audit: `A-silent-fresh`가 더 많은 모양을 잡고, 증인이 상태를 바꾸지 않는 앱에는 `C-call-no-journal`을 내지 않아요. lab: 깨끗한 저장소에서 `npm run test:lab`이 통과하고, 설치본에서 안 되는 실행기는 그렇다고 말해요. `npm test`가 판 번호와 문서 링크를 확인해요.
- **0.1.1-rc3 (2026-12-22, S8 + FIX12):** **바뀐 동작:** 지갑의 명시적 거절은 항목을 지우지 않고 남겨요(`WalletRefusedError`, `refusedEntry`·`settlesAfter`). 다음 호출이 먼저 체인에 묻고, 착지했으면 보내지 않아요(`RefusedCallLandedError`). 이중 착지는 `conflict`(`double-landing`). 끊긴 호출은 일지에 적은 같은 바이트로 다시 보내요(I47, `resent`). block 1이 없는 인덱서로는 보내지 않아요. `callTx`도 초 단위 TTL을 거부해요. 노드 거절 판정을 좁혔어요. `type` 없는 `Rejected`는 거절이 아니에요. 일지 항목 24칸. 옆 도구(FIX12): ui·start·flow가 새 오류와 이유를 읽고, portable은 S8 표시와 옆 항목이 있는 키를 옮기지 않아요. 위 "0.1.1-rc3 고침(S8)" 절.
- **시작 길 (2026-12-22, 판 번호는 아직 0.1.1-rc2):** 새 하위 경로 `@proof-kit/call-guard/start`(`startCallGuard`): guard + vault + 잠금 + N1 기본, 결과마다 기본 권고 하나(`advice`)와 `sendAgain`. guard·vault 코드는 바뀌지 않았어요. 문서 [docs/START.md](docs/START.md). README: rc 번호, 격자 숫자 셋의 출처, 통과 수를 지금 기록에 맞춤.
- **0.1.1-rc2 (2026-12-21, `410e1b4`):** gate 3 측정용으로 판 번호를 고정했어요(tgz sha256 `1cbcee7e…`, `docs/gate3/SEALS.md`). 열한째 물결을 합친 판이에요: vault `open()`/`create()`(N1, 열기는 새 비밀을 만들지 않음), audit `A-silent-fresh`, portable 가져오기가 다른 계약의 자리를 거부(N3). 이 판으로 잰 T3는 FAIL이에요(위 "시험 결과").
- **A16·`watch` 고침 (2026-12-21, 판 번호는 아직 0.1.1-rc1):** **바뀐 동작:** 체인이 `SucceedEntirely`를 보이는 호출의 `resolve(key, 'drop', seen)`(모든 `conflict`)은 넷째 인자 `{ allowLanded: true }`가 없으면 거부해요(I32 다, 아무것도 안 바뀜). 받은 기록·`resolved` 사건에 `droppedLanded: true`. `FailFallible`의 `drop`은 그대로예요. 까닭은 올림 시험표 A16-U3b: "앱을 올릴 때"가 권하던 `drop`이 미저장 항목에서 착지한 호출 한 번을 잃었어요(4000, 맞는 값 5000). 그 절의 안내를 `resolve(key, 'store', seen)` + 다시 이전으로 고쳤어요(I36). `guard.watch()`는 `settled` 없는 `PendingCallError`(다른 호출이 쥠, `offlineMs` 뒤)와 앱이 직접 부른 `reconcile()`의 열린 결과에도 깨어나요(I41). 새 형 `ResolveOptions`. 변이 X66–X69.
- **Fable 검토 G 고침 (2026-12-20, `39b1e63`·`ada94e7`, 판 번호는 아직 0.1.1-rc1):** 필수 4건: `open({ id })`은 같은 내용일 때만 같은 호출, `open({ phase: 'submitted' })`은 바탕이 필수, 다른 원장 시대 항목의 `force`는 TTL + 여유 뒤에만(I38), 기한에 걸려 안 본 항목은 `journal: 'unknown'`(I40). 권장: `open()`의 TTL < 1e12 거부, `OpenSpec.era`, `stored` 뒤 던지지 않음(I44), `wrap()`이 다른 era 핸들 거부·`circuitIds`(I43), guard의 era는 만들 때 한 번(I46), 백그라운드 `InvariantError`는 `warning`(`invariant`) + `watch` `onError`, 앞의 것은 `err.results`, `PendingCallError` 안내가 `force` discard를 가리킴, `DiscardOptions.storedHash`(선택), 한 호출의 둘째 `submitTx` 거부(I45), 이 실행 자신의 제출 전 잔여물은 바로 지움(I20). 새로 `reason`(`SettleReason`) 칸과 형. 변이 X49–X65. 위 "G 고침" 절.
- **B 묶음 (2026-12-20, `3d364e0`·`7254dbe`, 판 번호는 아직 0.1.1-rc1):** 기존 API는 그대로이고 더하기만 했어요. `callTx`·`open()`이 자리에 남은 앞 호출을 `reconcile()`처럼 먼저 정리해요(`PendingCallError.settled`). `reconcile({ deadlineMs, signal })`, `guard.watch()`, `guard.wrap(deployed, { privateStateId })`(성공 값에 `result`·`private`·`public`), `beforeSubmit` 사건, `CallNotStoredError`·`reconcile()` 결과의 `chainTime`·`settlesAfter`, `guard.open(spec)`, 일지 항목의 `era`(I37: 다른 원장 시대의 답으로는 버리지 않음; I13: 시대는 바뀌지 않음), `@proof-kit/call-guard/seal` 하위 경로. 죽은 주인의 예약을 넘겨받을 때 `settled` 사건이 나가요. 변이 X36–X48. 위 "0.1.1 B 묶음" 절.
- **0.1.1-rc1 (2026-12-20, Astra `4fbb9c4`·`8229cb2`·`81654d1` 검토 반영, 판단은 `docs/CODEX-ASTRA-TRIAGE-2.md`):** **API가 바뀌었어요.** `resolve(key, action, seen)`의 `seen = { id, storedHash }`가 필수예요(세 행동 모두, `drop`도). 잠금 안에서 다시 판정해서, 지금은 `reconcile()`이 정할 호출이면 `StaleDecisionError`예요(I32). 읽히는 항목의 `discard`는 `{ id }`가 필수예요. 새로: `wasNotSent(e)`·`NotSentError`(노드에 가기 전 오류만 표식, I35), `scopeNow` 옵션(I28, 제출 직전 확인 I28-1b 포함), 성공 값과 결과의 `journal` 칸(`removed`·`kept`·`unknown`, I31)과 `cleanup`(I30), `CallNotStoredError.storedHash`, `warning` 사건. 바뀐 동작: `scope` 없이 적힌 항목은 `scope` 있는 guard에게 `foreign`(I29). 저장 뒤 일지 삭제만 실패해도 `stored`(예전에는 `offline`, I31). 잠금을 잃은 프로세스는 더 쓰지 않음(I34). 잠금 안 재조회 실패는 "없음"이 아니라 `offline`(I33 가). 일지 저장소는 항목 id를 확인하지 못하면 바꾸지 않음(I33 나). 문서: 새 절 "같은 요청을 두 번 보내면", "앱을 올릴 때"(I36), "계정 이전 절차", 한계 16–18.
- **0.1.0 (2026-12-20):** 이름만 고정. 코드는 0.1.0-rc5와 같아요(`src/` 차이 0줄). 문서: 한계 15(인덱서 `detail` 상한 없음, F5 권장 2·3), Preview rc4 기록의 시험 장치 출처(`docs/CRITERIA-EVIDENCE.md` C-V3).
- **0.1.0-rc5 (2026-12-20, Fable rc4 검토 `docs/FABLE-REVIEW-F4.md` 반영):** 올림 검사가 닫힌 실패로: `scope` guard가 옛(`scope` 없는) 항목을 읽지 못하면(읽을 수 없는 항목, 읽기 오류) 새 호출을 막아요(rc4는 "없음"으로 보고 내보냈음, 필수 1, 한계 14). `discard(key, { force: true, reason })`는 다른 계정의 항목을 지우지 않고 `allowOtherScope: true`가 더 있어야 해요(권장 3). 직접 만든 `ChainReader`가 깨진 구간·호출 정보를 줘도 저장된 호출을 `offline`으로 잘못 알리지 않아요(권장 2). 문서: `scope`의 양방향 전제(전제 넷째), 실제 인덱서의 `segments: null`과 옛 인덱서에서의 `offline`, I5 형식, DEMO의 원인 문구. 모델에 옛 항목 + `scope` guard 고정 시나리오 2개.
- **0.1.0-rc4 (2026-12-20, Astra 검토 분류 `docs/CODEX-ASTRA-TRIAGE.md` 반영):** 일지에 계정 범위 `scope`를 더함(I27, A11): 옵션 `scope`를 주면 항목에 적고 일지 키에 섞으며, 다른 계정의 항목은 `foreign`(저장·삭제 안 함), `resolve()`·`discard()`는 거부. 예전에는 같은 일지 저장소를 두 계정이 쓰면 계정 B의 `reconcile()`이 계정 A의 후보를 B의 저장소에 저장할 수 있었어요(가짜 SDK 재현). `scope` 없는 항목은 예전 키 그대로예요(한계 14). 인덱서가 주면 구간 성공 여부와 호출 진입점을 `detail`에 읽기 전용으로 붙임(판정은 그대로). 문서: Preview 21.5초 구간의 이름을 "지갑에 넘긴 뒤 → 저장"으로 바로잡음(지갑 제출 반환 → 저장 0.4초, 노드 접수 시각 미기록; 한계 4의 정정, A2), `FailFallible`에서 `resolve('store')`를 쓰는 조건을 적음(A8·A9).
- **0.1.0-rc3 (2026-12-20, Fable F2 검토 권장 반영):** rc1 일지 항목에 `resolve(key, 'store')`를 하면 저장한 뒤 거짓 `I5` 오류를 내던 것을 고침(방금 쓴 값의 해시와 비교). `FileJournalStore`의 `holdStaleMs`가 유한한 양수가 아니면 생성자가 던지고, 새로 적는 간격을 `setInterval` 최대값으로 묶음(`Infinity`가 1ms 간격으로 넘치던 것). 새로 적다가 `hold`를 빼앗긴 것을 보면 표시하고 `callTx`가 보내기 직전에 확인해 보내지 않음(`PendingCallError`). README에 끼우기 전 확인 한 줄, 해시 비용 한계(13). 일지 형식·판정 경로는 그대로예요.
- **0.1.0-rc2 (2026-12-20, Fable F 검토 반영):** 비공개 상태 값 범위 검사(I26: `Map`·`Set`·`Date`·클래스 인스턴스 등이 든 상태는 보내기 전에 `JournalValueError`; 예전에는 조용히 `{}`가 되어 착지한 상태를 잃거나 망가뜨렸어요), 범위 밖 저장 상태는 `conflict`, `stateHash`가 열쇠 순서와 무관, 살아 있는 주인의 `hold`를 주기적으로 새로 적음(30분 뒤 깨지지 않음), 파일 일지가 파일 이름과 다른 키의 항목을 읽을 수 없음으로 봄, `JournalValueError`·`assertJournalable` 내보냄. 일지 형식은 그대로예요(해시만 바뀜, 한계 10).
- **0.1.0-rc1 (2026-12-20):** 브라우저 진입점(IndexedDB 일지, Web Locks), 결과에 `foreign` 추가, 인덱서 두 단계 읽기, 오류·사건에서 평문 제거(`EntryInfo`), 파일 일지 fsync, 노드 거절·FailEntirely는 기본으로 체인 시간까지 기다림, 파일 일지의 프로세스 간 잠금(`hold`), 손상된 항목의 사람용 탈출구 `discard(key, { force: true, reason })`, npm 꾸러미 빌드와 `doctor` bin. 블록 기다림은 SDK에 맡기지 않고 call-guard가 직접 체인에 물어요(`waitMs`).
- **0.0.2 (2026-12-19):** Node 전용 최소 구현. Preview 끊김 시험(12/12 분실 대 13/13 복구)은 이 계열에서 돌렸어요. 직접 일지와의 3군 비교(2026-12-20)도 이 판에 조회 시간 제한만 더한 판으로 돌렸어요. 12/19에 본 "기다림이 끝나지 않음"은 SDK 버그가 아니라 0.0.2가 midnight-js 6의 기다림 시간 제한 옵션을 `timeout`이라는 잘못된 이름으로 넘긴 탓이었어요(올바른 이름은 `maxWaitMs`, SDK의 시간 제한은 제대로 동작해요).
