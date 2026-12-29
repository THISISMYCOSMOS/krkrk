// `once` on a real devnet (INVARIANTS I70, I71): the contract's rule, the ledger looked at before the proof, and what the losing device says.
//
//   APPS=<folder with once/, test/devnet/once.compact compiled, where node finds this package's node_modules> \
//     node test/devnet/once.ts [--rounds 3] [--log test/logs/devnet-once.txt]
//   env: SEED_NO (default 2), INDEXER, NODE_URL, PROOF as test/devnet/wider.ts. It starts no devnet.
//
// Every round two new devices (own store, journal, locks) with the same secret, as after a restore; both transactions are balanced before
// either goes to the node. Counted on the chain, by the contract's own counters.
//   both     claim (once() with the secret in the private state) on both at once: one lands. The node refuses the other one at its door,
//            so its record stays open until its TTL (it is handed over once more by itself, I47: more than 2 hand-overs)
//   wiped    then a third, empty device with the same secret presses it: nothing is handed over, 'done-elsewhere'
//   plain    claimWith (no private state, the secret comes with the press), both at once: one lands; pressed again: nothing handed over
//   control  first: two other devices press a circuit without once() at once: two land
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import WebSocket from 'ws';
import { startCallGuard, newOnceSecret, type OnceSpec } from '../../start/index.ts';
import { MemoryJournalStore } from '../../src/browser.ts';
import { isolatedLocks } from '../../vault/locks.ts';
import { pageLiveness } from '../deploy.fixture.ts';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, DIR = path.join(E.APPS ?? '', 'once'), PSID = 'me';
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = [], file = opt('--log');
const log = (s: string) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${s}`; out.push(l); console.log(l); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); };
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }, { MidnightWalletProvider }, { default: pino }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime'), import('@midnightntwrk/testkit-js'), import('pino')]) as any[];
const app: any = await import(pathToFileURL(path.join(DIR, 'contract', 'index.js')).href), zk = new NodeZkConfigProvider(DIR), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS), prover: any = httpClientProofProvider(PROOF, zk);
const compiledContract = CompiledContract.make('once', app.Contract).pipe(CompiledContract.withWitnesses({ step: ({ privateState }: any) => [{ ...privateState, steps: privateState.steps + 1 }, privateState.key] }), CompiledContract.withCompiledFileAssets(DIR));
const real: any = await MidnightWalletProvider.build(pino({ level: 'silent' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '2'));
await real.start(true); log(`wallet: ready, seed ${E.SEED_NO ?? '2'}`);

const pad = (s: string) => { const b = new Uint8Array(32); b.set(new TextEncoder().encode(s)); return b; };
const text = (b: Uint8Array) => new TextDecoder().decode(b).replace(/\0+$/, '');
const once: OnceSpec = { ledger: app.ledger, circuits: { claim: ({ args: [name], privateState }) => ({ secret: privateState.key, name }), claimWith: ({ args: [secret, name] }) => ({ secret, name: text(name) }) } };
let handed = 0, proved = 0, gate: { n: number; open: () => void; wait: Promise<void> } | undefined;
/** The next n transactions are given to the node together. */
const together = (n: number) => { let open = () => {}; const wait = new Promise<void>((r) => { open = r; }); gate = { n, open, wait }; };
const wallet = { supportedEras: ['v9'], getCoinPublicKey: () => real.getCoinPublicKey(), getEncryptionPublicKey: () => real.getEncryptionPublicKey(), balanceTx: onlyBalances((tx: any, ttl?: Date) => real.balanceTx(tx, ttl)),
  submitTx: async (tx: any) => { handed++; const g = gate, n = handed; if (g) { if (--g.n === 0) { gate = undefined; g.open(); } await g.wait; } try { const id = await real.submitTx(tx); log(`  hand-over ${n}: accepted`); return id; } catch (e: any) { log(`  hand-over ${n}: refused by the node: ${[e, e?.cause, e?.cause?.cause].filter(Boolean).map((x: any) => String(x.message ?? x).replace(/\s+/g, ' ').slice(0, 120)).join(' <- ')}`); throw e; } } };
const providers = { zkConfigProvider: zk, publicDataProvider: pdp, proofProvider: Object.assign(Object.create(prover), { proveTx: (...a: any[]) => { proved++; return prover.proveTx(...a); } }), walletProvider: wallet, midnightProvider: wallet, config: { networkId: 'undeployed', ttlSeconds: 600 } };
async function device() {
  const db = new MemoryLevel<string, string>(), locks = isolatedLocks(); // its own: memoryLocks() and nodeLiveness() are one per process, and here several devices are in one
  return startCallGuard({ backup: 'remind', providers, name: 'once-dev', indexerUri: INDEXER, lang: 'en' }, { journal: new MemoryJournalStore(), deployJournal: new MemoryJournalStore(), liveness: pageLiveness(locks), locks, password: () => 'Device-Store-Pass#2026!x', levelFactory: () => db });
}
const says = (r: any) => (r.ok ? 'ok' : `${r.status}/${r.advice.code}`);
/** What the node said about the one that lost, down the causes. */
const why = (rs: any[]) => rs.filter((x) => !x.ok).map((x) => { const m: string[] = []; for (let e = x.error, i = 0; e && i < 8; e = e.cause, i++) m.push(String(e.message ?? e).replace(/\s+/g, ' ').slice(0, 150)); return ` | lost: ${x.error?.outcome ?? ''} ${x.error?.reason ?? ''} ${m.join(' <- ')}`; }).join('');
let bad = 0; const tally: Record<string, string[]> = {};
const report = (what: string, i: number, ok: boolean, cell: string, line: string) => { if (!ok) bad++; (tally[what] ??= []).push(cell); log(`${ok ? 'PASS' : 'FAIL'} ${what} ${i}: ${line}`); };

const first = await device(), d: any = await first.deploy({ compiledContract, kind: 'once' }); if (!d.ok) throw new Error(`${d.advice.text} ${d.error}`);
const address: string = d.contractAddress; log(`deployed ${address}`); first.stop();
const chain = async () => { const l = app.ledger(((await pdp.queryContractState(address)) as any).contractState.deserialize({ v9: ContractState }).data); return { claims: Number(l.claims), controls: Number(l.controls), used: Number(l.onceUsed.size()) }; };
const spec = { contractAddress: address, privateStateId: PSID, compiledContract, once }, plain = { contractAddress: address, compiledContract, once };
const joined = async (cg: Awaited<ReturnType<typeof device>>, s: any, state?: unknown) => { const j = await cg.joinAsNew(s, state); if (!j.ok) throw new Error(`${j.advice.text} ${j.error}`); return j.contract.callTx as Record<string, (...a: unknown[]) => Promise<any>>; };
const steps = async (cg: any) => (await cg.vault.forContract(address).get(PSID))?.steps, left = async (cg: any) => (await cg.guard.pending()).entries.length;

for (let i = 1; i <= Number(opt('--rounds') ?? 3); i++) {
  const key = newOnceSecret(), a = await device(), b = await device(), state = { key, steps: 0 }, A = await joined(a, spec, state), B = await joined(b, spec, state);
  const two = async (press: (c: typeof A) => Promise<any>, x = A, y = B) => { const c0 = await chain(); handed = 0; together(2); const rs = await Promise.all([press(x), press(y)]); gate = undefined; await sleep(20_000); const c1 = await chain(); return { rs, claims: c1.claims - c0.claims, controls: c1.controls - c0.controls, used: c1.used - c0.used, handed }; };

  // first the control, on two devices of its own: with nothing in the contract both land, so what stops the second one below is once()
  const q = [await device(), await device()], Q = await Promise.all(q.map((x) => joined(x, spec, { key, steps: 0 })));
  let r = await two((c) => c.control(), Q[0], Q[1]); report('control', i, r.controls === 2 && r.rs.every((x) => x.ok), `${r.controls}/2`, `handed over ${r.handed}, chain +${r.controls} | ${r.rs.map(says).join(', ')}${why(r.rs)}`);
  for (const x of q) x.stop();

  r = await two((c) => c.claim(pad('claim'))); const lost = r.rs.find((x) => !x.ok), s = [await steps(a), await steps(b)];
  report('both', i, r.claims === 1 && r.used === 1 && r.handed >= 2 && r.rs.filter((x) => x.ok).length === 1 && lost?.advice.code === 'done-elsewhere' && s.sort().join() === '0,1' && await left(a) + await left(b) <= 1, `${r.claims}/2`,
    `handed over ${r.handed}, chain +${r.claims}, ids +${r.used} | ${r.rs.map(says).join(', ')} | states ${s.join(', ')}, left open ${await left(a)} and ${await left(b)}${why(r.rs)}`);

  const w = await device(), W = await joined(w, spec, state), c0 = await chain(); handed = 0; proved = 0; const t = performance.now(), again = await W.claim(pad('claim')), ms = Math.round(performance.now() - t); await sleep(1_000);
  report('wiped', i, says(again) === 'already-done/done-elsewhere' && handed === 0 && proved === 0 && (await chain()).claims === c0.claims, `${handed}`, `${says(again)} in ${ms} ms, proved ${proved}, handed over ${handed}, chain +${(await chain()).claims - c0.claims}`);

  const p = [await device(), await device()], P = await Promise.all(p.map((x) => joined(x, plain))), bill = newOnceSecret();
  r = await two((c) => c.claimWith(bill, pad('bill')), P[0], P[1]); handed = 0; const more = await P[r.rs[0].ok ? 1 : 0].claimWith(bill, pad('bill')); // on the one that lost
  report('plain', i, r.claims === 1 && r.rs.filter((x) => x.ok).length === 1 && r.rs.some((x) => x.advice?.code === 'done-elsewhere') && handed === 0 && says(more) === 'already-done/done-elsewhere', `${r.claims}/2`, `handed over ${r.handed}, chain +${r.claims} | ${r.rs.map(says).join(', ')}${why(r.rs)} | pressed again: ${says(more)}, handed over ${handed}`);

  for (const x of [a, b, w, ...p]) x.stop();
}
for (const [k, v] of Object.entries(tally)) log(`${k}: ${v.join(' ')}`);
log(`once() on a devnet: ${bad} round(s) not as expected`);
process.exit(bad ? 1 : 0);
