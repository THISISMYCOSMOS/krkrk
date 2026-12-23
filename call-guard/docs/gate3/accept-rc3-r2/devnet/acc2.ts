// ACCEPT round 2 devnet driver (wrote none of the fixes). One process = one page. cwd = a device directory.
//   acc2.ts <guard|start> <mode> <now|settled|obey> | acc2.ts <guard|start> recover | acc2.ts guard deploy
// mode = what the wallet's submitTx does on press 1:
//   race      bytes on their way, "Rejected" after 300 ms          (refused while in the mempool)
//   landed    bytes in a finalized block, then "Rejected"          (refused after inclusion)
//   refuse    nothing sent, "Rejected"                             (genuine refusal)
//   normal
//   lace-wrap bytes on their way; after 800 ms the promise dies with RemoteApiShutdownError (no type, no code); an app-side
//             wrapper hands the same bytes over once more -> { type:'DAppConnectorAPIError', code:'Rejected' } "Wallet is locked..."
//   lace-own  the same without a wrapper: only call-guard itself may hand the bytes over again (wallet locked until the person unlocks)
//   hang      bytes on their way, the promise never answers (Lace, node connection lost after the send)
//   cut       SIGKILL before a byte leaves;  recover with RMODE=hang: the wallet relays the resend but never answers
// when the person presses again: now = as soon as told; settled = after the built-in watch / reconcile() settled it; obey = only if told to
import path from 'node:path'; import fs from 'node:fs'; import WebSocket from 'ws'; import { Level } from 'level';
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider';
import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { createMidnightProviders } from '@midnightntwrk/midnight-js-utils';
import { deployContract } from '@midnightntwrk/midnight-js-contracts';
import { LedgerTransaction } from '@midnightntwrk/midnight-js-types';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import * as T from './tally/managed/contract/index.js';
import { createCallGuard, FileJournalStore, nodeLiveness, wasNotSent, wasRefused } from '@proof-kit/call-guard';
import { memoryLocks } from '@proof-kit/call-guard/vault';
import { startCallGuard } from '@proof-kit/call-guard/start';
(globalThis as any).WebSocket ??= WebSocket;
const HERE = path.dirname(new URL(import.meta.url).pathname), ZK = path.join(HERE, 'tally/managed'), IDX = process.env.IDX ?? 'http://localhost:18088/api/v4/graphql', t0 = performance.now();
const sec = () => (performance.now() - t0) / 1000; const log = (...a: unknown[]) => console.log(sec().toFixed(1).padStart(6) + 's', ...a); const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const [route, mode, when = 'now'] = process.argv.slice(2); const W1 = process.env.W1 ?? 'http://127.0.0.1:7831', W2 = process.env.W2 ?? W1, ADDR = process.env.ADDR_FILE ?? path.join(HERE, 'tally-addr.txt'), HANG_S = Number(process.env.HANG_S ?? 200);
let payer = W1; let press = 0, locked = false, handed = 0, balancedAt = 0; const nodeIds = new Set<string>(); const inflight: Promise<unknown>[] = []; let firstVisible: number | null = null;
const call = async (p: string, b?: unknown, base = payer) => { const r = await fetch(base + p, { method: b ? 'POST' : 'GET', body: b ? JSON.stringify(b) : undefined }); const j: any = await r.json(); if (!r.ok) throw new Error('wallet: ' + j.error); return j; };
const apiErr = (reason: string) => Object.assign(new Error(reason), { type: 'DAppConnectorAPIError', code: 'Rejected', reason });
const lockedErr = () => apiErr('Wallet is locked. Please unlock the wallet first.');
const shutdown = () => Object.assign(new Error('Remote API was shut down'), { name: 'RemoteApiShutdownError' });
const k = await call('/keys', undefined, W1);
const booked: any[] = []; const sentHex = new Set<string>();
const relay = (tx: any) => { handed++; sentHex.add(Buffer.from(tx.serialize()).toString('hex')); const p = call('/submit', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') }).then((r) => { nodeIds.add(r.txId); log('  WALLET: in a finalized block', r.txId.slice(0, 12)); return r.txId; }); inflight.push(p.catch((e) => log('  WALLET relay failed', String(e.message).slice(0, 160)))); return p; };
const once = async (tx: any): Promise<string> => { // one hand-over by the (stand-in) wallet
  if (locked) { log('  WALLET answers Rejected: locked'); throw lockedErr(); }
  const m = process.env.RMODE ? process.env.RMODE : (press === 1 ? mode : 'normal'); const first = handed === 0;
  if (m === 'cut') { log('CUT before a byte left'); process.kill(process.pid, 'SIGKILL'); await sleep(1e9); }
  if (m === 'locked') { log('  WALLET answers Rejected: locked (as after every restart of Lace)'); throw lockedErr(); }
  if (m === 'refuse') { log('  WALLET answers Rejected, nothing sent'); throw apiErr('User rejected the transaction'); }
  if (m === 'late') { const LATE = Number(process.env.LATE_MS ?? 33000); inflight.push(sleep(LATE).then(() => { log('  WALLET hands the refused bytes over only now'); return relay(tx); }).catch(() => {})); log('  WALLET answers Rejected, will relay later'); throw apiErr('User rejected the transaction'); }
  const p = relay(tx); if (m === 'normal' || (m.startsWith('lace') && !first)) return p;
  p.catch(() => {});
  if (m === 'cut-sent') { await sleep(800); log('CUT, bytes on their way'); process.kill(process.pid, 'SIGKILL'); await sleep(1e9); }
  if (m === 'race') { await sleep(300); log('  WALLET answers Rejected, bytes on their way'); throw apiErr('User rejected the transaction'); }
  if (m === 'late') { /* unreachable: handled above */ }
  if (m === 'landed') { await p; log('  WALLET answers Rejected, bytes already in a block'); throw apiErr('User rejected the transaction'); }
  if (m.startsWith('lace')) { await sleep(800); locked = true; log('  WALLET promise dies: RemoteApiShutdownError'); throw shutdown(); }
  if (m === 'hang') { log('  WALLET will never answer'); return new Promise(() => {}); }
  throw new Error('mode? ' + m); };
const wallet: any = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc,
  balanceTx: async (tx: any, ttl?: Date) => { if (locked) throw lockedErr(); const j = await call('/balance', { era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex'), ttl: ttl?.toISOString() }); balancedAt = sec(); log('  WALLET balanced'); booked.push({ base: payer, era: j.era, hex: j.hex }); return LedgerTransaction.fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); },
  submitTx: async (tx: any) => { if (mode !== 'lace-wrap') return once(tx); try { return await once(tx); } catch (e: any) { if (e.code === 'Rejected') throw e; log('  APP WRAPPER: tries the same bytes again after', e.name); return once(tx); } } };
const witnesses = { bump: ({ privateState }: any) => [{ count: privateState.count + 1n }, privateState.count + 1n] as any };
const compiledContract: any = (CompiledContract.make('Tally', T.Contract as any) as any).pipe((CompiledContract as any).withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(ZK));
const zk = new NodeZkConfigProvider(ZK); const pdp = indexerPublicDataProvider(IDX, IDX.replace('http', 'ws') + '/ws');
const mk = (ps: any): any => createMidnightProviders({ privateStateProvider: ps, publicDataProvider: pdp, zkConfigProvider: zk, proofProvider: httpClientProofProvider('http://localhost:6300', zk as any), walletProvider: wallet, midnightProvider: wallet, config: { networkId: 'undeployed', ttlSeconds: 600 } } as any);
if (mode === 'deploy') { const ps = levelPrivateStateProvider({ privateStateStoreName: 'ps', signingKeyStoreName: 'ps-signing-keys', privateStoragePasswordProvider: () => 'Device-Local-Pass#2026!', accountId: k.coin } as any); const d: any = await deployContract(mk(ps), { compiledContract, privateStateId: 'tally', initialPrivateState: { count: 0n } } as any); fs.writeFileSync(ADDR, d.deployTxData.public.contractAddress); log('deployed', fs.readFileSync(ADDR, 'utf8')); process.exit(0); }
const contractAddress = fs.readFileSync(ADDR, 'utf8').trim(), spec = { contractAddress, privateStateId: 'tally', compiledContract };
const ledger = async () => { const l = (T as any).ledger((await pdp.queryContractState(contractAddress) as any).contractState.deserialize({ v9: ContractState }).data); return { total: Number(l.total), calls: Number(l.calls) }; };
// --- the two ways in: go(n) presses, settle() asks the chain, view = what the person is told
type Out = { ok: boolean; name: string; sendAgain: boolean; outcome?: string }; let guard: any; let device: () => Promise<number>; let doPress: () => Promise<Out>; let settle: () => Promise<any[]>; let stop = () => {}; const told: string[] = []; const evs: string[] = [];
const journal = new FileJournalStore(path.join(process.cwd(), 'journal'), 'Device-Journal-Pass#2026!');
const tellR = (rs: any[]) => rs.map((r) => `${r.outcome}/${r.advice?.code ?? r.reason ?? ''}`).join(',') || 'nothing open';
const tStart = sec();
if (route === 'start') {
  const levels = new Map<string, any>();
  const cg = await startCallGuard({ providers: mk({}), name: 'acc2', indexerUri: IDX, lang: 'en', ...(process.env.NOCHANGE ? {} : { onChange: (rs: any[]) => { const s = tellR(rs); told.push(`${sec().toFixed(1)} ${s}`); log('TOLD by onChange:', s); } }) }, { journal, liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Local-Pass#2026!', levelFactory: (n: string) => { let l = levels.get(n); if (!l) levels.set(n, l = new Level(path.join(process.cwd(), 'level-' + n))); return l; } } as any);
  log('started; recovered:', tellR(cg.recovered), 'after', (sec() - tStart).toFixed(1)); guard = cg.guard; stop = cg.stop; (globalThis as any).session = cg;
  device = async () => Number((await cg.vault.forContract(contractAddress).get('tally') as any)?.count ?? NaN);
  if (mode !== 'recover' && mode !== 'locked') { const j: any = await cg.joinAsNew(spec, { count: 0n }); if (!j.ok) { log('join failed', j.advice.code, j.error); process.exit(1); } doPress = async () => { const r = await j.contract.callTx.add(1n); return r.ok ? { ok: true, name: 'ok', sendAgain: false } : { ok: false, name: `${r.status}/${r.advice.code}`, sendAgain: r.sendAgain, outcome: (r.error as any)?.outcome }; }; }
  settle = async () => cg.recover();
} else {
  const ps: any = levelPrivateStateProvider({ privateStateStoreName: 'ps', signingKeyStoreName: 'ps-signing-keys', privateStoragePasswordProvider: () => 'Device-Local-Pass#2026!', accountId: k.coin } as any); const providers = mk(ps);
  guard = createCallGuard(providers, { indexerUri: IDX, journal, onEvent: (e: any) => { if (e.kind !== 'journal') evs.push(`${sec().toFixed(1)} ${e.kind}${e.outcome ? ':' + e.outcome : ''}`); } } as any);
  if (mode !== 'recover' && mode !== 'locked') await ps.forContract(contractAddress).set('tally', { count: 0n }); device = async () => Number((await ps.forContract(contractAddress).get('tally'))?.count ?? NaN);
  doPress = async () => { try { await guard.callTx({ compiledContract, contractAddress, circuitId: 'add', privateStateId: 'tally', args: [1n] }); return { ok: true, name: 'ok', sendAgain: false }; } catch (e: any) { log('   ', e.name, String(e.message).slice(0, 260)); return { ok: false, name: `${e.constructor.name}${e.outcome ? '(' + e.outcome + ')' : ''}`, sendAgain: (wasNotSent(e) && !/Landed|Pending/.test(e.constructor.name)) || wasRefused(e), outcome: e.outcome }; } };
  if (mode !== 'recover' && mode !== 'locked' && when === 'settled') { const w = guard.watch({ onChange: (rs: any[]) => { told.push(`${sec().toFixed(1)} ${tellR(rs)}`); log('watch:', tellR(rs)); } }); stop = () => w.stop(); }
  settle = () => guard.reconcile();
}
const openNow = async () => (await guard.pending()).entries as any[];
if (mode === 'locked') { // page reopened, wallet locked: what is the person told, and what happens if they do it (unlock, press again when told they may)
  const b = await ledger(); const j: any = route === 'start' ? await (globalThis as any).session.join(spec) : null; const first = (route === 'start' ? (globalThis as any).session.recovered : await settle()) as any[]; log('first told:', tellR(first), 'sendAgain', first.map((r) => r.sendAgain ?? r.entry?.refused ?? '-'));
  if (process.env.THEN === 'wait') { for (let i = 0; i < 40 && (await openNow()).some((e) => !e.landed); i++) await sleep(1500); }
  locked = false; process.env.RMODE = 'normal'; let two: Out | null = null; const s0 = sec(); if (route === 'start') { const r = await j.contract.callTx.add(1n); two = r.ok ? { ok: true, name: 'ok', sendAgain: false } : { ok: false, name: `${r.status}/${r.advice.code}`, sendAgain: r.sendAgain }; } else two = await doPress();
  const took = sec() - s0; await Promise.all(inflight); await sleep(20_000); const last = await settle(); const a = await ledger(); console.log(`[${route} reopened, wallet locked${process.env.THEN === 'wait' ? ', waits first' : ''}] first told ${tellR(first)} | pressed: ${two.name} (${took.toFixed(1)}s) | chain total ${a.total} (+${a.total - b.total} since reopening) device ${await device()} | handed to the node now ${handed} | end ${tellR(last)}`); stop(); process.exit(0); }
if (mode === 'recover') { const a = sec(); let said = 'no answer'; const until = Date.now() + HANG_S * 1000; const before = await ledger();
  for (let n = 0; Date.now() < until; n++) { const s = sec(); const rs = await Promise.race([settle(), sleep(HANG_S * 1000).then(() => null)]); if (rs === null) { log(`reconcile() #${n + 1} gave no answer in ${HANG_S} s`); said = 'reconcile() NEVER ANSWERED'; break; } log(`reconcile #${n + 1} (${(sec() - s).toFixed(1)}s)`, rs.map((r: any) => `${r.outcome}: ${String(r.detail).slice(0, 300)}`)); const left = await openNow(); if (!left.length) { said = 'settled'; break; } await sleep(1500); }
  const secs = sec() - a; await sleep(8000); const after = await ledger(); console.log(`[${route} recover${process.env.RMODE ? ' resend=' + process.env.RMODE : ''}] ${said} after ${secs.toFixed(1)}s (from process start: ${(a + secs).toFixed(1)}s) | chain total ${after.total} (+${after.total - before.total} since start) device ${await device()} | handed to the node by the resend: ${handed} | left ${(await openNow()).length} | recovery told: ${told.join(' ; ')}`); stop(); process.exit(0); }
const b = await ledger(), d0 = await device();
void (async () => { while (firstVisible === null) { await sleep(250); try { if ((await ledger()).calls > b.calls) firstVisible = sec(); } catch { /* */ } } })();
const results: string[] = []; const durs: number[] = []; let tPress = 0; const doOne = async () => { press++; tPress = sec(); const n = press; const r = await Promise.race([doPress(), sleep(HANG_S * 1000).then((): Out => ({ ok: false, name: `NO ANSWER in ${HANG_S}s`, sendAgain: false }))]); durs.push(sec() - tPress); results.push(r.name); log(`PRESS ${n}: ${r.name} sendAgain=${r.sendAgain} after ${(sec() - tPress).toFixed(1)}s`); return r; };
const one = await doOne(); const refusedAt = sec(); let two: Out | null = null; let p2 = 0; let hangNote = '';
if (mode === 'hang') { const s = await Promise.race([settle(), sleep(25_000).then(() => null)]); hangNote = ` | while hanging: recover -> ${s ? tellR(s) : 'no answer in 25 s'}`; const q = await Promise.race([doPress(), sleep(60_000).then((): Out => ({ ok: false, name: 'NO ANSWER 60 s', sendAgain: false }))]); hangNote += `, another press -> ${q.name}`; }
else if (mode !== 'normal') {
  if (when === 'settled' || when === 'obey') { const s = sec(); for (;;) { const e = (await openNow())[0]; if (!e || e.landed) break; if (sec() - s > 300) { log('still open after 300 s'); break; } if (route === 'guard' && when === 'obey') log('reconcile:', (await settle()).map((r) => `${r.outcome}/${r.reason ?? ''}: ${String(r.detail).slice(0, 260)}`)); await sleep(route === 'guard' && when === 'obey' ? 2000 : 200); } log(`settled ${(sec() - s).toFixed(1)}s after press 1 ended`); }
  if (when !== 'obey' || one.sendAgain) { if (when === 'now') await sleep(400); locked = false; payer = W2; balancedAt = 0; p2 = sec(); two = await doOne(); } }
const end2 = sec(); await Promise.race([Promise.all(inflight), sleep(90_000)]); await sleep(3000); let left: any[] = []; for (let i = 0; i < 12; i++) { if (mode === 'hang') break; const rs = await settle(); left = await openNow(); if (left.length) log('final settle:', rs.map((r: any) => `${r.outcome}/${r.reason ?? r.advice?.code ?? ''}`)); if (!left.some((e) => !e.landed) || (mode === "refuse" && i > 0)) break; await sleep(6000); }
await sleep(15_000); for (const b of booked) if (!sentHex.has(b.hex)) await call('/revert', { era: b.era, hex: b.hex }, b.base).then(() => log('harness: released the dust booked for bytes never sent'), (e) => log('harness: revert failed', e.message)); // the stand-in wallet's housekeeping, after everything measured
const a = await ledger(), d1 = await device();
const win = two && (mode === 'race' || mode === 'lace-wrap') ? ` | window: press 2 began ${(p2 - refusedAt).toFixed(1)}s after the refusal, balanced at ${balancedAt ? balancedAt.toFixed(1) : 'NEVER'}s, first tx visible at ${firstVisible?.toFixed(1) ?? '-'}s -> ${balancedAt && (firstVisible === null || balancedAt < firstVisible) ? 'VALID (new bytes ready before the first was visible)' : 'NOT the window'}` : '';
console.log(`[${route} ${mode} ${when}] presses ${press} | chain calls +${a.calls - b.calls} total +${a.total - b.total} | device +${d1 - d0} | handed to the node ${handed}, distinct txs in blocks ${nodeIds.size} | press 1: ${results[0]} (${durs[0].toFixed(1)}s)${results[1] ? ` | press 2: ${results[1]} (${durs[1].toFixed(1)}s)` : ''}${hangNote}${win} | left ${left.length || (await openNow()).length}${told.length ? ' | told: ' + told.join(' ; ') : ''}`);
stop(); process.exit(0);
