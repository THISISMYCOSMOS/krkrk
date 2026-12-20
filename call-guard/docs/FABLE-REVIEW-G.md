# Fable 검토 G: call-guard 0.1.1-rc1 (B 묶음 뒤, `0fdcda5`)

2026-12-20 · 사전 맥락 없이 읽은 독립 검토예요. 읽은 것: `src/**` 전부, `docs/INVARIANTS.md`, `README.md` 결과 표, `test/invariants.prop.ts`, `test/mutants.ts`의 B 묶음 부분, midnight-js 6.0.x `dist/index.js`의 `createCircuitCallTxInterface`.

## 판정: 고쳐서 채택

핵심 길(`decide` → `checkDecision` → `settle`)과 I27–I36 고침은 반례를 못 찾았어요. 필수 4건은 모두 새 이음매(`open`, `reconcile({ deadlineMs })`, I37의 `force`)에 있고, 각각 몇 줄로 닫혀요. 임시 사본에 네 고침을 넣어 재현 4개가 모두 사라지는 것까지 확인했어요(아래 "고침 확인").

| # | 한 줄 | 무게 |
|---|---|---|
| 필수 1 | `open({ id })`가 id만 같으면 다른 거래도 "이미 있음"으로 받아, 착지한 호출을 버려요 | 높음 (착지 유실) |
| 필수 2 | `open({ phase: 'submitted' })`가 바탕 없이 오면 "지금 저장값"을 바탕으로 삼아 I2가 비어요 | 높음 (덮어쓰기) |
| 필수 3 | 다른 era라는 이유만으로 TTL+여유 **전**의 멀쩡한 항목을 `force`가 지워요 | 높음 (착지 유실, 사람 손) |
| 필수 4 | 기한에 걸려 보지 않은 항목을 읽지도 않고 `journal: 'kept'`라고 해요 | 낮음 (거짓 말, 한 단어) |

돌린 것: `npm test` ok 247줄, not ok 0줄, 종료 0. `FC_RUNS=3000 node test/invariants.prop.ts` 통과(16.6초). 두 실행 모두 아래 네 건을 못 잡아요.

## 필수

재현은 공통 파일과 각 재현 파일을 `test/` 아래에 저장해서 `node test/repro-g-<이름>.ts`로 돌려요. 종료 1이면 재현이에요. 공통 파일 `test/repro-g-common.ts`:

```ts
export * from '../src/index.ts';
import { createCallGuard, MemoryJournalStore } from '../src/index.ts';
export const TTL = Date.parse('2026-12-19T13:00:00Z');
export function world() {
  const store = new Map<string, any>(); const chain = new Map<string, any>();
  const w: any = { store, chain, now: new Date('2026-12-19T12:00:00Z'), sent: [] as string[], land: true, n: 0 };
  w.providers = {
    privateStateProvider: { forContract: () => ({ get: async (k: string) => (store.has(k) ? store.get(k) : null), set: async (k: string, v: unknown) => { store.set(k, v); } }) },
    midnightProvider: { submitTx: async (f: any) => { w.sent.push(f.id); if (w.land) chain.set(f.id, { status: 'SucceedEntirely', blockHeight: 7 }); return f.id; } },
  };
  w.sdk = {
    createUnprovenCallTx: async (_p: any, o: any) => { const cur = store.get(o.privateStateId) ?? { total: 0n };
      return { private: { nextPrivateState: w.nextOf ? w.nextOf(cur) : { total: cur.total + 1n }, result: 'r', unprovenTx: { id: `ee${++w.n}`, ttl: TTL } }, public: {} }; },
    submitTxAsync: async (p: any, o: any) => p.midnightProvider.submitTx(o.unprovenTx),
    inspect: (f: any) => ({ txIds: [f.id], ttl: f.ttl, zswap: [], dust: [] }),
  };
  w.fakeChain = { observe: async (ids: string[]) => { if (w.slow?.(ids)) await new Promise((r) => setTimeout(r, w.slowMs ?? 100)); for (const id of ids) { const r = chain.get(id); if (r) return { time: w.now, found: { txId: id, ...r }, network: 'g1' }; } return { time: w.now, found: null, network: 'g1' }; }, genesis: async () => 'g1' };
  w.journal = new MemoryJournalStore();
  w.guard = (extra: any = {}) => createCallGuard(w.providers, { journal: w.journal, sdk: w.sdk, chain: w.fakeChain, waitMs: 5, pollMs: 1, ...extra });
  return w;
}
```

### 필수 1. `open({ id })`: id만 같으면 다른 거래도 "같은 호출"로 받아요

- **곳:** `src/guard.ts:1039`(`takeSlot`에 넘기는 `accept`: `other.id === spec.id`만 봄), `:558`, `:1040`.
- **무엇:** 자리에 같은 id의 항목이 있으면 `open()`은 아무것도 쓰지 않고 `opened: false`로 **정상 반환**해요. 던지지 않았으니 호출자는 제출해요. 그런데 그 항목의 `txIds`·`ttl`·`nextHash`가 이번 `spec`과 같은지는 안 봐요. 앱이 정한 id(주문 번호 같은 것)로 거래를 다시 지었거나, 옮겨 온 항목을 다시 지은 경우, 일지는 옛 거래 A를 지켜보고 새 거래 B는 일지 없이 나가요. B가 착지해도 A의 "빈 답 + TTL 지남"으로 `dropped`가 되고 새 상태는 사라져요. I3·I4(나가는 거래의 번호가 지속 일지에 있음)를 `open`이 어겨요. 제출 전(`reserved`·`built`) 항목도 id만 같으면 받아요.
- **재현** (`test/repro-g-m1-open-same-id.ts`): 출력 `second open(): { opened: false, journaledTxIds: [ 'aa01' ] }` → `reconcile: dropped` → `stored: { total: 0n }`, 일지 0. 체인은 5인데 기기는 0이에요.

```ts
// M1: open({ id }) accepts ANY entry with that id: a different tx is "opened: false", the caller submits, the tx lands, nothing ever stores it.
import { world, TTL, keyOf } from './repro-g-common.ts';
const w = world(); const g = w.guard(); w.store.set('ps', { total: 0n });
const base = { contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x', ttl: TTL, prevPrivateState: { total: 0n } };
const a = await g.open({ ...base, id: 'call-1', txIds: ['aa01'], nextPrivateState: { total: 1n } });           // tx A journaled, never sent (e.g. wallet refused)
const b = await g.open({ ...base, id: 'call-1', txIds: ['bb02'], nextPrivateState: { total: 5n } });           // rebuilt as tx B under the same app-level id
console.log('second open():', { opened: b.opened, journaledTxIds: b.entry.txIds });                             // opened:false, txIds ['aa01'] -> no throw: "submit"
w.chain.set('bb02', { status: 'SucceedEntirely', blockHeight: 9 });                                             // the caller submits B, it lands
w.now = new Date(TTL + 10 * 60_000);
const r = await g.reconcile();
console.log('reconcile:', r.map((x: any) => [x.outcome, x.detail.slice(0, 60)]), 'stored:', w.store.get('ps'), 'journal left:', (await w.journal.list()).entries.length);
const lost = w.store.get('ps').total !== 5n && (await w.journal.get(keyOf('c1', 'ps'))) === null;
console.log(lost ? 'REPRODUCED: tx bb02 landed (total must be 5), device holds 0, journal empty -> landed call abandoned' : 'not reproduced'); process.exit(lost ? 1 : 0);
```

- **고침:** "같은 호출"은 내용까지 같을 때만이에요.

```ts
const took = await takeSlot(entry, held, (other) => spec.id !== undefined && other.id === spec.id
  && !isPreSubmit(other) && entry.txIds!.every((t) => other.txIds?.includes(t)) && other.ttl === ttl && other.nextHash === entry.nextHash);
```

  다르면 지금처럼 B1 길로 떨어져 `PendingCallError`(보내지 않음)예요. `calltx.unit.ts` 22번의 "same id again"은 그 앞줄에서 `next.total = -5n`으로 후보를 바꾼 채 다시 여는 시험이라, 이 고침 뒤에는 값을 되돌리고 열어야 해요(지금 시험이 바로 이 구멍을 통과로 세고 있어요). 변이 하나 추가: `accept`를 id만 보게 되돌림.

### 필수 2. `open({ phase: 'submitted' })`: 바탕을 안 주면 I2가 비어요

- **곳:** `src/guard.ts:1031`(`prevHash`가 없으면 `readStored`한 지금 값의 해시를 씀).
- **무엇:** 옮겨 온(이미 제출된) 항목을 `prevHash`·`prevPrivateState` 없이 열면, "호출이 시작한 상태"가 **이 기기에 지금 있는 값**이 돼요. 그러면 `decide`의 `storedHash === prevHash`가 언제나 참이라, 착지가 보이는 순간 무엇이 저장돼 있든 후보로 덮어요. 더 새 상태를 가진 기기에 옛 항목을 옮기면 새 상태가 옛 후보로 바뀌고 결과는 `stored`예요. `checkDecision`의 I2도 같은 `prevHash`를 보니 통과해요. `'submitting'`(제출 직전 훅)에서는 SDK 자신의 무조건 저장보다 나빠지지 않지만, `'submitted'`는 시간이 얼마든 지난 뒤예요.
- **재현** (`test/repro-g-m4-open-carried-prev.ts`): 출력 `reconcile: [ [ 'stored', 'landed in block 5; saved' ] ] store: { total: 1n }`. 2였던 값이 1이 돼요.

```ts
// M4: open({ phase: 'submitted' }) of a carried entry without prevHash takes "whatever is stored now" as the call's base: I2 is void, a newer state is overwritten by an older candidate.
import { world, TTL } from './repro-g-common.ts';
const w = world(); const g = w.guard();
// Device B already holds S2 (tx T2: S1 -> S2 landed and synced). Tx T (S0 -> S1) landed earlier; its entry is carried from device A.
w.store.set('ps', { total: 2n }); w.chain.set('aa01', { status: 'SucceedEntirely', blockHeight: 5 });
await g.open({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x', id: 'carried-T', phase: 'submitted', txIds: ['aa01'], ttl: TTL, nextPrivateState: { total: 1n } });
const r = await g.reconcile();
console.log('reconcile:', r.map((x: any) => [x.outcome, x.detail]), 'store:', w.store.get('ps'));
const bad = w.store.get('ps').total === 1n;
console.log(bad ? 'REPRODUCED: stored S2 (total 2) overwritten by the older candidate S1 (total 1), outcome "stored"' : 'not reproduced'); process.exit(bad ? 1 : 0);
```

- **고침:** `phase === 'submitted'`(또는 `id`를 준 경우)에는 `prevHash`나 `prevPrivateState`가 필수예요. 없으면 잠금 전에 던져요(`NotSentError`, 아무것도 안 씀). 옮기는 쪽은 원래 항목의 `prevHash`를 갖고 있어요(`EntryInfo.prevHash`).

```ts
if (phase === 'submitted' && spec.prevHash === undefined && !('prevPrivateState' in spec))
  throw new Error("call-guard: open({ phase: 'submitted' }) needs prevHash or prevPrivateState (the state the carried call was built on); nothing journaled");
```

  `'submitting'`의 기본값은 그대로 두되, 주석의 "then a write between building and open() is not seen"을 README에도 적어요.

### 필수 3. I37 `force`: 아직 착지할 수 있는 항목을 지워요

- **곳:** `src/guard.ts:978`(`stuck = stuckReason(e) ?? (제출됨 ∧ era 다름 ? … : null)`), 그 아래 체인 확인(`:982–989`)은 "착지가 보이면 거부"뿐이에요.
- **무엇:** era가 다른 항목은 `decide`에서 TTL+여유 **뒤에만** `undecidable`이 되고, 그 전에는 평범한 `pending`이에요. 착지가 보이면 era와 상관없이 `stored`로 정리돼요. 그런데 `discard`의 `force` 길은 시간과 상관없이 "era가 다름"만으로 손상 항목 취급을 해요. 그래서 TTL 전, 체인이 아직 못 본 멀쩡한 항목을 지울 수 있고, 그 뒤 착지하면 근거가 없어요. `discard` 주석의 "force never removes an entry the chain could still settle"와 I21("정할 수 있는 항목엔 안 써요")에 어긋나요. 깨진 TTL 항목과 달리 이 항목은 TTL이 멀쩡해서 기다릴 수 있어요.
- **재현** (`test/repro-g-m3-force-era.ts`): 출력 `reconcile (v10): pending | chain time is 60 min BEFORE the TTL` → `discard(force): force-discard` → 착지 뒤 `reconcile -> []`, `store: { total: 0n }`.

```ts
// M3: discard({ force }) removes a healthy, still-pending entry only because its era differs, BEFORE TTL + margin; the tx lands afterwards and is lost.
import { world, TTL, keyOf } from './repro-g-common.ts';
const w = world(); w.land = false; w.store.set('ps', { total: 0n });
const v9 = w.guard(); await v9.callTx({ contractAddress: 'c1', privateStateId: 'ps', circuitId: 'x' }).catch(() => {});   // submitted, not on chain yet (era v9)
const v10 = w.guard({ sdk: { ...w.sdk, era: 'v10' } });                                                                    // app upgraded: the guard reads era v10
const [r] = await v10.reconcile(); console.log('reconcile (v10):', r.outcome, '| chain time is', (TTL - w.now.getTime()) / 60000, 'min BEFORE the TTL');
const rec = await v10.discard(r.key, { id: r.entry.id, force: true, reason: 'looks stuck' }).then((x: any) => x, (e: any) => e);
console.log('discard(force):', rec?.action ?? String(rec?.message).slice(0, 100));
w.chain.set('ee1', { status: 'SucceedEntirely', blockHeight: 9 });                                                         // it lands, within its TTL
console.log('after landing: reconcile ->', await v10.reconcile(), 'store:', w.store.get('ps'));
const bad = rec?.action === 'force-discard' && w.store.get('ps').total === 0n;
console.log(bad ? 'REPRODUCED: a pending entry reconcile() would have stored was force-discarded before TTL + margin; landed state lost' : 'not reproduced'); process.exit(bad ? 1 : 0);
```

- **고침:** era만이 이유일 때(`stuckReason(e) === null`)는 체인 답의 시간이 TTL+여유를 넘었을 때만 지워요. 체인 확인 블록 끝에:

```ts
if (stuckReason(e) === null && !(a.time instanceof Date && a.time.getTime() > Date.parse(e.ttl!) + margin))
  throw new Error('call-guard: this entry can still land (chain time is not past its TTL + margin); reconcile() settles it, nothing is changed');
```

  즉 `decide`가 `undecidable`(crossEra)이라고 한 바로 그 조건에서만 `force`가 열려요. model의 `force` 검사("`stuckReason = null`인 같은 망 항목을 지우면 위반")에 era 경우의 시간 조건을 더해요(지금 3000회에서 `resolve:force-discard 156`이 지나가는데 이 경우를 안 봐요).

### 필수 4. 기한에 걸려 안 본 항목을 `kept`라고 해요

- **곳:** `src/guard.ts:769`(`journal: 'kept'`, detail "kept, reconcile() later").
- **무엇:** `reconcile({ deadlineMs })`는 기한 뒤 남은 항목을 읽지 않고 `offline` / `kept`로 돌려줘요. 그런데 목록을 뜬 뒤 기한까지 사이에 다른 정리(같은 프로세스의 `watch()`·`callTx`, 다른 탭·프로세스)가 그 항목을 저장하고 지웠을 수 있어요. 그러면 "남김"은 거짓이에요. I19("`kept`는 다시 읽어 확인한 사실")와 model의 "`kept`라 했으면 일지에 그 id 있음"에 어긋나요. 같은 함수의 `BUSY` 길은 이미 `unknown`이라고 해요. 상태는 맞게 저장돼 있어서 손실은 없지만, 화면은 저장된 호출을 "확인 못 함"으로 보여 줘요.
- **재현** (`test/repro-g-m2-deadline-kept.ts`): 출력 `journal: 'kept'` | `journal.get(p2): null` | `store p2: { total: 1n }`.

```ts
// M2: reconcile({ deadlineMs }) says journal:'kept' for an entry it did not look at, while that entry is already gone (settled by another settle meanwhile).
import { world, TTL, keyOf } from './repro-g-common.ts';
const w = world(); w.land = false; const g = w.guard(); const g2 = w.guard();
w.store.set('p1', { total: 0n }); w.store.set('p2', { total: 0n });
for (const ps of ['p1', 'p2']) await g.callTx({ contractAddress: 'c1', privateStateId: ps, circuitId: 'x' }).catch(() => {}); // two pending entries (ee1, ee2)
w.chain.set('ee2', { status: 'SucceedEntirely', blockHeight: 9 });
w.slow = (ids: string[]) => ids.includes('ee1'); w.slowMs = 150;                 // the indexer hangs on the first entry
const p = g.reconcile({ deadlineMs: 50 });
await new Promise((r) => setTimeout(r, 10));
await g2.reconcile().catch(() => {});                                             // another pass (watch(), another tab, a callTx) settles p2 meanwhile: stored, removed
const rs = await p; const x = rs.find((r: any) => r.key === keyOf('c1', 'p2'))!;
const there = await w.journal.get(keyOf('c1', 'p2'));
console.log('result for p2:', { outcome: x.outcome, journal: x.journal, detail: x.detail }, '| journal.get(p2):', there, '| store p2:', w.store.get('p2'));
const bad = x.journal === 'kept' && there === null;
console.log(bad ? "REPRODUCED: journal:'kept' said about an entry that is gone (I31: 'kept' only after reading it back)" : 'not reproduced'); process.exit(bad ? 1 : 0);
```

- **고침:** 이 줄의 `journal`을 `'unknown'`으로, detail의 "kept"를 "nothing read or written for it"로 바꿔요. `calltx.unit.ts` 18번과 `invariants.prop.ts:1018`의 기대값(`offline/kept`)도 같이 바꿔요. `JournalState` 주석의 "kept: … or never touched"는 빼요("안 건드림"은 "남아 있음"이 아니에요). `watch()`의 `nextDelay`는 `offline`을 `journal`과 무관하게 `offlineMs`로 보니 그대로예요.

### 고침 확인

임시 사본(`/tmp/gfix`, 커밋 안 함)에 위 네 줄을 넣고 돌렸어요.

- 재현 4개: 필수 1은 두 번째 `open()`이 `PendingCallError`(보내지 않음), 필수 2는 던짐, 필수 3은 `discard` 거부 뒤 착지가 `stored`(total 1), 필수 4는 `journal: 'unknown'`.
- `settle.unit.ts` 74줄 그대로 통과. 필수 1·2·3만 넣으면 `invariants.prop.ts` 30줄 통과, `calltx.unit.ts`는 22번의 "same id again"(위에 적은, 후보를 바꾼 채 다시 여는 줄)에서만 멈춰요. 필수 4를 넣으면 `kept`를 기대하는 두 시험(위)이 멈춰요. 그 밖에 깨지는 시험은 못 봤어요.

## `discard`는 `{ id }`만 받는데, I32의 뜻에 맞는가

**판단: 지금 꼴이 맞아요. 필수 아님.** 이유:

1. I32가 `storedHash`를 요구하는 까닭은 `resolve`가 저장값을 **쓰거나, 그 값을 둔 채 후보를 버리는** 결정이고, 그 옳고 그름이 저장값에 달려 있기 때문이에요. `discard`는 저장소를 읽지도 쓰지도 않아요.
2. `discard`가 통과시키는 조건(읽을 수 없음, 다른 망, `stuckReason`, 체인이 착지를 안 보임)은 모두 잠금 안에서 **지금 값으로 다시** 계산해요. 사람이 본 것 중 다시 안 보는 건 항목의 정체뿐이고, 그게 `id`예요. 항목 내용은 id가 같으면 단계와 번호 추가 말고는 안 바뀌어요(I12·I13).
3. `unreadable`·`foreign` 결과에는 `storedHash`가 실리지도 않아요. 필수로 하면 줄 값이 없어요.

남는 한 가지: `undecidable` 결과(깨진 TTL, era)에는 `storedHash`가 실려요. 사람이 "저장값이 이미 후보와 같으니 버려도 된다"고 보고 `force`를 골랐는데 그 사이 저장값이 호출 전 값으로 돌아갔다면, 그 결정은 낡았어요. 그래서 **권장**: `DiscardOptions.storedHash?`를 선택 인자로 두고, 주면 잠금 안에서 `readStored`와 비교해 다르면 `StaleDecisionError`. 안 주면 지금과 같아요. `Seen` 주석(`src/guard.ts:46`)과 I32 API 줄에 "discard는 저장소를 건드리지 않아서 id만"이라는 이유를 한 문장 적어요.

## 권장

1. **`open()`의 숫자 TTL이 초 단위면 조용히 잃어요** (`src/guard.ts:1017`). `ttl: 1797685200`(초)은 1970년으로 읽혀, 앱이 제출하기도 전에 첫 `reconcile()`이 `dropped`로 지워요. 돌려 봤어요: `dropped`, ttl `1970-01-21T19:21:25.200Z`, 착지 뒤 `reconcile -> []`, 저장값 그대로. `indexer.ts:79`는 같은 혼동을 `ts < 1e12`로 받아 주는데 `open`은 안 받아요. `1e12`보다 작은 숫자는 거부하세요(받아서 곱하지 말고).
2. **`stored` 뒤에 `callTx`가 던질 수 있어요** (`src/guard.ts:630`). 후보가 `undefined`면(I26이 맨 위에서 허용) 착지·저장·일지 삭제까지 끝난 뒤 `decode(encode(undefined))`가 `SyntaxError: "undefined" is not valid JSON`을 던져요. `CallNotStoredError`도 아니고 `wasNotSent`도 거짓이라, 저장된 호출이 정체 모를 실패로 보여요. midnight-js는 저장값 없는 호출을 막아서 드물지만, B2가 "`stored`면 값을 돌려준다"(I31-1)를 깬 곳이에요. `built.next === undefined ? undefined : decode(encode(...))`로, 그리고 `done()` 전체를 던지지 않게 하세요.
3. **`wrap()`은 핸들의 era를 안 봐요** (`src/guard.ts:1064–1083`). midnight-js 6 핸들에는 `era: 'v8' | 'v9'`가 있고 v8 핸들은 다른 호출 인터페이스를 써요. `wrap`은 어느 핸들이든 v9 `createUnprovenCallTx`로 보내고 항목에 guard의 era를 적어요. 지금은 SDK가 빌드에서 던져 "보내지 않음"으로 끝날 가능성이 크지만(안 돌려 봤어요), `deployed.era !== eraNow()`면 `wrap`에서 바로 거부하는 게 I37과 맞아요. 또 `wrap`은 `Object.keys(deployed.callTx)`를 돌며 핸들의 함수를 안 부르니, `findDeployedContract({ circuitIds })`의 "확인 안 한 회로 거부"(`refuseUncheckedCircuits`)가 사라져요. 문서에 적거나 핸들에 물어보세요.
4. **`OpenSpec`에 `era`가 없어요.** 옮겨 온 항목은 언제나 이 guard의 era로 적혀서, 다른 era에서 만든 항목이 I37을 지나쳐 `dropped`가 될 수 있어요. `era?: string`을 받아 그대로 적으세요.
5. **`eraNow()`가 SDK를 불러오기 전후로 다른 곳을 봐요** (`src/guard.ts:299`). `sdk`를 안 준 guard는 첫 `callTx` 전의 `reconcile()`에서 상수 `LEDGER_ERA`를, 그 뒤에는 `loadSdk().era`를 써요. 지금은 둘 다 `'v9'`라 같지만, 한쪽만 올리면 시작 때의 `reconcile()`이 틀린 era로 I37을 판정해요. `loadSdk`의 `era`를 `LEDGER_ERA`로 적어 한곳에 묶으세요.
6. **기한 뒤 백그라운드 정리의 `InvariantError`가 `offline` 사건으로만 나가요** (`src/guard.ts:779–780`). 기한 없는 길은 끝에서 다시 던지는데(`:790`), 이 길은 "not settled this time (invariant)" 문장뿐이에요. `warning` 사건 종류를 하나 더하거나 사건에 `invariant: id`를 실으세요. 같은 맥락으로 `reconcile()`이 `InvariantError`를 던지면 다른 항목들의 결과가 버려져 `watch()`의 `onChange`가 안 불려요(`onError`만).
7. **제출 전 삭제 실패가 이제 더 잘 보여요** (`src/guard.ts:690`, I20의 알려진 틈). 삭제가 한 번 실패하면 같은 프로세스의 다음 `callTx`가 B1 길에서 `busy`("another call … is in progress")로 30분 막혀요(돌려 봤어요). 그런데 이 프로세스가 두 잠금을 다 쥐고 있으면 같은 실행(`run`)이 주인인 제출 전 항목은 살아 있을 수 없어요. `takeSlot`에서 "주인이 나 자신(pid·run 같음)이고 내가 잠금을 쥠"이면 죽은 것으로 보면 I20 틈이 닫혀요(브라우저의 `alive: () => false`와 같은 논리).
8. **`PendingCallError` 안내가 era `undecidable`에서 틀려요** (`src/guard.ts:577`). "decide it with resolve()"라고 하지만 그 경우 `resolve`는 거부하고(착지 안 보임) 길은 `discard({ force })`예요. `healed.detail`을 그대로 따르게 하세요.
9. **`beforeSubmit`의 "호출마다 한 번"은 SDK에 달려 있어요** (`src/guard.ts:648–669`). `submitTxAsync`가 첫 전송 오류 뒤 감싼 `submitTx`를 다시 부르면 `submitting → submitting`은 `checkTransition`을 지나가서 사건이 또 나가고 같은 바이트가 또 넘어가요(`submitted` 뒤의 재호출은 I12가 막아요). 같은 바이트라 안전하지만, 한 번만이라고 적었으면 `sent.handed`를 보고 두 번째를 거부하세요.
10. **Node `worker_threads`.** `RUN`과 `HELD`가 스레드마다 따로라, 한 프로세스의 두 워커는 서로를 "같은 pid, 다른 실행 = 죽은 주인"으로 봐요(`owner.ts:18`, `file.ts:321`): 살아 있는 워커의 `hold`를 바로 깨요. I34가 제출·저장 직전에 막아 주지만 지원 범위 밖이라고 README에 적으세요.
11. **문서가 B 묶음을 안 따라왔어요.** `docs/INVARIANTS.md`에 "I37"이 0번 나와요(코드·`checkDecision`·시험은 I37을 써요). `README.md`에는 `watch`·`wrap`·`open`·`deadlineMs`·`beforeSubmit`·era가 한 번도 없어요(결과 표에도 "기한에 걸려 안 봄 = `offline`", "기한에 걸린 중 = `busy`/`unknown`", `PendingCallError.settled`가 없어요). 아래 새 조건을 옮기고 표를 채우세요.

## 새 조건 (INVARIANTS.md에 아직 없는 것)

표기는 INVARIANTS.md와 같아요. `eraOf(e)`는 항목의 era(없으면 `v9`), `E`는 guard의 era.

- **I37. 다른 era가 읽은 답은 "안 들어갔다"의 증명이 아니에요.** (코드에 있고 문서에 없음)
  `d.action = delete ∧ ¬(found.status = SucceedEntirely ∧ o.storedHash = e.nextHash) ∧ ¬pre(e) ⇒ eraOf(e) = E`.
  `eraOf(e) ≠ E`이고 I1의 버릴 근거(빈 답 또는 FailEntirely, TTL+여유 지남, 또는 `fastDrop`)가 서면 `outcome = undecidable, action = none`; 그 전에는 `pending`. 착지(`SucceedEntirely`)는 era와 상관없이 I2·I8대로. `update`는 era를 바꾸지 않아요(I13에 더함). 검사: `checkDecision`, `settle.unit.ts` "B8 / I37", model `era -> v10`.
- **I38. I37의 `force`는 이른 버림이 아니에요.** (필수 3)
  `discard(k, { force })`가 `stuckReason(e) = null`인 항목을 지움 ⇒ `eraOf(e) ≠ E ∧ o.chain.ok ∧ found ∉ {SucceedEntirely, FailFallible} ∧ o.chain.answer.time > e.ttl + m`. 한 줄로: `force`가 지우는 항목은 그 순간 `decide`가 `undecidable`이거나 `stuckReason ≠ null`이에요.
- **I39. `callTx`·`open`의 자리 정리(B1)는 `reconcile()`의 한 걸음과 같아요.**
  `takeSlot` 안에서 앞선 항목 `e'`에 하는 일은 `withLock(k)` 안의 `settle(e')` **한 번**뿐이에요(같은 `decide`·`checkDecision`·I5·I27–I34). 새 항목은 `create`로만 쓰고(`J(k) = ⊥`일 때만), 그 전에 새 호출의 것은 아무것도 일지에 적히거나 지어지거나 보내지지 않아요. `settle(e')`의 결과가 (`stored` 또는 `dropped`)이면서 `journal ≠ kept`일 때만 자리를 잡고, 그 밖에는 `PendingCallError`(보내지 않음, `settled` = `reconcile()`이 줄 기록과 같은 꼴)예요. 따라서 B1이 하는 저장·삭제는 같은 순간의 `reconcile()`이 하는 것의 부분집합이에요.
- **I40. 기한·중단은 판정을 바꾸지 않고, 본 것만 말해요.** (필수 4)
  `reconcile({ deadlineMs, signal })`가 하는 저장·삭제는 같은 일지·체인에서 `reconcile()`이 하는 것의 부분집합이에요. 멈춘 뒤의 항목에는 저장소·체인·일지 읽기 0, 쓰기 0이고 결과는 `offline` + `journal = unknown`이에요(`kept`는 I31대로 읽어서 확인했을 때만). 멈춘 순간 정리 중이던 항목은 잠금을 쥔 채 끝까지 가고 자기 `settled` 사건을 한 번 내요. 그 안의 `InvariantError`는 삼키지 않아요(권장 6).
- **I41. `watch()`는 스스로 정하지 않아요.**
  `watch()`가 저장소·일지에 일으키는 변화는 그것이 부른 `reconcile()`들의 변화가 전부예요. 한 번에 한 `reconcile()`만 돌고, `stop()` 뒤에는 새로 시작하지 않아요. 사람 몫(`conflict`·`undecidable`·`foreign`·`unreadable`)에는 `resolve`·`discard`를 부르지 않아요.
- **I42. `open()`이 쓴 항목은 `callTx`가 쓴 항목과 같은 조건을 지켜요.** (필수 1·2)
  ① `open(spec)`이 반환 ⇒ `J(k)`는 제출 뒤 단계이고 `spec.txIds ⊆ J(k).txIds ∧ J(k).ttl = spec.ttl ∧ J(k).nextHash = h(spec.next)`예요. `opened: false`일 때도 그래요. ② 던지면 `wasNotSent ∨ InvariantError`이고 호출자는 제출하지 않아요. ③ `phase = submitted`면 `prevHash`는 호출자가 준 값이에요(지금 저장값으로 채우지 않음): I2가 옮겨 온 항목에도 뜻을 가져요. ④ TTL은 밀리초 시각이에요(권장 1). ⑤ I3·I4·I6·I21·I26·I27·I28은 `callTx`와 같아요.
- **I43. `wrap()`은 새 제출 길을 만들지 않아요.**
  `wrap(d, { privateStateId }).callTx.c(...args)`의 효과 = `guard.callTx({ compiledContract, contractAddress, privateStateId, circuitId: c, args })`의 효과. 핸들 자신의 `d.callTx.c`(guard 밖 제출)는 부르지 않아요. 여러 호출을 한 거래로 묶는 문맥은 `NotSentError`. 더할 것: `d.era = E`(권장 3).
- **I44. `stored`가 정해진 뒤 `callTx`는 던지지 않아요.** (권장 2, I31-1을 B2까지)
  `settle`이 `stored`를 돌려준 뒤 `callTx`가 하는 일(결과 조립, 사건, 잠금 풀기, 등록 해제)은 결과를 바꾸지 못해요. I30이 정리 단계에 대해 말한 것을 반환값 조립에도 적용해요.
- **I45. `beforeSubmit`은 지속된 `submitting` 뒤, 제출 앞에, 호출마다 많아야 한 번이에요.**
  `beforeSubmit(e)` 사건 ⇒ `J(k).id = e.id ∧ J(k).phase = submitting`(I22의 한 경우). 처리기는 기다려지지 않고 제출을 막거나 미루지 못해요. `callTx` 하나는 노드 `submitTx`를 많아야 한 번 불러요(권장 9).
- **I46. guard 하나의 era는 사는 동안 하나예요.** (권장 5)
  `∀t: eraNow(t) = E`. SDK를 늦게 불러와도 항목에 적는 era와 판정에 쓰는 era가 같아요.

## 못 본 것

- `test/mutants.ts`는 B 묶음(X36–X44) 정의만 읽었고 돌리지 않았어요.
- 실제 midnight-js·인덱서·브라우저로는 아무것도 안 돌렸어요. 재현은 모두 `MemoryJournalStore`와 가짜 체인 위예요.
- `wrap()`에 v8 핸들을 넣었을 때 SDK가 실제로 어디서 던지는지는 코드만 읽었어요.
- `src/journal/file.ts`·`indexeddb.ts`는 읽었고 이번에 새 문제는 못 찾았어요(I33 나, I30, `removed: true` 길 포함).
