// I54-I59 on a real devnet: a proof or a wallet that never answers before the hand-over (cancel), the circuit's return value,
// calls without private state. The chain, the proofs, the wallet's bytes and the indexer are real; a stand-in in front of the
// proof server, the wallet's balancing and its submitTx decides only WHEN they answer.
//
//   node test/devnet/wider.ts [--rounds 5] [--scenes proof,wallet,...] [--log test/logs/devnet-x2.txt]
//   env: APPS (required: a folder with receipt/ and board/, each `compact compile test/devnet/<name>.compact APPS/<name>`, where
//        node finds this package's own node_modules, or the contracts load a second runtime), SEED_NO (funded genesis
//        seed 1-3, default 2), INDEXER, NODE_URL, PROOF as in start-backup.ts
//
// Every round runs on a device of its own (new private state, journal, locks) through docs/START.md's calls. Counted on the
// chain (the contract's own counters) and on the device (one private-state step per landed call).
//   proof     X's proof does not answer; "not sent yet" -> cancel -> Y at once; X's proof answers late: only Y is on chain
//   wallet    the same with the wallet's balancing; the same request X again instead of Y: once
//   tabs      X hangs in one tab, another tab cancels it and presses Y
//   race      cancel at the moment the wallet's balancing answers (0-25 ms around it): cancelled and nothing sent, or too late and once
//   late      cancel after the hand-over: refused, X lands once
//   result    X is handed over and its page is gone; a file is backed up meanwhile. Opened again after the block: what the circuit
//             returned (a struct with a number, bytes and a flag, and a number) is in `recovered`, in the press that is told, and on
//             another device that restores the file; nothing is sent twice
//   plain     a contract without private state (I56), join() without privateStateId, the journal in files. X and Y pressed at once: both.
//             Then X2 is handed over, the wallet stays silent and the page is gone. Opened again: Y2 goes at once beside it; X2 pressed
//             before and after its block is not sent; pressed once more after being told, it is. Nothing is in the store
import { deepStrictEqual } from 'node:assert';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { inspect } from 'node:util';
import { pathToFileURL } from 'node:url';
import { MemoryLevel } from 'memory-level';
import WebSocket from 'ws';
import { startCallGuard } from '../../start/index.ts';
import { MemoryJournalStore } from '../../src/browser.ts';
import { FileJournalStore, nodeLiveness } from '../../src/index.ts';
import { memoryLocks } from '../../vault/index.ts';
import { onlyBalances } from '../../src/providers.ts';

(globalThis as any).WebSocket ??= WebSocket;
const E = process.env, APPS = E.APPS ?? '', PSID = 'me';
const INDEXER = E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', INDEXER_WS = `${INDEXER.replace(/^http/, 'ws')}/ws`, NODE_URL = E.NODE_URL ?? 'http://127.0.0.1:9944', PROOF = E.PROOF ?? 'http://127.0.0.1:6300';
const opt = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const t0 = performance.now(), out: string[] = []; const file = opt('--log');
const log = (...a: unknown[]) => { const l = `${((performance.now() - t0) / 1000).toFixed(1).padStart(6)}s ${a.join(' ')}`; out.push(l); console.log(l); if (file) fs.writeFileSync(file, `${out.join('\n')}\n`); };

for (const a of ['receipt', 'board']) if (!fs.existsSync(path.join(APPS, a, 'contract', 'index.js'))) { console.error(`APPS: compile test/devnet/${a}.compact to APPS/${a}`); process.exit(2); }
try { await fetch(INDEXER, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ block { height } }' }), signal: AbortSignal.timeout(5000) }); }
catch { console.error(`no devnet: ${INDEXER} does not answer. This script starts none.`); process.exit(2); }
const [{ indexerPublicDataProvider }, { NodeZkConfigProvider }, { httpClientProofProvider }, { CompiledContract }, { ContractState }, { deployContract }, { MidnightWalletProvider }, { default: pino }] = await Promise.all([import('@midnightntwrk/midnight-js-indexer-public-data-provider'), import('@midnightntwrk/midnight-js-node-zk-config-provider'),
  import('@midnightntwrk/midnight-js-http-client-proof-provider'), import('@midnightntwrk/midnight-js-protocol/v9/compact-js'), import('@midnightntwrk/midnight-js-protocol/v9/compact-runtime'), import('@midnightntwrk/midnight-js-contracts'), import('@midnightntwrk/testkit-js'), import('pino')]) as any[];
const load = async (n: string) => { const dir = path.join(APPS, n); return { dir, app: await import(pathToFileURL(path.join(dir, 'contract', 'index.js')).href) as any, zk: new NodeZkConfigProvider(dir) }; };
const board = await load('board'), receipt = await load('receipt'), pdp = indexerPublicDataProvider(INDEXER, INDEXER_WS);
const witnesses = { bump: ({ privateState }: any) => [{ steps: privateState.steps + 1 }, BigInt(privateState.steps + 1)] };
const receiptContract = CompiledContract.make('receipt', receipt.app.Contract).pipe(CompiledContract.withWitnesses(witnesses), CompiledContract.withCompiledFileAssets(receipt.dir));
const boardContract = CompiledContract.make('board', board.app.Contract).pipe(CompiledContract.withVacantWitnesses, CompiledContract.withCompiledFileAssets(board.dir));
const real: any = await MidnightWalletProvider.build(pino({ level: 'warn' }), { walletNetworkId: 'undeployed', networkId: 'undeployed', indexer: INDEXER, indexerWS: INDEXER_WS, node: NODE_URL, nodeWS: NODE_URL.replace(/^http/, 'ws'), proofServer: PROOF, faucet: undefined }, '0'.repeat(63) + (E.SEED_NO ?? '2'));
await real.start(true); log('wallet: ready, seed', E.SEED_NO ?? '2');

// The wallet books its coins for every transaction it balances. One that never leaves is given back after its scene
// (release), as a wallet does for a refused one; without it the seed runs out of coins after five such scenes.
const native = new Map<string, unknown>(), left = new Set<string>(), sha = (tx: any) => createHash('sha256').update(tx.serialize()).digest('hex'); let made: unknown;
const finalize = real.wallet.finalizeRecipe.bind(real.wallet); real.wallet.finalizeRecipe = async (x: unknown) => (made = await finalize(x));
const release = async () => { for (const [h, tx] of native) if (!left.has(h)) await real.wallet.revertTransaction(tx); native.clear(); };
/** hold.proof / hold.wallet: the next answer of that step waits until let() is called (the work itself is done meanwhile). */
const hold: { proof?: boolean; wallet?: boolean } = {}; let let_: (() => void)[] = []; const letAll = () => { for (const f of let_) f(); let_ = []; };
let held: () => void = () => {}, handed: () => void = () => {}; const nextHeld = () => new Promise<void>((r) => { held = r; });
const late = async <T>(which: 'proof' | 'wallet', v: Promise<T>) => { if (!hold[which]) return v; hold[which] = false; const gate = new Promise<void>((r) => { let_.push(r); }); const x = await v; held(); await gate; return x; };
const hands: string[] = []; let silent = false;
const w = { supportedEras: ['v9'], getCoinPublicKey: () => real.getCoinPublicKey(), getEncryptionPublicKey: () => real.getEncryptionPublicKey(),
  balanceTx: onlyBalances((tx: any, ttl?: Date) => late('wallet', (async () => { const x = await real.balanceTx(tx, ttl); native.set(sha(x), made); return x; })())),
  submitTx: async (tx: any) => { const h = sha(tx); hands.push(h); left.add(h); handed(); const a = real.submitTx(tx); if (!silent) return a; await a; return new Promise(() => {}); } };
const proofOf = (zk: any) => { const p: any = httpClientProofProvider(PROOF, zk); return Object.assign(Object.create(p), { proveTx: (...a: any[]) => late('proof', p.proveTx(...a)) }); };
const providersOf = (zk: any) => ({ zkConfigProvider: zk, publicDataProvider: pdp, proofProvider: proofOf(zk), walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } });
const ledgerOf = async (app: any, address: string) => { const r: any = await pdp.queryContractState(address); return app.ledger(r.contractState.deserialize({ v9: ContractState }).data); };
const chain = async (address: string) => { const l = await ledgerOf(receipt.app, address); return { calls: Number(l.calls), total: Number(l.total) }; };

/** A device (one browser profile): its own store, journal and locks; tab() opens the app in it once more. */
function device(zk: any, dir?: string) {
  const db = new MemoryLevel<string, string>(), journal = dir ? new FileJournalStore(dir, 'Device-Store-Pass#2026!x') : new MemoryJournalStore(), locks = memoryLocks();
  return { journal, async tab(timing: Record<string, number> = {}) {
    const told: string[] = [], rows: any[] = [];
    const cg = await startCallGuard({ backup: 'remind', providers: providersOf(zk), name: 'x2-dev', indexerUri: INDEXER, lang: 'en', onChange: (rs) => { rows.splice(0, rows.length, ...rs); for (const r of rs) told.push(`${r.advice.code}${r.reason ? `(${r.reason})` : ''}`); } },
      { journal, liveness: nodeLiveness(), locks, password: () => 'Device-Store-Pass#2026!x', levelFactory: () => db, timing: { waitMs: 60_000, stallMs: 1_500, ...timing } });
    /** the page's cancel button, once it shows */
    const button = async (ms = 90_000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) { const r = rows.find((x) => x.cancel); if (r) return r.cancel as () => Promise<void>; } throw new Error(`no cancel button: ${told.join(', ')}`); };
    return { cg, told, rows, button };
  } };
}
const says = (r: any) => `${r.ok ? 'ok' : `${r.status}/${r.advice.code}`}${r.earlier ? `+earlier:${r.earlier.advice.code}/${r.earlier.outcome}` : ''}`;
const settle = async (cg: any) => { for (let k = 0; k < 40 && (await cg.guard.pending()).entries.some((e: any) => !e.landed && !e.refused); k++) { await sleep(2_500); await cg.recover(); } };

const rounds = Number(opt('--rounds') ?? 5); let bad = 0, n = 1; const table: Record<string, string[]> = {};
const scenes = (opt('--scenes') ?? 'proof,wallet,tabs,race,late,result,plain').split(',');
const report = (scene: string, i: number, ok: boolean, cell: string, line: string) => { if (!ok) bad++; (table[scene] ??= []).push(cell); log(`${ok ? 'PASS' : 'FAIL'} ${scene} ${i}: ${line}`); };

const first = await device(receipt.zk).tab(); const address: string = (await (deployContract as any)(first.cg.providers, { compiledContract: receiptContract, privateStateId: PSID, initialPrivateState: { steps: 0 } })).deployTxData.public.contractAddress; first.cg.stop(); log('receipt deployed', address);
for (let i = 0; i < 40; i++) { if (await pdp.queryContractState(address)) break; await sleep(1_500); }
const spec = { contractAddress: address, privateStateId: PSID, compiledContract: receiptContract };

for (let i = 1; i <= rounds; i++) for (const scene of scenes) {
  if (!['proof', 'wallet', 'tabs', 'race', 'late'].includes(scene)) continue;
  const d = device(receipt.zk), a = await d.tab(); const j = await a.cg.joinAsNew(spec, { steps: 0 }); if (!j.ok) throw new Error(j.advice.text);
  const x = BigInt(n++), y = BigInt(n++), c0 = await chain(address); hands.length = 0; const steps: string[] = []; let want = 1, sum = Number(y), ok = true; let b: any;
  if (scene === 'proof' || scene === 'wallet' || scene === 'tabs') {
    hold[scene === 'proof' ? 'proof' : 'wallet'] = true;
    const stuck = nextHeld(), press = j.contract.callTx.buy(x); await stuck;
    const cancel = await a.button(); const t = performance.now(); let next = j;
    if (scene === 'tabs') {
      b = await d.tab(); const jb = await b.cg.join(spec); if (!jb.ok) throw new Error(jb.advice.text); next = jb;
      const [e] = (await b.cg.guard.pending()).entries; const c = await b.cg.guard.cancel(e.key, { id: e.id }); steps.push(`other tab: cancelled ${c.cancelled}, freed ${c.freed}`); ok &&= c.cancelled && c.freed;
    } else await cancel();
    const r1: any = await press; steps.push(`X ${says(r1)} after ${Math.round(performance.now() - t)} ms`); ok &&= r1.status === 'not-sent' && r1.advice.code === 'cancelled' && r1.sendAgain;
    const again = scene === 'wallet'; if (again) sum = Number(x);
    const p2 = next.contract.callTx.buy(again ? x : y); await sleep(500); letAll(); // X's answer comes while the next one is being made
    steps.push(`${again ? 'X again' : 'Y'} ${says(await p2)}`);
  } else if (scene === 'race') {
    // the moment itself: the cancel starts 0-25 ms before or after the balancing answers
    hold.wallet = true; const stuck = nextHeld(), press = j.contract.callTx.buy(x); await stuck; const cancel = await a.button();
    const off = Math.round(Math.random() * 50 - 25); const go = async () => { await cancel(); };
    let p: Promise<void>; if (off < 0) { p = go(); await sleep(-off); letAll(); } else { letAll(); await sleep(off); p = go(); }
    await p; const r1: any = await press; const cancelled = !r1.ok && r1.advice.code === 'cancelled'; want = cancelled ? 0 : 1; sum = cancelled ? 0 : Number(x);
    steps.push(`cancel ${off} ms from the answer: X ${says(r1)}`); ok &&= cancelled ? hands.length === 0 : a.told.includes('cancel-too-late');
  } else {
    hold.wallet = true; const stuck = nextHeld(), press = j.contract.callTx.buy(x); await stuck; const cancel = await a.button(); const gone = new Promise<void>((r) => { handed = r; }); letAll(); await gone; await cancel(); handed = () => {};
    const r1: any = await press; steps.push(`X ${says(r1)}`); ok &&= r1.ok && a.told.includes('cancel-too-late'); sum = Number(x);
  }
  await settle(a.cg); await sleep(scene === 'race' && want === 1 ? 0 : 20_000); // a second transaction would be on chain by now
  const c1 = await chain(address), stored = (await a.cg.vault.forContract(address).get(PSID) as any).steps, calls = c1.calls - c0.calls, total = c1.total - c0.total;
  ok &&= calls === want && stored === want && total === sum && hands.length === want && (await a.cg.guard.pending()).entries.length === 0;
  report(scene, i, ok, `${calls}/${stored}`, `chain +${calls} (sum +${total}; X ${x}, Y ${y}), device ${stored}, handed over ${hands.length} | ${steps.join(' | ')} | onChange: ${a.told.join(', ')}`);
  a.cg.stop(); b?.cg.stop(); await release();
}

for (let i = 1; scenes.includes('result') && i <= rounds; i++) {
  const d = device(receipt.zk), a = await d.tab({ waitMs: 1_000 }); const j = await a.cg.joinAsNew(spec, { steps: 0 }); if (!j.ok) throw new Error(j.advice.text);
  const x = BigInt(n++), c0 = await chain(address); hands.length = 0; const want = [{ number: 1n, tag: new Uint8Array([114, 99, 112, 116]), first: true }, x * 1_000_000n];
  const r1: any = await j.contract.callTx.buy(x); const file = await a.cg.makeBackup(); a.cg.stop(); if (!file.ok) throw new Error(file.advice.text); // the page is gone
  for (let k = 0; k < 40 && (await chain(address)).calls === c0.calls; k++) await sleep(2_000); await sleep(4_000);
  const again = await d.tab(), got = again.cg.recovered.map((q) => q.result); const j2 = await again.cg.join(spec); if (!j2.ok) throw new Error(j2.advice.text);
  const told: any = await j2.contract.callTx.buy(x); // the same press again: told, not sent
  const e = await device(receipt.zk).tab(), restored = await e.cg.restoreBackup(file.file, file.code); await settle(e.cg); const there = (await e.cg.recover()).map((q) => q.result);
  const c1 = await chain(address), stored = [again, e].map(async (t) => (await t.cg.vault.forContract(address).get(PSID) as any)?.steps), steps = await Promise.all(stored), calls = c1.calls - c0.calls;
  const same = (v: unknown) => { try { deepStrictEqual(v, want); return true; } catch { return false; } };
  const ok = r1.advice?.code === 'checking' && got.length === 1 && same(got[0]) && told.status === 'already-done' && same(told.earlier?.result) && restored.ok && there.length === 1 && same(there[0]) && calls === 1 && steps.every((q) => q === 1) && hands.length === 1;
  report('result', i, ok, `${calls}/${steps.join('+')}`, `chain +${calls}, device ${steps[0]}, restored device ${steps[1]}, handed over ${hands.length} | X ${says(r1)}, page gone | opened again: ${inspect(got[0], { breakLength: Infinity })} | X again ${says(told)}, the same value ${same(told.earlier?.result)} | other device ${restored.advice.code}, the same value ${same(there[0])}`);
  again.cg.stop(); e.cg.stop(); await release();
}

if (scenes.includes('plain')) {
  const pub = { ...providersOf(board.zk), privateStateProvider: (await device(board.zk).tab()).cg.vault };
  const at: string = (await (deployContract as any)(pub, { compiledContract: boardContract })).deployTxData.public.contractAddress; log('board deployed', at);
  for (let i = 0; i < 40; i++) { if (await pdp.queryContractState(at)) break; await sleep(1_500); }
  const plain = { contractAddress: at, compiledContract: boardContract }, count = async () => { const l = await ledgerOf(board.app, at); return { posts: Number(l.posts), total: Number(l.total) }; };
  for (let i = 1; i <= rounds; i++) {
    const dir = fs.mkdtempSync('/tmp/x2-board-'), d = device(board.zk, dir); const open = async (t = {}) => { const s = await d.tab(t), j = await s.cg.join(plain); if (!j.ok) throw new Error(`${j.advice.text} ${j.error}`); return { s, press: j.contract.callTx.post as (n: bigint) => Promise<any> }; };
    const [x, y, x2, y2] = [n++, n++, n++, n++].map(BigInt), c0 = await count(); hands.length = 0; const t = performance.now();
    const a = await open(), both = await Promise.all([a.press(x), a.press(y)]); const ms = Math.round(performance.now() - t); a.s.cg.stop();
    const b = await open({ waitMs: 1_000 }); silent = true; const r1 = await b.press(x2); silent = false; b.s.cg.stop();
    const c = await open(), started = performance.now(); const [early, other] = await Promise.all([c.press(x2), c.press(y2)]); const otherMs = Math.round(performance.now() - started);
    await settle(c.s.cg); c.s.cg.stop(); const e = await open(), row = e.s.cg.recovered[0]; const told = early.status === 'already-done' ? early : await e.press(x2); const again = await e.press(x2); await settle(e.s.cg); await sleep(12_000);
    const c1 = await count(), posts = c1.posts - c0.posts, total = c1.total - c0.total, inStore = (await e.s.cg.vault.list()).entries.length + (await e.s.cg.vault.listSigningKeys()).length, open1 = (await e.s.cg.guard.pending()).entries.length;
    const ok = both.every((q) => q.ok) && r1.advice?.code === 'checking' && other.ok && ['waiting', 'already-done'].includes(early.status) && told.status === 'already-done' && again.ok && posts === 5 && total === Number(x + y + y2 + 2n * x2) && new Set(hands).size === 5 && inStore === 0 && open1 === 0;
    report('plain', i, ok, `${posts}/5`, `chain +${posts} of 5 wanted (sum +${total}), handed over ${new Set(hands).size} different transactions (${hands.length} times: the same bytes may go again, I47), in the store ${inStore}, journal ${open1} | X, Y at once: ${both.map(says).join(', ')} in ${ms} ms | X2 ${says(r1)}, page gone | opened again: X2 ${says(early)}, Y2 ${says(other)} in ${otherMs} ms | ${row ? `recovered: "${row.advice.text}" ${inspect(row.result)}, ` : ''}X2 ${says(told)}, once more ${says(again)}`);
    e.s.cg.stop(); await release(); fs.rmSync(dir, { recursive: true, force: true });
  }
}

for (const [s, v] of Object.entries(table)) log(`${s}: chain/device ${v.join(' ')}`);
log(`${scenes.length} scene(s), ${rounds} round(s) each, ${bad} failed`);
process.exit(bad ? 1 : 0);
