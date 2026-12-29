// I110 on a real devnet: what the node answers when it refuses a call, and what a person can do next.
//
//   compact compile test/devnet/turn.compact <APPS>/turn   (node finds this package's node_modules from <APPS>)
//   APPS=<folder> node test/devnet/node-refused.ts [--rounds 3] [--log test/logs/devnet-node-refused.txt]
//   env: SEED_NO (default 2), INDEXER, NODE_URL, PROOF as test/devnet/wider.ts. It starts no devnet.
//
//   copy    one call; the same bytes are given to the node again every second: what it answers before and after the block. The circuit
//           reads what it writes, so its own landing makes its copy stale too: is that still told apart from a stale call (244)?
//   stale   two devices press at once from one state: the node takes one. The other presses again: how long until that one is on chain?
//   relayed the wallet relays it, sends it once more by itself and passes on the node's refusal of the copy: never a second time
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
const E = process.env, DIR = path.join(E.APPS ?? '', 'turn');
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [], file = opt('--log');
const log = (s: string) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${s}`; out.push(l); console.log(l); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); };
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }, { MidnightWalletProvider }, { default: pino }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime'), import('@midnightntwrk/testkit-js'), import('pino')]) as any[];
const app: any = await import(pathToFileURL(path.join(DIR, 'contract', 'index.js')).href), zk = new NodeZkConfigProvider(DIR), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS), prover: any = httpClientProofProvider(PROOF, zk);
const compiledContract = CompiledContract.make('turn', app.Contract).pipe(CompiledContract.withWitnesses({ step: ({ privateState }: any) => [{ steps: privateState.steps + 1 }, BigInt(privateState.steps)] }), CompiledContract.withCompiledFileAssets(DIR));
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
async function device(a?: string) {
  const db = new MemoryLevel<string, string>(), locks = isolatedLocks();
  const cg = await startCallGuard({ backup: 'remind', providers, name: 'node-refused-dev', indexerUri: INDEXER, lang: 'en' }, { journal: new MemoryJournalStore(), deployJournal: new MemoryJournalStore(), liveness: pageLiveness(locks), locks, password: () => 'Device-Store-Pass#2026!x', levelFactory: () => db });
  const spec = { privateStateId: 'me', compiledContract }; let c: any;
  if (a) { const j = await cg.joinAsNew({ ...spec, contractAddress: a }, { steps: 0 }); if (!j.ok) throw new Error(j.advice.text); c = j.contract; } else { const d: any = await cg.deploy({ ...spec, initialPrivateState: { steps: 0 } }); if (!d.ok) throw new Error(says(d)); c = d.contract; }
  return { cg, take: (n: number) => c.callTx.take(BigInt(n)), at: c.contractAddress as string, steps: async () => ((await cg.vault.forContract(c.contractAddress).get('me')) as any).steps as number };
}
for (let i = 1; i <= rounds; i++) {
  const a = await device();
  { // copy
    let bytes: any; const answers: string[] = []; submit = async (tx) => { bytes = tx; const e = await raw(tx); if (e) throw e; return tx.identifiers?.()?.at?.(-1) ?? ''; };
    const press = a.take(1); while (!bytes) await sleep(100); const from = performance.now(); let shown = 0;
    for (let k = 0; k < 32; k++) { const x = said(await raw(bytes)); if (!shown && (await chain(a.at)).taken === 1) shown = performance.now() - from; if (!answers.length || !answers.at(-1)!.endsWith(x)) answers.push(`${((performance.now() - from) / 1000).toFixed(0)}s ${x}`); await sleep(1000); }
    const r = await press, c = await chain(a.at); submit = (tx) => real.submitTx(tx); await a.take(1); answers.push(`after another call ${said(await raw(bytes))}`); // its transcript is stale now in any case
    report('copy', i, r.ok && c.taken === 1 && answers.slice(1).every((x) => /Custom error: 244/.test(x) || /1013|1012/.test(x)), `press ${says(r)}, chain +${c.taken}, on the indexer after ${(shown / 1000).toFixed(0)} s; the same bytes again: ${answers.join('; ')}`);
  }
  for (const same of [true, false]) { // stale
    const b = await device(a.at), c0 = await chain(a.at); let first: () => void; const landed = new Promise<void>((r) => { first = r; }); let n = 0, why = '';
    submit = async (tx) => { if (++n === 1) { const id = await real.submitTx(tx); first(); return id; } await landed; try { return await real.submitTx(tx); } catch (e) { why = inside(e); throw e; } };
    const [x, y] = await Promise.all([a.take(1), b.take(1)]); submit = (tx) => real.submitTx(tx); const [won, lost, out] = x.ok ? [a, b, y] : [b, a, x], had = await lost.steps(), t = performance.now(), z = await lost.take(same ? 1 : 2), s = (performance.now() - t) / 1000; const c = await chain(a.at); void won;
    report(same ? 'stale' : 'stale, then another', i, !out.ok && out.advice.code === 'node-refused' && out.sendAgain && z.ok && c.taken - c0.taken === 2 && c.turn - c0.turn === (same ? 2 : 3) && (await lost.steps()) === had + 1, `${says(out)}; pressed again ${says(z)} after ${s.toFixed(0)} s; chain +${c.taken - c0.taken}, device +${(await lost.steps()) - had} | ${why}`);
    b.cg.stop();
  }
  { // relayed
    const c0 = await chain(a.at), had = await a.steps(); let why = '', hands = 0;
    submit = async (tx) => { hands++; await raw(tx); for (;;) { await sleep(500); const e = await raw(tx); if (e && e.code === 1010) { why = said(e); throw e; } } };
    const x = await a.take(1); submit = (tx) => { hands++; return real.submitTx(tx); }; const c = await chain(a.at);
    report('relayed', i, c.taken - c0.taken === (x.ok ? 1 : c.taken - c0.taken) && !(!x.ok && x.sendAgain), `${says(x)}${x.ok ? '' : ` sendAgain ${x.sendAgain}`}; the wallet passed on "${why}"`);
    for (let k = 0; k < 20 && (await a.steps()) === had; k++) { await sleep(1500); await a.cg.recover(); }
    const d = await chain(a.at); report('relayed, later', i, d.taken - c0.taken === 1 && (await a.steps()) === had + 1 && hands >= 1, `chain +${d.taken - c0.taken}, device +${(await a.steps()) - had}`);
  }
  a.cg.stop();
}
log(`refused by the node on a devnet: ${bad} not as expected`);
await real.stop?.().catch(() => {}); process.exit(bad ? 1 : 0);
