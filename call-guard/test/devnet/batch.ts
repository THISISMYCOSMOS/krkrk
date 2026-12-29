// Several calls in one transaction (I130), the recipient's key (callTxWith) and releaseUnsent (I120) on a real devnet.
//
//   compact compile test/devnet/more.compact <APPS>/more   (node finds this package's node_modules from <APPS>)
//   APPS=<folder> node test/devnet/batch.ts [--rounds 3] [--log test/logs/devnet-batch.txt]
//   env: SEED_NO (default 2), INDEXER, NODE_URL, PROOF as test/devnet/wider.ts. It starts no devnet.
//
//   batch    two circuits, the second reads what the first wrote: one transaction, both results, the last private state
//   cut      the page dies right after the hand-over: the next start stores the last private state; pressed again it is not sent twice
//   plain    the same cut with midnight-js alone (withContractScopedTransaction): what is lost without this (a control)
//   stale    another device was first: the node refuses the whole batch, and pressed again it goes
//   gift     a shielded coin to somebody else: refused before proving without the key, sent with it
//   release  cancelled after the wallet had balanced: the wallet's DUST is free again at once
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import WebSocket from 'ws';
import { MemoryJournalStore } from '../../src/browser.ts';
import { isolatedLocks } from '../../vault/locks.ts';
import { pageLiveness } from '../deploy.fixture.ts';
import { startCallGuard } from '../../start/index.ts';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, DIR = path.join(E.APPS ?? '', 'more');
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [], file = opt('--log');
const log = (s: string) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${s}`; out.push(l); console.log(l); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); };
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }, { MidnightWalletProvider }, { default: pino }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime'), import('@midnightntwrk/testkit-js'), import('pino')]) as any[];
const app: any = await import(pathToFileURL(path.join(DIR, 'contract', 'index.js')).href), zk = new NodeZkConfigProvider(DIR), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS), prover: any = httpClientProofProvider(PROOF, zk);
const compiledContract = CompiledContract.make('more', app.Contract).pipe(CompiledContract.withWitnesses({ step: ({ privateState }: any) => [{ steps: privateState.steps + 1 }, BigInt(privateState.steps)] }), CompiledContract.withCompiledFileAssets(DIR));
const real: any = await MidnightWalletProvider.build(pino({ level: 'silent' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '2'));
await real.start(true); log(`wallet: ready, seed ${E.SEED_NO ?? '2'}`);


const { ApiPromise, WsProvider } = await import('@polkadot/api') as any, quiet = console.error; console.error = () => {}; // (the RPC library prints every refusal)
const api = await ApiPromise.create({ provider: new WsProvider(NODE_URL.replace(/^http/, 'ws')), noInitWarn: true }); void quiet;
const raw = async (tx: any): Promise<any> => { try { await api.rpc.author.submitExtrinsic(api.tx.midnight.sendMnTransaction(`0x${Buffer.from(tx.serialize()).toString('hex')}`)); return null; } catch (e) { return e; } };
const said = (e: any) => (e === null ? 'accepted' : `${e.code} ${String(e.data ?? e.message).slice(0, 60)}`);
/** What an error is made of, down to the node's own answer. */
const inside = (e: any): string => { const out: string[] = []; for (const q = [e], had = new Set(); q.length && out.length < 8;) { const x = q.shift(); if (!x || typeof x !== 'object' || had.has(x)) continue; had.add(x); if (x._tag !== 'Fail') out.push(`${x._tag ?? x.name ?? '?'}${x.code !== undefined ? ` ${x.code}` : ''}: ${String(x.message ?? '').slice(0, 70)}`); q.push(x.cause, x[Symbol.for('effect/Runtime/FiberFailure/Cause')], x.error, x.left, x.right); } return out.join(' <- '); };

const rounds = Number(opt('--rounds') ?? 3); let bad = 0, submit = (tx: any): Promise<unknown> => real.submitTx(tx);
const wallet = { supportedEras: ['v9'], getCoinPublicKey: () => real.getCoinPublicKey(), getEncryptionPublicKey: () => real.getEncryptionPublicKey(), balanceTx: onlyBalances((tx: any, ttl?: Date) => real.balanceTx(tx, ttl)), submitTx: (tx: any) => submit(tx) };
const providers = { zkConfigProvider: zk, publicDataProvider: pdp, proofProvider: prover, walletProvider: wallet, midnightProvider: wallet, config: { networkId: 'undeployed', ttlSeconds: 600 } };
const chain = async (a: string) => { const l = app.ledger(((await pdp.queryContractState(a)) as any).contractState.deserialize({ v9: ContractState }).data); return { taken: Number(l.taken), turn: Number(l.turn) }; };
const says = (r: any) => (r.ok ? 'ok' : `${r.status}/${r.advice.code}`), report = (what: string, i: number, ok: boolean, line: string) => { if (!ok) bad++; log(`${ok ? 'PASS' : 'FAIL'} ${what} ${i}: ${line}`); };

const ledger: any = await import('@midnightntwrk/ledger-v9'), only = opt('--only')?.split(',') ?? ['batch', 'cut', 'plain', 'stale', 'gift', 'release'], does = (x: string) => only.includes(x);
const MJC: any = await import('@midnightntwrk/midnight-js-contracts');
type Disk = { db: any; journal: any; locks: any };
/** (kept open: it is copied while the page writes) */
const disk = (): Disk => ({ db: Object.assign(new MemoryLevel<string, string>(), { close: async () => {} }), journal: new MemoryJournalStore(), locks: isolatedLocks() });
async function device(a?: string, on: Disk = disk(), first = true, extra: Record<string, unknown> = {}) {
  const cg = await startCallGuard({ backup: 'remind', providers, name: 'batch-dev', indexerUri: INDEXER, lang: 'en', ...extra }, { journal: on.journal, deployJournal: new MemoryJournalStore(), liveness: pageLiveness(on.locks), locks: on.locks, password: () => 'a test password, 1', levelFactory: () => on.db });
  const spec = { privateStateId: 'me', compiledContract }; let c: any;
  if (a) { const j = first ? await cg.joinAsNew({ ...spec, contractAddress: a }, { steps: 0 }) : await cg.join({ ...spec, contractAddress: a }); if (!j.ok) throw new Error(j.advice.text); c = j.contract; } else { const d: any = await cg.deploy({ ...spec, initialPrivateState: { steps: 0 } }); if (!d.ok) throw new Error(`deploy: ${d.advice.text} ${inside(d.error)}`); c = d.contract; }
  return { cg, c, on, at: c.contractAddress as string, two: (n: number) => c.batch([{ circuit: 'take', args: [BigInt(n)] }, { circuit: 'double' }]), steps: async () => ((await cg.vault.forContract(c.contractAddress).get('me')) as any).steps as number };
}
const facade: any = (real as any).wallet, dust = async () => { const s = await facade.waitForSyncedState(); return { free: s.dust.availableCoins.length, booked: s.dust.pendingCoins.length }; };
const { WalletTransaction }: any = await import('@midnightntwrk/wallet-sdk-abstractions'), { firstValueFrom }: any = await import('rxjs');
/** What an app's submitTx gives wallet.submitTransaction: the wallet's own form of the transaction. revertTransaction wants the same (it ignores any other in silence). */
const adopt = async (tx: any) => WalletTransaction.adopt('Finalized', tx.deserialize({ v9: ledger.Transaction }), (await firstValueFrom(facade.dust.state)).protocolVersion);
for (let i = 1; i <= rounds; i++) {
  const a = await device();
  if (does('batch')) { // batch
    const t = performance.now(), r = await a.two(3), c = await chain(a.at);
    report('batch', i, r.ok && c.taken === 2 && c.turn === 6 && String(r.result.result) === '3,6' && (await a.steps()) === 2, `${says(r)}${r.ok ? ` in ${((performance.now() - t) / 1000).toFixed(0)} s, results ${r.result.result}` : ` ${inside(r.error)}`}; chain calls +${c.taken}, turn ${c.turn}, device ${await a.steps()}`);
  }
  if (does('cut')) { // cut
    const c0 = await chain(a.at), had = await a.steps(), on = disk(); let hands = 0;
    // what a page that dies right now leaves on the disk (this process lives on, so its own page must not be what is looked at)
    submit = async (tx) => { for (const [k, v] of a.on.journal.m) on.journal.m.set(k, structuredClone(v)); for await (const [k, v] of a.on.db.iterator()) await on.db.put(k, v); hands++; await real.submitTx(tx); return new Promise(() => {}); };
    const gone = a.two(1); while (!hands) { await sleep(100); if (await Promise.race([gone, sleep(0)])) throw new Error(`not handed over: ${says(await gone)}`); } a.cg.stop(); await sleep(25_000); submit = (tx) => { hands++; return real.submitTx(tx); };
    const b = await device(a.at, on, false), after = await b.steps(), again = await b.two(1), c = await chain(a.at);
    report('cut', i, after === had + 2 && c.taken - c0.taken === 2 && !again.ok && again.advice.code === 'saved' && hands === 1, `device ${had} -> ${after} after the restart; pressed again: ${says(again)}; chain calls +${c.taken - c0.taken}, handed over ${hands} time(s)`);
    b.cg.stop();
  }
  const d = await device(a.at);
  if (does('plain')) { // plain
    const c0 = await chain(a.at); let state: any = { steps: 0 }, cut = false; const store: any = { setContractAddress() {}, forContract: () => store, get: async () => state, set: async (_: string, x: any) => { if (!cut) state = x; } };
    const pw = { ...providers, privateStateProvider: store, midnightProvider: { ...wallet, submitTx: async (tx: any) => { const id = await real.submitTx(tx); cut = true; return id; } } };
    const at = { compiledContract, contractAddress: a.at, privateStateId: 'me' };
    let refused = ''; // (it draws the order of the calls at random, midnight-js#1772: the node refuses about half; tried until one goes)
    for (let k = 0; k < 8; k++) { try { await MJC.withContractScopedTransaction(pw, async (s: any) => { await MJC.submitCallTx(pw, { ...at, circuitId: 'take', args: [1n] }, s); await MJC.submitCallTx(pw, { ...at, circuitId: 'double' }, s); }); break; } catch (e) { refused += `${/Custom error: \d+/.exec(inside(e))?.[0] ?? inside(e)}; `; } }
    const c = await chain(a.at);
    report('plain', i, c.taken - c0.taken === 2 && state.steps === 0, `midnight-js alone: chain calls +${c.taken - c0.taken}, device +${state.steps} (both steps lost)${refused ? `; refused before that: ${refused}` : ''}`);
  }
  if (does('stale')) { // stale
    const c0 = await chain(a.at), e = await device(a.at); let first: () => void, n = 0; const landed = new Promise<void>((r) => { first = r; }), had = await d.steps();
    submit = async (tx) => { if (++n === 1) { const id = await real.submitTx(tx); first(); return id; } await landed; return real.submitTx(tx); };
    const y = e.c.callTx.take(1n); while (!n) await sleep(50); submit = (tx) => real.submitTx(tx); void had;
    // (both were built from one state: this one is built while the other waits for its block)
    const x = await d.two(1), z = await y, again = x.ok ? x : await d.two(1), c = await chain(a.at);
    report('stale', i, z.ok && again.ok && c.taken - c0.taken === 3 && (await d.steps()) === had + 2 && (x.ok || x.advice.code === 'node-refused'), `the other ${says(z)}; the batch ${says(x)}, pressed again ${says(again)}; chain calls +${c.taken - c0.taken}, device +${(await d.steps()) - had}`); e.cg.stop();
  }
  if (does('gift')) { // gift: the recipient is a made-up person; the coin is on chain, whether they can open it is up to midnight-js
    const c0 = await chain(a.at), had = await d.steps(), z: any = await import('@midnightntwrk/ledger-v9'), bob = z.ZswapSecretKeys.fromSeed(globalThis.crypto.getRandomValues(new Uint8Array(32)));
    const args = [{ bytes: Uint8Array.from(Buffer.from(bob.coinPublicKey, 'hex')) }, 5n, globalThis.crypto.getRandomValues(new Uint8Array(32))];
    const none = await d.c.callTx.gift(...args), sent = await d.c.callTxWith({ additionalCoinEncPublicKeyMappings: new Map([[bob.coinPublicKey, bob.encryptionPublicKey]]) }).gift(...args), c = await chain(a.at);
    report('gift', i, !none.ok && none.advice.code === 'recipient-key-missing' && sent.ok && c.taken - c0.taken === 1 && (await d.steps()) === had + 1, `without the key ${says(none)}; with it ${says(sent)}${sent.ok ? '' : ` ${inside(sent.error)}`}; chain calls +${c.taken - c0.taken}`);
  }
  if (does('release')) for (const on of [false, true]) { let freed = 'not called'; // release
    await sleep(2_000); const before = await dust(); let balanced = false, go!: () => void; const gate = new Promise<void>((r) => { go = r; }), balance = wallet.balanceTx; let hands = 0; submit = (tx) => { hands++; return real.submitTx(tx); };
    wallet.balanceTx = async (tx: any, ttl?: Date) => { const x = await real.balanceTx(tx, ttl); balanced = true; await gate; return x; };
    const f = await device(a.at, disk(), true, on ? { releaseUnsent: async (tx: any) => { try { await facade.revertTransaction(await adopt(tx)); freed = 'released'; } catch (e) { freed = inside(e); throw e; } } } : {});
    const p = f.two(1); while (!balanced) await sleep(50); const booked = await dust(), e = (await f.cg.guard.pending()).entries[0]; await f.cg.guard.cancel(e.key, { id: e.id }); const r = await p; go(); await sleep(1_500); let after = await dust(); const tt = performance.now(); while (on && after.booked !== before.booked && performance.now() - tt < 30_000) { await sleep(500); after = await dust(); } const took = ((performance.now() - tt) / 1000).toFixed(1); wallet.balanceTx = balance; submit = (tx) => real.submitTx(tx);
    report(on ? 'release' : 'release, not given', i, !r.ok && r.advice.code === 'cancelled' && !hands && (on ? after.booked === before.booked && after.free === before.free : after.booked === booked.booked), `${says(r)}; DUST coins free/booked: before ${before.free}/${before.booked}, balanced ${booked.free}/${booked.booked}, after the cancel ${after.free}/${after.booked}; ${freed}, seen after ${took} s`);
    f.cg.stop();
  }
  d.cg.stop();
}
log(bad ? `${bad} not as expected` : 'all as expected'); process.exit(bad ? 1 : 0);
