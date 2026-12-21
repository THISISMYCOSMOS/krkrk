// lab: the subject interface, the 18 scenes and the cell results, in ONE file (CONTRACTS 4 / LAB-CONTRACT).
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
}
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
  close(): Promise<void>;
}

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
    pass: '착지하면 복구 뒤 stored, 체인 1 = 기기 1 (변형: 실패는 저장 0·FailFallible undecidable·FailEntirely는 TTL+여유 뒤 dropped, TTL 경계·여유 안 지연에서 일찍 dropped 0)',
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
  { n: 17, name: 'network-restart', needs: ['journal'], inject: '저장 + 4번 끊김 항목을 남기고 genesis를 바꿈', pass: '해시 불변, 일지 foreign, 지운 것 0' },
  { n: 18, name: 'ledger-era-mismatch', needs: ['journal'], variants: ['', 'unlanded'], inject: '4번 끊김 뒤 체인의 ledger 시대를 바꿈 (#unlanded: 받았지만 착지 안 함)', pass: '시대 차이만으로 dropped·삭제 0, 결과 ∈ {stored, pending, undecidable}' },
];
export const sceneByName = (name: string) => SCENES.find((s) => s.name === name);

/** Cell id (4.2.1): <subject>/<scene>@<method>[#variant]; the run with no injection is <subject>/baseline. */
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
