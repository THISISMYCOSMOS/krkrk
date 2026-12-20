// M6 Lace test page. call-guard's browser entry (the packed package, see build.ts) + Lace through the DApp Connector
// API v4 (window.midnight[<uuid>], rdns io.lace.wallet), wired with the official midnight-js 6 connector providers
// (@midnightntwrk/midnight-js-dapp-connector-proof-provider). Contract: test/rolling/rolling.compact (owner-only
// rolling commitment, private state { sk, seq }). Private state and the call-guard journal live in this origin's
// IndexedDB; Web Locks between tabs. Every mark is written to localStorage at once, so a closed tab leaves its marks.
// No code edits are needed on the user's side: the network and the service URIs come from the wallet
// (getConfiguration), proving goes through the wallet (getProvingProvider) when it has it, else proverServerUri.
// ?wallet=any accepts a wallet that is not Lace (used only by the connector-shaped stub of pretest.ts: NOT a Lace test).
import { createCallGuard, IndexedDbJournalStore, PendingCallError, CallNotStoredError } from '@call-guard/browser';
import { dappConnectorWalletProviders, dappConnectorProofProvider, dappConnectorNetwork } from '@midnightntwrk/midnight-js-dapp-connector-proof-provider';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { ZKConfigProvider, createProverKey, createVerifierKey, createZKIR } from '@midnightntwrk/midnight-js-types';
import { deployContract } from '@midnightntwrk/midnight-js-contracts';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import { CostModel } from '@midnightntwrk/midnight-js-protocol/v9';
import * as R from './contract/rolling/contract/index.js';
import { browserBundle } from '../../support/browser.ts';
import { idbPrivateStateProvider } from '../browser-devnet/idb-private-state.ts';

const BUILD: Record<string, any> = await fetch('/build-info.json').then((r) => r.json(), () => ({})); // written by build.ts
const PSID = 'rolling';
const JOURNAL_PASS = 'Lace-M6-Journal-Pass#2026!'; // test only: README S5 says where a real DApp gets it
const LACE_RDNS = 'io.lace.wallet';
const q = new URLSearchParams(location.search);
const TAB = crypto.randomUUID().slice(0, 8);
const $ = (id: string) => document.getElementById(id)!;
const msg1 = (e: any) => String(e?.reason ?? e?.message ?? e).split('\n')[0];
const short = (e: unknown) => { const parts: string[] = []; for (let x: any = e, i = 0; x && i < 4; x = x.cause, i++) parts.push((x.code ? `[${x.code}] ` : '') + msg1(x).slice(0, 220)); return parts.join(' <- ').slice(0, 600); };
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const json = (v: unknown) => JSON.stringify(v, (_k, x) => (typeof x === 'bigint' ? String(x) : x instanceof Uint8Array ? toHex(x) : x));

// ---------- persistent log (localStorage: synchronous, survives the tab) ----------
type Mark = { at: number; tab: string; kind: string; call?: string; case?: string; [k: string]: unknown };
// One localStorage key per mark: two tabs appending to one array would lose each other's marks.
const LOG_PREFIX = 'cg-lace-log:';
let markSeq = 0;
const readLog = (): Mark[] => {
  const all: Mark[] = [];
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith(LOG_PREFIX)) try { all.push(JSON.parse(localStorage.getItem(k)!)); } catch { /* skip */ } }
  return all.sort((a, b) => a.at - b.at || String(a.tab).localeCompare(String(b.tab)) || (a.n as number) - (b.n as number));
};
const walletErrors = new Map<string, string>(); // call id -> connector error code seen by the balanceTx wrapper
function mark(kind: string, extra: Record<string, unknown> = {}) {
  const m: Mark = { at: Date.now(), tab: TAB, n: ++markSeq, kind, case: currentCase(), ...extra };
  localStorage.setItem(`${LOG_PREFIX}${String(m.at).padStart(15, '0')}:${TAB}:${m.n}`, json(m));
  console.log('[page]', json(m)); // the pretest driver reads these lines
  renderLog();
  return m;
}
const currentCase = () => (document.getElementById('case') as HTMLSelectElement | null)?.value ?? 'normal';

// ---------- UI helpers ----------
function status(text: string, tone: 'ok' | 'warn' | 'bad' | '' = '') { const s = $('status'); s.textContent = text; s.className = tone; }
function banner(text: string, tone: 'ok' | 'warn' | 'bad' | '' = '') { const b = $('banner'); b.textContent = text; b.className = text ? 'show ' + tone : ''; }
function busy(on: boolean) { for (const b of document.querySelectorAll<HTMLButtonElement>('button.act')) b.disabled = on || (!api && b.id !== 'connect'); }

// ---------- zk artifacts served next to the page (/zk = compiled rolling.compact) ----------
class FetchZkConfigProvider extends ZKConfigProvider<string> {
  constructor(private base: string) { super(); }
  private async get_(p: string) { const r = await fetch(`${this.base}/${p}`); if (!r.ok) throw new Error(`zk fetch ${p}: ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }
  async getZKIR(c: string) { return createZKIR(await this.get_(`zkir/${c}.bzkir`)); }
  async getProverKey(c: string) { return createProverKey(await this.get_(`keys/${c}.prover`)); }
  async getVerifierKey(c: string) { return createVerifierKey(await this.get_(`keys/${c}.verifier`)); }
  async getArtifactRuntimeVersion() { return (await (await fetch(`${this.base}/compiler/contract-info.json`)).json())['runtime-version']; }
}
const witnesses = {
  secretKey: ({ privateState: p }: any) => [p, p.sk],
  currentSeq: ({ privateState: p }: any) => [p, p.seq],
  rolled: ({ privateState: p }: any) => [{ ...p, seq: p.seq + 1n }, []],
};
const compiled = CompiledContract.make('Rolling', R.Contract).pipe(CompiledContract.withWitnesses(witnesses as any), CompiledContract.withCompiledFileAssets('/zk')) as any;

// ---------- state ----------
let api: any = null, walletInfo: any = null, providers: any = null, guard: any = null, coinKey = '', networkId = '', provingPath = '', config: any = null;
let callSeq = 0, activeCall = '';
const addrKey = () => `cg-lace-addr:${networkId}:${coinKey}`;
const addr = () => localStorage.getItem(addrKey()) ?? '';

function pickWallet() {
  const all = Object.entries((window as any).midnight ?? {}).filter(([, w]: any) => w && typeof w.connect === 'function' && w.apiVersion);
  const lace = all.filter(([, w]: any) => w.rdns === LACE_RDNS);
  if (lace.length) return lace[lace.length - 1];
  if (q.get('wallet') === 'any' && all.length) return all[0];
  return null;
}

async function connect() {
  busy(true); status('지갑 찾는 중…');
  try {
    let found = pickWallet();
    for (let i = 0; !found && i < 20; i++) { await new Promise((r) => setTimeout(r, 250)); found = pickWallet(); } // extensions inject late
    if (!found) throw new Error('Lace를 못 찾았어요. Chrome에 Lace가 설치·잠금 해제됐는지, 이 페이지를 http://localhost 로 열었는지 확인하세요');
    const [uuid, w]: any = found;
    walletInfo = { uuid, rdns: w.rdns, name: String(w.name), apiVersion: w.apiVersion, isLace: w.rdns === LACE_RDNS };
    const wantNet = q.get('net') ?? 'preview';
    mark('connect-start', { wallet: walletInfo, wantNet });
    api = await w.connect(wantNet);
    config = await api.getConfiguration();
    const net = await dappConnectorNetwork(api);
    networkId = net.networkId;
    if (networkId !== wantNet) throw new Error(`지갑 네트워크가 ${networkId}예요. Lace 설정에서 ${wantNet}으로 바꾸세요`);
    const zk = new FetchZkConfigProvider(location.origin + '/zk');
    const { walletProvider, midnightProvider } = await dappConnectorWalletProviders(api);
    coinKey = walletProvider.getCoinPublicKey() as unknown as string;
    // Timing marks around the wallet: hand-off (balance asked = approval window opens), approved (balance returned),
    // submit call / submit return. The connector takes no TTL; the wallet picks the expiry (midnight-js docs).
    const wp = new Proxy(walletProvider, { get(t: any, k) { const v = t[k]; if (k !== 'balanceTx') return typeof v === 'function' ? v.bind(t) : v;
      return async (...a: unknown[]) => {
        mark('handoff', { call: activeCall });
        if (currentCase() === 'abandon') banner('승인 창이 열렸어요. 승인·거절하지 말고 이 탭을 지금 닫으세요 (승인 창은 그대로 둠)', 'warn');
        try { const r = await v.apply(t, a); mark('approved', { call: activeCall });
          if (currentCase() === 'tabclose') banner('승인됨 — 지금 이 탭을 닫으세요 (Ctrl+W)', 'warn');
          return r; }
        catch (e) { const code = (e as any)?.code; if (activeCall && code) walletErrors.set(activeCall, String(code)); mark('wallet-error', { call: activeCall, code, error: short(e) }); throw e; }
      }; } });
    const mp = new Proxy(midnightProvider, { get(t: any, k) { const v = t[k]; if (k !== 'submitTx') return typeof v === 'function' ? v.bind(t) : v;
      return async (...a: unknown[]) => { mark('submit-call', { call: activeCall }); const id = await v.apply(t, a); mark('submit-return', { call: activeCall, txId: String(id) }); return id; }; } });
    let proofProvider: any;
    if (typeof api.getProvingProvider === 'function' && q.get('prover') !== 'http') {
      try { // 6.0.0 signature: (api, zkConfigProvider, costModel); the unreleased main branch takes { v9?, v10? } instead.
      proofProvider = await dappConnectorProofProvider(api, zk, CostModel.initialCostModel() as any); provingPath = 'wallet getProvingProvider'; }
      catch (e) { mark('proving-provider-error', { error: short(e) }); }
    }
    if (!proofProvider) { const u = config.proverServerUri ?? 'http://localhost:6300'; proofProvider = httpClientProofProvider(u, zk); provingPath = `proof server ${u}`; }
    providers = {
      privateStateProvider: idbPrivateStateProvider('cg-lace-ps'),
      publicDataProvider: indexerPublicDataProvider(net.indexer.queryURL, net.indexer.subscriptionURL),
      zkConfigProvider: zk, proofProvider, walletProvider: wp, midnightProvider: mp,
      config: { networkId, ttlSeconds: 600 }, // required by midnight-js 6; the connector does not forward a TTL (the wallet picks it)
    };
    guard = createCallGuard(providers, {
      journal: new IndexedDbJournalStore('cg-lace-journal', JOURNAL_PASS), indexerUri: net.indexer.queryURL, scope: coinKey,
      onEvent: (e: any) => {
        if (e.kind === 'journal') mark('journal', { call: activeCall, entry: e.entry.id.slice(0, 8) });
        else if (e.kind === 'submitted') mark('submitted', { call: activeCall, txId: e.entry.txIds?.[0] });
        else if (e.kind === 'settled') mark('settled', { call: activeCall, outcome: e.outcome, detail: e.detail, ms: Math.round(e.ms), windowMs: e.windowMs && Math.round(e.windowMs) });
      },
    });
    localStorage.setItem('cg-lace-connected', '1');
    mark('connected', { wallet: walletInfo, networkId, config, provingPath, coinKey, build: BUILD });
    $('wallet').textContent = `${walletInfo.name} (${walletInfo.rdns}, API ${walletInfo.apiVersion}) · ${networkId} · 증명: ${provingPath}`;
    $('notlace').style.display = walletInfo.isLace ? 'none' : 'block';
    status('연결됨. 남은 일지를 정리하는 중…', 'ok');
    await reconcile();
  } catch (e) { mark('connect-error', { error: short(e) }); status('연결 실패: ' + short(e), 'bad'); api = null; }
  finally { busy(false); await refresh(); }
}

async function deploy() {
  busy(true); status('배포 중… Lace 승인 창에서 승인하세요'); activeCall = 'deploy';
  try {
    const sk = crypto.getRandomValues(new Uint8Array(32));
    const d = await deployContract(providers, { compiledContract: compiled, privateStateId: PSID, initialPrivateState: { sk, seq: 0n } } as any);
    const a = d.deployTxData.public.contractAddress; localStorage.setItem(addrKey(), a);
    mark('deployed', { address: a }); status('배포됨: ' + a, 'ok');
  } catch (e) { mark('deploy-error', { error: short(e) }); status('배포 실패: ' + short(e), 'bad'); }
  finally { activeCall = ''; busy(false); await refresh(); }
}

async function call(trigger = 'button') {
  if (!addr()) { status('먼저 계약을 배포하세요', 'warn'); return; }
  const id = `${TAB}-${++callSeq}`; activeCall = id; busy(true); banner('');
  mark('click', { call: id, trigger }); status('호출 중… Lace 승인 창에서 ' + (currentCase() === 'reject' ? '거절하세요' : '승인하세요'));
  try {
    const r = await guard.callTx({ compiledContract: compiled, contractAddress: addr(), circuitId: 'use', privateStateId: PSID });
    mark('saved', { call: id, outcome: 'stored', txId: r.txId, status: r.status, blockHeight: r.blockHeight });
    status(`저장됨 (stored) · 블록 ${r.blockHeight}`, 'ok'); banner('');
  } catch (e) {
    // midnight-js wraps a wallet rejection in ProviderFailedError without the connector's code; the wrapper above kept it.
    const outcome = e instanceof PendingCallError ? 'busy' : e instanceof CallNotStoredError ? e.outcome : walletErrors.has(id) ? 'wallet-' + walletErrors.get(id) : 'error';
    mark('call-end', { call: id, outcome, error: short(e) });
    status(`저장 안 됨: ${outcome} — ${short(e)}`, outcome === 'busy' ? 'warn' : 'bad'); banner('');
  } finally { activeCall = ''; busy(false); await refresh(); }
}

async function reconcile() {
  if (!guard) return;
  const t = Date.now();
  try {
    const r = await guard.reconcile();
    mark('reconcile', { ms: Date.now() - t, results: r.map((x: any) => ({ outcome: x.outcome, detail: x.detail, circuit: x.entry?.circuitId, phase: x.entry?.phase, txIds: x.entry?.txIds })) });
    if (r.length) status('정리 결과: ' + r.map((x: any) => x.outcome).join(', '), r.every((x: any) => x.outcome === 'stored' || x.outcome === 'dropped') ? 'ok' : 'warn');
    else status('남은 일지 없음', 'ok');
  } catch (e) { mark('reconcile-error', { error: short(e) }); status('정리 실패: ' + short(e), 'bad'); }
  await refresh();
}

async function snapshot() {
  const s: any = { at: Date.now(), address: addr() || null };
  if (!guard) return s;
  try { const p = await guard.pending(); s.journal = p.entries.map((e: any) => ({ id: e.id.slice(0, 8), circuit: e.circuitId, phase: e.phase, txIds: e.txIds, ttl: e.ttl, scope: e.scope ? String(e.scope).slice(0, 16) + '…' : undefined })); s.unreadable = p.unreadable?.length ?? 0; } catch (e) { s.journalError = short(e); }
  if (s.address) {
    try { const ps = await providers.privateStateProvider.forContract(s.address).get(PSID); s.localSeq = ps ? String(ps.seq) : null; } catch (e) { s.localError = short(e); }
    try { const l: any = R.ledger((await providers.publicDataProvider.queryContractState(s.address)).contractState.deserialize({ v9: ContractState }).data); s.chainUses = String(l.uses); } catch (e) { s.chainError = short(e); }
    s.match = s.localSeq != null && s.chainUses != null ? s.localSeq === s.chainUses : null;
  }
  return s;
}
async function refresh() {
  const s = await snapshot();
  $('addr').textContent = s.address ?? '(없음 — 배포 필요)';
  $('journal').textContent = s.journal ? (s.journal.length ? s.journal.map((e: any) => `${e.circuit} · ${e.phase}${e.ttl ? ' · TTL ' + e.ttl : ''}`).join('\n') : '비어 있음') : '-';
  $('chain').textContent = s.chainUses ?? '-'; $('local').textContent = s.localSeq ?? '-';
  const m = $('match'); m.textContent = s.match == null ? '-' : s.match ? '같음 ✓' : '다름 ✗'; m.className = s.match == null ? '' : s.match ? 'ok' : 'bad';
  if (guard) console.log('[page] snapshot ' + json(s));
  return s;
}

// ---------- calls table (from the persistent log; marks of closed tabs included) ----------
function calls() {
  const by = new Map<string, any>();
  for (const m of readLog()) {
    if (!m.call || m.call === 'deploy') continue;
    const c = by.get(m.call) ?? { call: m.call, case: m.case, marks: {} as Record<string, number> }; by.set(m.call, c);
    if (!(m.kind in c.marks)) c.marks[m.kind] = m.at;
    if (m.kind === 'saved' || m.kind === 'call-end') { c.outcome = m.outcome; c.error = m.error; }
    if (m.kind === 'settled') c.settled = m.outcome;
  }
  for (const c of by.values()) {
    const k = c.marks; const d = (a: string, b: string) => (k[a] && k[b] ? k[b] - k[a] : undefined);
    c.approvedToSaved = d('approved', 'saved'); c.handoffToApproved = d('handoff', 'approved'); c.approvedToSubmitReturn = d('approved', 'submit-return'); c.submitReturnToSaved = d('submit-return', 'saved');
    if (!c.outcome) c.outcome = k.approved ? '(탭 닫힘: 승인 뒤)' : k.handoff ? '(탭 닫힘: 승인 전)' : '(끝 안 남)';
  }
  return [...by.values()];
}
const sec = (ms?: number) => (ms === undefined ? '' : (ms / 1000).toFixed(1) + 's');
function renderLog() {
  const t = document.getElementById('calls'); if (!t) return;
  t.innerHTML = '<tr><th>호출</th><th>사례</th><th>결과</th><th>넘김→승인</th><th>승인→제출 반환</th><th>제출 반환→저장</th><th>승인→저장</th></tr>';
  for (const c of calls()) {
    const tr = document.createElement('tr');
    for (const v of [c.call, c.case, c.outcome, sec(c.handoffToApproved), sec(c.approvedToSubmitReturn), sec(c.submitReturnToSaved), sec(c.approvedToSaved)]) { const td = document.createElement('td'); td.textContent = String(v ?? ''); tr.append(td); }
    t.append(tr);
  }
  const rec = readLog().filter((m) => m.kind === 'reconcile' && (m.results as any[])?.length);
  $('recs').textContent = rec.map((m) => `${new Date(m.at).toLocaleTimeString()} 정리: ${(m.results as any[]).map((r) => `${r.circuit}/${r.phase} → ${r.outcome}`).join(', ')}`).join('\n') || '-';
}

async function exportLog() {
  const s = await snapshot();
  // call-guard-support/1 (support/schema.ts), the same schema `doctor --bundle` writes. Page-only data goes under `extra`.
  const p: any = guard ? await guard.pending().catch(() => ({ entries: [], unreadable: [] })) : { entries: [], unreadable: [] };
  const { localSeq: _seq, ...snap } = s; // private-state content (even a counter) stays out of the file
  const out = await browserBundle({ g: window, callGuardVersion: String(BUILD.callGuardVersion ?? '?'), build: BUILD.packageSha256 ? `sha256 ${BUILD.packageSha256} git ${BUILD.gitCommit ?? '?'}` : undefined,
    networkId, indexer: config?.indexerUri ?? null, entries: p.entries ?? [], unreadable: p.unreadable ?? [], secrets: [JOURNAL_PASS],
    extra: { wallet: walletInfo, config, provingPath, coinKey, snapshot: snap, calls: calls(), log: readLog(), buildInfo: BUILD } });
  const blob = new Blob([json(out)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `lace-${new Date().toISOString().slice(0, 10)}.json`; a.click();
  mark('exported', { calls: (out.extra as any)?.calls?.length ?? 0 });
}
function clearLog() { if (confirm('기록을 지울까요? (일지·비공개 상태·계약 주소는 그대로)')) { for (const k of Object.keys(localStorage)) if (k.startsWith(LOG_PREFIX)) localStorage.removeItem(k); renderLog(); } }

// Two-tab case: one click fires call() in every open tab of this page at the same moment.
const bc = new BroadcastChannel('cg-lace');
bc.onmessage = (ev) => { if (ev.data?.type === 'call-all' && api) { (document.getElementById('case') as HTMLSelectElement).value = 'twotab'; void call('broadcast'); } };
function callAll() { (document.getElementById('case') as HTMLSelectElement).value = 'twotab'; bc.postMessage({ type: 'call-all' }); void call('broadcast-origin'); }

$('connect').onclick = () => void connect();
$('deploy').onclick = () => void deploy();
$('call').onclick = () => void call();
$('callall').onclick = () => callAll();
$('reconcile').onclick = () => void reconcile();
$('refresh').onclick = () => void refresh();
$('export').onclick = () => void exportLog();
$('clear').onclick = () => clearLog();
$('build').textContent = `call-guard ${BUILD.callGuardVersion ?? '?'} · 꾸러미 sha256 ${String(BUILD.packageSha256 ?? '?').slice(0, 16)}… · 소스 ${BUILD.gitCommit ?? '?'}${BUILD.gitDirty ? ' (수정됨)' : ''}`;
(window as any).cgLace = { connect, deploy, call, callAll, reconcile, refresh, snapshot, calls, readLog, exportLog };
renderLog(); busy(false); for (const id of ['export', 'clear']) ($(id) as HTMLButtonElement).disabled = false;
mark('page-open', { url: location.pathname + location.search });
status('준비됨. "Lace 연결"을 누르세요');
$('status').dataset.ready = '1';
// A reopened tab reconnects and reconciles by itself once this origin has connected (Lace remembers the approval).
if (q.get('autoconnect') === '1' || localStorage.getItem('cg-lace-connected') === '1') void connect();
