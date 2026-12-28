# SDK 없이 먼저 돌려 보기

> English: [TRY.en.md](TRY.en.md) · 처음이면 [README](../README.md)부터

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

// 4) 끊긴 호출이 어떻게 됐는지. 들어간 것은 사용자가 안다고 할 때까지 다시 알려요: 보여 준 뒤에 acknowledge()
const settled = await guard.reconcile();
if (!settled.length) console.log('reconcile: nothing open');
for (const r of settled) {
  console.log(`reconcile: ${r.outcome} (${r.detail})`);
  if (r.outcome === 'stored') await guard.acknowledge(r.key, { id: r.entry.id });
}
if (mode) console.log('callTx:', await guard.callTx({ contractAddress: 'c1', privateStateId: 'ps1', circuitId: 'vote', args: [] }));
console.log('비공개 상태:', await providers.privateStateProvider.get('ps1'), '/ 일지:', (await guard.pending()).entries.length, '건');
```

실제 출력(0.1.1-rc3 꾸러미 tgz를 새 폴더에 설치해 돌림, Node 22.23. `node test/pack/smoke.mjs`는 [TRY.en.md](TRY.en.md)의 같은 예시를 영어 출력으로 돌려요. `callTx:` 줄은 한 줄로 줄였고 txId는 매번 달라요). 돌릴 때마다 `CALL_GUARD_NO_SCOPE_NOW` 경고도 한 번 나와요. 지갑 계정이 도중에 바뀔 수 있는 앱에게 하는 말이고, 계정이 하나인 이 예시는 할 일이 없어요:

```text
$ node try-call-guard.mjs cut
reconcile: nothing open
노드가 거래를 받음 → 여기서 프로세스를 끊어요
$ node try-call-guard.mjs
reconcile: stored (landed in block 1; saved; tell the user it is done: acknowledge(key, { id }) once they know, or the next press of the same request is not sent, once (I50))
비공개 상태: { votes: 1 } / 일지: 0 건
$ node try-call-guard.mjs call
reconcile: nothing open
callTx: { txId: 'fa2c6f11…63bc823', status: 'SucceedEntirely', blockHeight: 2, journal: 'removed', cleanup: [], result: undefined, private: { result: undefined, nextPrivateState: { votes: 2 } }, public: { txId: 'fa2c6f11…63bc823', status: 'SucceedEntirely', blockHeight: 2 } }
비공개 상태: { votes: 2 } / 일지: 0 건
```

- 이 예시에는 `providers.config.ttlSeconds`가 없어요. 진짜 midnight-js는 `ttlSeconds`(초)로 거래의 TTL을 정하고, call-guard는 그 거래에서 TTL을 밀리초 시각으로 읽어요. 이 예시에서는 가짜 SDK가 거래를 직접 만들면서 TTL을 밀리초 시각(`Date.now() + 600_000`, 지금부터 10분)으로 넣고 `inspect`가 그 값을 돌려줘서 `ttlSeconds`가 필요 없어요. `ttlSeconds: 600`과 `ttl: Date.now() + 600_000`은 같은 10분이에요.

첫 실행은 거래가 "체인"에 들어간 뒤 저장 전에 죽어요. 이 가짜 체인에서는 일지가 없으면 여기서 `votes: 1`을 잃어요(일반 SDK도 확정을 본 뒤에 저장해요). 다시 실행하면 일지와 체인을 맞춰 `stored`가 돼요. 다시 하려면 `journal/`, `fake-chain.json`, `fake-state.json`을 지워요. `MemoryJournalStore`(메모리 일지)는 프로세스가 끝나면 사라지니, 재시작을 흉내 내려면 위처럼 `FileJournalStore`를 써요.

다른 결과도 이 예시를 한두 줄 고쳐서 볼 수 있어요(새로 하기 전에 위 파일 셋을 지워요).

- `dropped`: 가짜 SDK의 `submitTxAsync` 첫 줄에 `if (mode === 'precut') process.exit(1);`을 넣고 `node try-call-guard.mjs precut`(노드에 넘기기 전 끊김) → `node try-call-guard.mjs`. `reconcile: dropped (never handed to the node)`, 비공개 상태 `null`, 일지 0건이에요.
- `offline`: `chain.observe` 첫 줄에 `if (process.env.DOWN) throw new Error('fetch failed');`를 넣고 `node try-call-guard.mjs cut` → `DOWN=1 node try-call-guard.mjs`. `reconcile: offline (no answer from the chain: fetch failed)`이고 일지 1건이 남아요. `DOWN` 없이 다시 실행하면 `stored`예요.

가짜를 진짜로 바꿀 때:

| 가짜 | 진짜 |
|---|---|
| `chain` | 빼고 `indexerUri`(인덱서 GraphQL v4 주소)를 줘요. 직접 만든 리더를 쓸 때의 규칙은 [REFERENCE](REFERENCE.md#쓰는-법)의 "`chain` 모양" |
| `providers.privateStateProvider` | midnight-js 비공개 상태 공급자(`get(id)`/`set(id, 값)`, 또는 `forContract(주소)`가 그걸 돌려줌) |
| `providers.midnightProvider.submitTx` | 지갑(midnight-js `midnightProvider`). call-guard는 이 호출 하나만 감싸서 보내기 **직전에** 거래 번호와 TTL을 일지에 적어요 |
| 나머지 providers | 가짜에는 없지만 진짜에선 midnight-js가 써요(`zkConfigProvider`, `proofProvider`, `walletProvider`, `publicDataProvider`, `config`). call-guard는 그대로 넘겨요 |
| `sdk` | 빼요. call-guard가 `createUnprovenCallTx`·`submitTxAsync`(midnight-js-contracts)와 `Transaction`(ledger-v9)을 불러와요 |
| `callTx`의 `contractAddress: 'c1'`, `args: []` | 진짜 계약 주소와 회로 인자, 그리고 `compiledContract`([REFERENCE의 "Node"](REFERENCE.md#node) 참고) |
