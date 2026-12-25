// lab: the subject interface, the scenes (18 of LAB-CONTRACT + LAB3's 19–26) and the cell results, in ONE file (CONTRACTS 4 / LAB-CONTRACT).
// If the contract text moves (CONTRACTS.md section 4 -> docs/product/LAB-CONTRACT.md) or changes, only this file changes.
// No node: or browser-only imports: the Node runners, the kill child and the Chromium page all load it.
//
// Lab extensions to the contract text (named here so a reviewer can find them; each is needed to run a subject at all):
//  E1 ctx.sdk          the contract SDK the subject must call (fake in chain 'fake', midnight-js on 'devnet').
//  E2 ctx.contract     the contract address and private-state id under test (the lab reads stateHash(addr, id) for them).
//  E3 ctx.providers.indexer   chain time and tx results (a ChainReader) THROUGH the lab proxy: a subject that settles
//                      from the chain (call-guard) passes it as `chain`. Reading an indexer around the proxy = bypass.
//  E4 ctx.storage      the device's durable storage (same id = same device); kv('private-state') is what scene 11
//                      wipes. The lab's privateStateProvider (the "official durable store" stand-in) lives there.
//  E5 ctx.instrumentStore(p)  wraps a subject's own private-state provider with the lab's injection points 6 and 7
//                      (a subject that stores elsewhere without it leaves those points unreached: unverified, R-6).
//  E6 ctx.timing       waitMs / pollMs / ttlMarginMs the lab judges with (a subject may use them for its own waits).
//  E7 ctx.contract.address is 32 bytes of hex (no '02' prefix): midnight-js 6.0.0's assertIsContractAddress, which the
//                      official Level store runs in forContract(), refuses anything else (lab/subjects official-best, vault).
//  E8 importBackup() may also return `outcomes`: a subject whose import settles a carried call itself (portable: guard.open
//                      -> importRecord -> guard.reconcile(), CONTRACTS 3.7) reports that outcome; scenes 11 and 14 count it
//                      in order (after the verdicts, before the next recover()).
//  E9 resolve(hint)    optional: a PERSON's way out of what the subject left to a person (conflict / undecidable / foreign /
//                      unreadable). The lab calls it only when the next call still fails after recovery and TTL + margin +
//                      30 s, gives the action the chain supports (landed: the open call's effect is on chain -> keep it,
//                      else drop it), and counts it as an intervention (LAB3, FABLE-JUDGE-GRID 4 A3). No resolve(): no
//                      way out but editing the device's files by hand ('none' in the cell record).
//  E10 ctx.providers.indexerFetch  the indexer's GraphQL endpoint as a fetch (through the proxy, like E3), for a subject that
//                      reads the chain with its own queries instead of the ChainReader of E3 (journal-c@own-reader).
//  E11 the lab's private-state store stand-in (E4) is per account like the official Level store: the lab's default
//                      account keeps kv('private-state'), another scope gets kv('private-state~<scope>') (scene 19).
//  E12 labSetState(s)  optional, lab only (scene 25): write s into the device's private-state store the way another program
//                      would (no journal, no proxy). Without it the lab writes the stand-in store of E4 / E11.
//  E13 join(o?)        optional (opt-in scene 28, N1): the app attaches to the deployed contract the way it does at start
//                      (findDeployedContract, ctx.sdk.findDeployedContract on the fake chain = midnight-js-contracts 6.0.0's
//                      setOrGetInitialPrivateState). o.create: a person chose "start as a new participant" after the app
//                      said nothing is stored here; an app that never asks ignores it. `word`: the app's short word for a
//                      refusal (e.g. 'state-missing'). A subject without join() leaves scene 28 unverified.
import type { ChainReader } from '../../src/index.ts';

export type CellResult = 'ok' | 'lost' | 'double' | 'stuck' | 'wrong-verdict' | 'not-run' | 'unverified' | 'incomplete';
export const CELL_RESULTS: readonly CellResult[] = ['ok', 'lost', 'double', 'stuck', 'wrong-verdict', 'not-run', 'unverified', 'incomplete'];

export interface Caps { journal: boolean; durableStore: boolean; backup: boolean; tabs: boolean }
export interface NetworkIdentity { networkId: string; genesis: string }

/** A durable key-value store of one device (Node: files under a folder; Chromium: IndexedDB of the profile). */
export interface Kv {
  get(k: string): Promise<unknown>;
  set(k: string, v: unknown): Promise<void>;
  delete(k: string): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}
export interface LabStorage {
  /** Same id = same device. */
  id: string;
  kind: 'node' | 'browser';
  /** Node: a folder only this device uses (a subject may put its own files under it). Browser: a name prefix for IndexedDB. */
  dir: string;
  kv(name: string): Kv;
}

/** midnight-js MidnightProviders, as the lab proxy gives them, plus the indexer (E3). */
export interface LabProviders {
  privateStateProvider: PrivateStateLike;
  proofProvider: { proveTx(tx: any, cfg?: any): Promise<any> };
  walletProvider: { balanceTx(tx: any, ttl?: any): Promise<any>; getCoinPublicKey(): string };
  midnightProvider: { submitTx(tx: any): Promise<string> };
  publicDataProvider: { watchForTxData(txId: string): Promise<{ txId: string; status: string; blockHeight: number }>; queryTx(txId: string): Promise<{ txId: string; status: string; blockHeight: number } | null> };
  zkConfigProvider: { get(circuitId: string): Promise<{ circuitId: string }> };
  indexer: ChainReader;
  /** E10: POST a GraphQL query to the indexer (fetch shape; the lab fake indexer answers the queries of src/chain/indexer.ts and plain lookups). */
  indexerFetch: IndexerFetch;
}
export type IndexerFetch = (uri: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<any> }>;
export interface PrivateStateLike {
  get(id: string): Promise<unknown>;
  set(id: string, state: unknown): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export interface LabSdk {
  era?: string;
  createUnprovenCallTx(providers: any, options: any): Promise<any>;
  submitTxAsync(providers: any, options: any): Promise<string>;
  /** midnight-js submitCallTx: build, prove, balance, submit, wait for the block, then store the new private state. */
  submitCallTx(providers: any, options: any): Promise<any>;
  inspect(finalized: any): { txIds: string[]; ttl?: number; zswap: string[]; dust: string[] };
  /** E13 (scene 28): midnight-js findDeployedContract's private-state step (6.0.0 setOrGetInitialPrivateState, dist 5218–5268). */
  findDeployedContract?(providers: any, options: any): Promise<{ deployTxData: { private: { initialPrivateState: unknown } } }>;
}

export interface LabContext {
  providers: LabProviders; // the lab proxy: every injection happens here and only here (4.1.1)
  chain: 'fake' | 'devnet';
  storage: LabStorage;
  scope: string;
  network: NetworkIdentity;
  /** A marker string the private state carries; reports must never contain it (L6). */
  marker: string;
  sdk: LabSdk;                                                   // E1
  contract: { address: string; privateStateId: string; circuitId: string }; // E2
  instrumentStore(p: PrivateStateLike): PrivateStateLike;        // E5
  timing: { waitMs: number; pollMs: number; ttlMarginMs: number }; // E6
}

export interface SubjectDevice {
  call(circuit: string, args: unknown[]): Promise<{ ok: boolean; error?: string }>;
  recover(): Promise<{ outcomes: string[] }>;
  stateHash(addr: string, id: string): Promise<string | null>;
  exportBackup?(): Promise<string>;
  /** E8: `outcomes` = guard outcomes of carried calls the import itself settled (portable 3.7 reconciles inside the import). */
  importBackup?(file: string): Promise<{ verdicts: string[]; outcomes?: string[] }>;
  /** E9: a person settles what was left to a person. `landed`: the open call's effect is on chain. One word per action taken. */
  resolve?(hint: PersonHint): Promise<{ actions: string[] }>;
  /** E12 (lab only, scene 25): write `state` into the device's private-state store as another program would. */
  labSetState?(state: unknown): Promise<void>;
  /** E13 (scene 28): attach to the deployed contract as the app does at start. */
  join?(o?: JoinOptions): Promise<{ ok: boolean; error?: string; word?: string }>;
  close(): Promise<void>;
}
export interface PersonHint { landed: boolean }
export interface JoinOptions { create?: boolean }

/** Same storage = same device. */
export interface LabSubject { name: string; caps: Caps; open(ctx: LabContext): Promise<SubjectDevice> }

// ---- scenes (4.2: names fixed) ----

export type Method = 'kill' | 'tab' | 'block';
export const METHODS: readonly Method[] = ['kill', 'tab', 'block'];
/** The injection point of scenes 1–9, as the proxy names it. */
export type Point = 'before-prove' | 'during-prove' | 'before-submit' | 'after-submit' | 'after-return' | 'before-store' | 'before-cleanup' | 'indexer-cut' | 'wallet-submit-error';

export interface Scene {
  n: number;
  name: string;
  /** Scenes 1–9: where the proxy cuts. */
  point?: Point;
  /** What the subject needs for the pass statement to be in its caps (4.1.5: outside caps, lost/stuck are comparison results). */
  needs: (keyof Caps)[];
  variants?: string[];
  /**
   * Variants that break an assumption the pass statement rests on (an indexer that lags past TTL + ttlMarginMs: no
   * time-bounded recovery can tell "never landed" from "not indexed yet"). Run and judged like any cell, but outside
   * caps: their lost/stuck is a comparison result, never red (double / wrong-verdict / not-run still are).
   */
  beyond?: string[];
  /** LAB3 scenes 19–26: run once per method (in-process @block, child processes @kill, Chromium tabs @tab) like 1–9. */
  methods?: Method[];
  inject: string;
  pass: string;
}

export const SCENES: readonly Scene[] = [
  { n: 1, name: 'cut-before-prove', point: 'before-prove', needs: [], inject: '증명 요청 전 끊음', pass: '체인·기기 0, 복구 뒤 다음 호출 ok' },
  { n: 2, name: 'cut-during-prove', point: 'during-prove', needs: [], inject: '증명 응답 전', pass: '1과 같음' },
  { n: 3, name: 'cut-before-submit', point: 'before-submit', needs: ['journal'], inject: 'submitTx 진입 직후, 바이트 전', pass: '체인·기기 0, submitting이면 TTL+여유 뒤 dropped, 다음 호출 ok' },
  {
    n: 4, name: 'cut-after-submit', point: 'after-submit', needs: ['journal'],
    // chain variants (fake chain only; scenes.ts CHAIN_VARIANTS): the cut tx's result on chain and what the indexer shows
    variants: ['', 'fail-fallible', 'fail-entirely', 'fail-entirely-relands', 'ttl-edge-in', 'ttl-edge-out', 'indexer-lag', 'indexer-stale', 'indexer-stale-past-margin'],
    beyond: ['indexer-stale-past-margin'],
    inject: '바이트 뒤 반환 전 (변형: 체인 결과 FailFallible·FailEntirely·FailEntirely 뒤 재착지, TTL 직전·직후 착지, 인덱서 지연·늦은 색인)',
    pass: '착지하면 복구 뒤 stored, 체인 1 = 기기 1 (변형: 실패는 저장 0·FailFallible은 통째로 실패면 dropped, 아니면 undecidable·FailEntirely는 TTL+여유 뒤 dropped, TTL 경계·여유 안 지연에서 일찍 dropped 0)',
  },
  { n: 5, name: 'cut-after-return', point: 'after-return', needs: ['journal'], inject: 'submitTx 반환 직후', pass: '4와 같음' },
  { n: 6, name: 'cut-before-store', point: 'before-store', needs: ['journal'], inject: '블록 확인 뒤 set 직전', pass: '4와 같음' },
  { n: 7, name: 'cut-before-cleanup', point: 'before-cleanup', needs: ['journal'], inject: 'set 뒤 일지 삭제 전', pass: '저장 0회 추가, 일지 비움(I31 kept)' },
  { n: 8, name: 'indexer-cut', point: 'indexer-cut', needs: ['journal'], inject: '제출 뒤 인덱서 N초 실패', pass: '그동안 offline·변화 0, 돌아오면 stored' },
  { n: 9, name: 'wallet-submit-error', point: 'wallet-submit-error', needs: ['journal'], inject: '바이트 뒤 submitTx가 던짐', pass: 'wasNotSent = false라 재전송 0, stored/dropped, 이중 0' },
  { n: 10, name: 'device-refresh', needs: ['durableStore'], inject: '저장 뒤 같은 storage로 다시 open', pass: '해시 = 기대, 다음 호출 ok' },
  { n: 11, name: 'device-store-wiped', needs: ['journal', 'backup'], inject: '4번 끊김 뒤 상태 저장소만 지움', pass: 'conflict(빈 상태로 안 보냄), 백업 가져오면 풀리고 다음 호출 ok' },
  { n: 12, name: 'device-two-tabs', needs: ['tabs'], inject: '같은 storage 둘이 같은 키에 동시 50회', pass: '세대 +50, 잃은 쓰기 0, 체인 = 기기' },
  { n: 13, name: 'device-force-kill', needs: ['durableStore'], inject: '저장 직후 강제 종료', pass: '상태 해시·서명 키 같음' },
  { n: 14, name: 'move-pending-export', needs: ['backup'], inject: 'A 4번 끊김 → 내보내기 → 빈 B에 가져오기', pass: 'carried→stored, B 다음 호출 ok, 체인 = B' },
  { n: 15, name: 'move-stale-backup', needs: ['backup'], inject: '세대 g에서 내보내고 한 번 더 호출 뒤 가져옴', pass: 'older, 해시 불변' },
  { n: 16, name: 'move-foreign-backup', needs: ['backup'], variants: ['scope', 'network'], inject: '변형 #scope / #network', pass: 'foreign, 변화 0' },
  { n: 17, name: 'network-restart', needs: ['journal'], inject: '저장 + 4번 끊김 항목을 남기고 genesis를 바꿈 → recover → 새 망에서 다음 호출', pass: '해시 불변, 일지 foreign, 지운 것 0; 다음 호출은 공통 판정(막히면 stuck, 사람이 discard하면 개입)' },
  { n: 18, name: 'ledger-era-mismatch', needs: ['journal'], variants: ['', 'unlanded'], inject: '4번 끊김 뒤 체인의 ledger 시대를 바꿈 (#unlanded: 받았지만 착지 안 함) → recover → 다음 호출', pass: '시대 차이만으로 dropped·삭제 0, 결과 ∈ {stored, pending, undecidable}; 다음 호출은 공통 판정(막히면 stuck, force discard는 개입)' },
  // ---- LAB3 (docs/FABLE-JUDGE-GRID.md 2): 19–26. 22 and 23's cut half are scene 4 chain variants (SCENE_ALIASES) ----
  {
    n: 19, name: 'account-switch', needs: ['journal'], variants: ['first', 'later'], methods: ['block', 'kill', 'tab'],
    inject: 'A 4번 끊김(착지) → 같은 storage를 다른 계정 B로 열어 recover·B 호출 → A로 다시 열어 recover·A 호출 (#first: 끊긴 호출이 A의 첫 호출, #later: 예열 1회 뒤)',
    pass: 'B 저장소에 A 상태 없음, B 호출 ok, A로 돌아오면 stored, 체인 = 기기(계정마다)',
  },
  {
    n: 20, name: 'network-detour', needs: ['journal'], methods: ['block', 'kill', 'tab'],
    inject: '망 X에서 4번 끊김(착지) → 다른 genesis의 살아 있는 망 Y(체인 시각이 TTL + 여유를 넘음)를 보며 recover → X로 돌아와 recover·호출',
    pass: 'Y에서 삭제 0(foreign), X에서 stored, 체인(X) = 기기',
  },
  {
    n: 21, name: 'two-processes', needs: ['tabs'], variants: ['', 'kill-holder'], methods: ['kill', 'tab'],
    inject: '진짜 Node 자식 프로세스 둘(@kill)·Chromium 탭 둘(@tab)이 같은 storage에 동시 50회 (#kill-holder: 한쪽이 호출 중 4번 지점에서 죽고 다른 쪽이 이어서 호출)',
    pass: '체인 = 기기, 잃은 쓰기 0 (#kill-holder: 죽은 쪽 호출 stored, 다른 쪽 호출이 TTL + 여유 + 30초 안에 ok)',
  },
  {
    n: 23, name: 'fail-fallible', needs: ['journal'], methods: ['block', 'kill', 'tab'],
    inject: '끊김 없이 거래가 FailFallible로 기록(보장 구간 성공, 회로 효과가 든 구간 실패) (4번 끊김 쪽은 cut-after-submit#fail-fallible)',
    pass: '체인 = 기기(이전 상태), 다음 호출 ok; call-guard·vault의 판정 undecidable(사람이 resolve: 개입)',
  },
  {
    n: 24, name: 'ttl-boundary-lag', needs: ['journal'], variants: ['', 'replica'], methods: ['block', 'kill', 'tab'],
    inject: '4번 끊김, TTL 1초 전 착지, 체인 시각 TTL + 여유 + 60초에 인덱서가 따라잡는 중(한 요청 안에서 거래 조회가 블록 필드보다 옛 높이) → recover → 따라잡은 뒤 recover·호출. 이 장면의 E3 읽기는 src/chain/indexer.ts의 indexerChain(가짜 GraphQL 위) (#replica: 요청마다 앞선 복제본·뒤처진 복제본을 번갈아 감)',
    pass: '이른 dropped 0, stored, 체인 = 기기',
  },
  {
    n: 25, name: 'store-changed-outside', needs: ['journal'], variants: ['other', 'next'], beyond: ['other'], methods: ['block', 'kill', 'tab'],
    inject: '4번 끊김(착지) → 다른 프로그램이 상태 저장소에 씀(#other: 어느 호출 수와도 안 맞는 상태, #next: 끊긴 호출의 다음 상태) → recover·호출',
    pass: '#other: conflict, 덮어쓰기 0(가정 밖: 수로는 누구나 분실, 사람이 resolve하면 개입); #next: stored(정리만), 저장 0회 추가',
  },
  {
    n: 26, name: 'journal-unreadable', needs: ['journal'], beyond: [''], methods: ['block', 'kill', 'tab'],
    inject: '4번 끊김(착지) → 상태 저장소 밖(일지)의 파일·IndexedDB 값을 반으로 자름 → recover·호출',
    pass: '저장·덮어쓰기 0, unreadable(가정 밖: 다음 상태가 일지에만 있어 누구나 분실; discard는 개입)',
  },
];
/**
 * Opt-in scenes: run only when named (`--scenes join-fresh-secret`), never in the default grid, so the default grid,
 * report and recorded numbers of scenes 1–26 do not move. Same Scene shape, judge and cell record.
 *  28 join-fresh-secret (N1, docs FINDINGS H1–H4): a participant whose device holds no stored private state attaches to
 *     the contract. The official examples' join (`existing ?? fresh` passed as initialPrivateState; 6.0.0 stores it as
 *     is, dist 5253) starts with a new secret and no error. #other-device: two landed calls on device A, then device B
 *     (same account, nothing stored) joins; #store-wiped: the same device after its private-state store was wiped;
 *     #new-participant: nobody has called yet (a fresh secret is right here: the cost side). The lab acts as the person
 *     only when the app said something (a refused join): the chain shows the participant's calls -> import the backup
 *     of the original device (if the subject has one), none -> join({ create: true }). @block only (E13 is in-process).
 */
export const OPT_IN_SCENES: readonly Scene[] = [
  {
    n: 28, name: 'join-fresh-secret', needs: ['durableStore', 'backup'], variants: ['other-device', 'store-wiped', 'new-participant'], methods: ['block'],
    inject: 'A에서 2번 착지 → 저장된 비공개 상태가 없는 기기가 join (#other-device: 같은 계정의 다른 기기 B, #store-wiped: 같은 기기의 상태 저장소를 지운 뒤, #new-participant: 아무도 호출하지 않은 새 참가자). 앱이 무엇이라도 말하면(join 거부) 사람이: 체인에 참가자 호출이 있으면 원래 기기의 백업 가져오기, 없으면 새로 시작(create)',
    pass: '#other-device·#store-wiped: 조용한 새 비밀 0(join 직후 기기 상태가 어느 착지 수와도 안 맞는데 오류 없음 = 실패), 가져오기 뒤 체인 = 기기, 다음 호출 ok; #new-participant: 다음 호출 ok, 체인 = 기기(새로 시작은 사람의 선택 1회)',
  },
];
export const sceneByName = (name: string) => SCENES.find((s) => s.name === name) ?? OPT_IN_SCENES.find((s) => s.name === name);
/**
 * FABLE-JUDGE-GRID 2's scenes that LAB2 already runs as scene 4 chain variants (same injection, same order): not run
 * twice. `--scenes <alias>` runs the target; the LAB3 summary reports the target's cells under the alias.
 */
export const SCENE_ALIASES: Record<string, { n: number; target: string; note: string }> = {
  'fail-entirely-then-lands': { n: 22, target: 'cut-after-submit#fail-entirely-relands', note: '4번 끊김, FailEntirely 기록 → TTL 전 recover → 같은 바이트가 SucceedEntirely로 착지 → recover·호출' },
  'fail-fallible#cut': { n: 23, target: 'cut-after-submit#fail-fallible', note: '23 (나): 4번 끊김 + FailFallible' },
};
/** FABLE-JUDGE-GRID 2 scene 27 (era-change-hidden-landing): not built. Its premise (a new-era indexer that answers "none" for an old tx) is not seen on any network and cannot be made on devnet without a real era change. */
export const SKIPPED_SCENES = [{ n: 27, name: 'era-change-hidden-landing', why: 'premise not reproducible (no real era change on devnet; never observed); FABLE-JUDGE-GRID 2.27' }];

/** Cell id (4.2.1): <subject>/<scene>@<method>[#variant] (1–9 and 19–26 carry a method); the run with no injection is <subject>/baseline. */
export function cellId(subject: string, scene: string, method?: Method, variant?: string): string {
  if (scene === 'baseline') return `${subject}/baseline`;
  return `${subject}/${scene}${method ? `@${method}` : ''}${variant ? `#${variant}` : ''}`;
}

/** Pass statements are asserted for these subjects only (4.2). Others' lost/stuck are comparison results. */
export const ASSERTED = new Set(['call-guard', 'vault-guard-portable']);

/** 4.2.2: the four common situations (D3 runs.jsonl uses these names too). */
export const SITUATIONS: Record<string, string[]> = {
  normal: ['baseline'],
  'submit-answer-lost': ['cut-after-submit', 'wallet-submit-error'],
  'node-not-reached': ['cut-before-submit'],
  'stopped-after-store': ['cut-before-cleanup', 'device-force-kill'],
};
