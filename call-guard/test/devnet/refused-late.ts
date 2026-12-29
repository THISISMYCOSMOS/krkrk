// I47 / I35 on a real devnet (independent review 2026-12-23, MUST 1): a request the wallet refused after callTx had already
// answered "being checked" is never handed over again for another request, nor by itself. The chain, the proofs, the real
// wallet's bytes and the indexer are real; a stand-in in front of the wallet's submitTx decides when it answers.
//
//   node test/devnet/refused-late.ts [--rounds 5] [--log test/logs/refused-late-devnet.txt]
//   env: TALLY (required: the folder of `compact compile test/devnet/tally.compact DIR`, where node finds this package's own
//        node_modules, or the contract loads a second runtime), SEED_NO (funded genesis
//        seed 1-3, default 2), INDEXER, NODE_URL, PROOF as in start-backup.ts
//
// Scenes, per round, each on a device of its own (a new private state on one contract), through docs/START.md's calls:
//   other     X = add(n) is handed over, nothing leaves, no answer; "checking"; then the wallet refuses. Y = add(n + 1): only Y
//   resend    X's hand-over fails (nothing left); the wallet is locked when recover() sends it again and refuses. Y: only Y
//   same      as other, but X is pressed again: the same transaction goes on, once
//   relayed   X did leave before the wallet refused. Y: X is saved and either Y waited for it and was not sent, or both count
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import WebSocket from 'ws';
import { startCallGuard } from '../../start/index.ts';
import { MemoryJournalStore } from '../../src/browser.ts';
import { nodeLiveness } from '../../src/index.ts';
import { memoryLocks } from '../../vault/index.ts';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, TALLY = E.TALLY ?? '', PSID = 'tally';
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = []; const log = (...a: unknown[]) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${a.join(' ')}`; out.push(l); console.log(l); };

if (!fs.existsSync(path.join(TALLY, 'contract', 'index.js'))) { console.error('TALLY: compile test/devnet/tally.compact and name its folder'); process.exit(2); }
try { await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { height } }' }), signal: AbortSignal.timeout(5000) }); }
catch { console.error(`no devnet: ${INDEXER} does not answer. This script starts none.`); process.exit(2); }
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }, { deployContract }, { MidnightWalletProvider }, { default: pino }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime'), import('@midnightntwrk/midnight-js-contracts'), import('@midnightntwrk/testkit-js'), import('pino')]) as any[];
const app: any = await import(pathToFileURL(path.join(TALLY, 'contract', 'index.js')).href), zk = new NodeZkConfigProvider(TALLY), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS);
const witnesses = { bump: ({ privateState }: any) => [{ steps: privateState.steps + 1 }, BigInt(privateState.steps + 1)] };
const compiledContract = CompiledContract.make('tally', app.Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(TALLY));
const real: any = await MidnightWalletProvider.build(pino({ level: 'warn' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '2'));
await real.start(true); log('wallet: ready, seed', E.SEED_NO ?? '2');

/** The wallet as the page sees it. how: what the next hand-over meets. */
const refusal = () => Object.assign(new Error('Wallet is locked'), { type: 'DAppConnectorAPIError', code: 'Rejected', reason: 'Wallet is locked' });
// The wallet books its coins for every transaction it balances. One that never leaves is given back after its scene
// (release), as a wallet does for a refused one; without it the seed runs out of coins after five such scenes.
const native = new Map<string, unknown>(), left = new Set<string>(), sha = (tx: any) => createHash('sha256').update(tx.serialize()).digest('hex'); let made: unknown;
const finalize = real.wallet.finalizeRecipe.bind(real.wallet); real.wallet.finalizeRecipe = async (x: unknown) => (made = await finalize(x));
const release = async () => { for (const [h, tx] of native) if (!left.has(h)) await real.wallet.revertTransaction(tx); native.clear(); };
const hands: string[] = []; let how: 'ok' | 'silent' | 'relay-silent' | 'gone' | 'locked' = 'ok'; let answer: (e: unknown) => void = () => {};
const w = { supportedEras: ['v9'], getCoinPublicKey: () => real.getCoinPublicKey(), getEncryptionPublicKey: () => real.getEncryptionPublicKey(), balanceTx: onlyBalances(async (tx: any, ttl?: Date) => { try { const b = await real.balanceTx(tx, ttl); native.set(sha(b), made); return b; } catch (e) { log(`  the wallet could not balance: ${String((e as any)?.cause?.message ?? e).slice(0, 200)}`); throw e; } }),
  submitTx: async (tx: any) => {
    const h = sha(tx); hands.push(h); if (how === 'ok' || how === 'relay-silent') left.add(h); // h: the bytes themselves
    if (how === 'ok') return real.submitTx(tx);
    if (how === 'gone') throw new Error('Remote API shut down');
    if (how === 'locked') throw refusal();
    if (how === 'relay-silent') void Promise.resolve(real.submitTx(tx)).catch(() => {}); // it left; this wallet has not answered yet
    return new Promise((_, no) => { answer = no; });
  } };
const providers = { zkConfigProvider: zk, publicDataProvider: pdp, proofProvider: httpClientProofProvider(PROOF, zk), walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } };
const chain = async (address: string) => { const r: any = await pdp.queryContractState(address); const l = app.ledger(r.contractState.deserialize({ v9: ContractState }).data); return { calls: Number(l.calls), total: Number(l.total) }; };

/** A new device: its own store, journal and locks. waitMs: how long a press waits; a block takes 13 to 23 s, so 30 s lets a sent call end by itself, and 5 s lets a relayed one be refused before it shows. */
async function device(waitMs = 30_000) {
  const db = new MemoryLevel<string, string>(), told: string[] = [];
  const cg = await startCallGuard({ backup: 'remind', providers, name: 'refused-dev', indexerUri: INDEXER, lang: 'en', onChange: (rs) => { for (const r of rs) told.push(`${r.advice.code}${r.reason ? `(${r.reason})` : ''}`); } },
    { journal: new MemoryJournalStore(), liveness: nodeLiveness(), locks: memoryLocks(), password: () => 'Device-Store-Pass#2026!x', levelFactory: () => db, timing: { waitMs } });
  return { cg, told };
}
const first = await device(); const address: string = (await (deployContract as any)(first.cg.providers, { compiledContract, privateStateId: PSID, initialPrivateState: { steps: 0 } })).deployTxData.public.contractAddress; first.cg.stop(); log('deployed', address);
for (let i = 0; i < 40; i++) { if (await pdp.queryContractState(address)) break; await sleep(1_500); }

const rounds = Number(opt('--rounds') ?? 5); let bad = 0, n = 1; const table: Record<string, string[]> = {};
for (let i = 1; i <= rounds; i++) for (const scene of ['other', 'resend', 'same', 'relayed'] as const) {
  const { cg, told } = await device(scene === 'relayed' ? 5_000 : 30_000), j = await cg.joinAsNew({ contractAddress: address, privateStateId: PSID, compiledContract }, { steps: 0 }); if (!j.ok) throw new Error(j.advice.text);
  const x = BigInt(n++), y = BigInt(n++), c0 = await chain(address); hands.length = 0;
  const says = (r: any) => `${r.ok ? 'ok' : `${r.status}/${r.advice.code}`}${r.earlier ? `+earlier:${r.earlier.advice.code}/${r.earlier.outcome}` : ''}`;
  const settle = async () => { how = 'ok'; for (let k = 0; k < 40 && (await cg.guard.pending()).entries.some((e: any) => !e.landed && !e.refused); k++) { await sleep(2_500); await cg.recover(); } };
  how = scene === 'resend' ? 'gone' : scene === 'relayed' ? 'relay-silent' : 'silent';
  const steps = [`X ${says(await j.contract.callTx.add(x))}`]; const idX = hands[0];
  if (scene === 'resend') { how = 'locked'; await cg.recover(); await sleep(300); steps.push(`recover: refused after ${hands.length} hand-overs`); } else { answer(refusal()); await sleep(500); }
  const sent = hands.length; how = 'ok'; await cg.recover(); await cg.recover(); const alone = hands.length - sent; // nobody pressed
  const r = await j.contract.callTx.add(scene === 'same' ? x : y); steps.push(`${scene === 'same' ? 'X again' : 'Y'} ${says(r)}`); await settle();
  let again = false; if (scene === 'relayed' && !r.ok && r.sendAgain) { again = true; steps.push(`Y again ${says(await j.contract.callTx.add(y))}`); await settle(); }
  await sleep(scene === 'same' ? 0 : 20_000); // had X's bytes gone too, they would be on chain by now
  const c1 = await chain(address), stored = (await cg.vault.forContract(address).get(PSID) as any).steps, calls = c1.calls - c0.calls, total = c1.total - c0.total, xAgain = hands.slice(sent).filter((h) => h === idX).length;
  const ok = alone === 0 && stored === calls && (scene === 'same' ? xAgain === 1 && calls === 1 && total === Number(x) : xAgain === 0 && (scene === 'relayed' ? calls === 2 && total === Number(x + y) : calls === 1 && total === Number(y)));
  if (!ok) bad++; (table[scene] ??= []).push(`${calls}/${stored}`);
  log(`${ok ? 'PASS' : 'FAIL'} ${scene} ${i}: chain +${calls} (sum +${total}; X ${x}, Y ${y}), device ${stored}; X's bytes again: by itself ${alone}, on the press ${xAgain}${again ? '; Y held once' : ''} | ${steps.join(' | ')} | onChange: ${told.join(', ')}`);
  cg.stop(); await release();
}
for (const [s, v] of Object.entries(table)) log(`${s}: chain/device ${v.join(' ')}`);
log(`refused late on a devnet: ${rounds} round(s) of 4 scenes, ${bad} failed`);
const file = opt('--log'); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`);
process.exit(bad ? 1 : 0);
