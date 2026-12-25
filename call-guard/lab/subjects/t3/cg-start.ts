// T3 arm CG "cg-start": the START path of the PINNED package (docs/START.md, the first code block, 29 lines), default settings, and a
// simulated person who does only what the ONE default recommendation says. The package is loaded from the unpacked tgz in
// lab/subjects/t3/node_modules (by path: inside call-guard/ the bare name resolves to the working tree itself).
//
// Backup and restore were ADDED TO THE PACKAGE (R8) AFTER THE ACCEPTANCE ROUND HAD SHOWN THESE CELLS FAILING: with no backup in
// the start path, all 38 "*.backup-import" cells were lost, 380/380 (docs/gate3/ACCEPTANCE-RC3-R2.md, "범위 밖 38칸"). This
// file only maps the new START.md lines; a result in those cells is a result after a known failure, not a first look.
//
// START.md line                                                        here
//   1  import { startCallGuard } from '@proof-kit/call-guard/start'     the import below, from the tgz's dist/start/index.js
//   2  let joined, sending, checking = false                            nothing here: `last` and `j` below are what the person knows
//   3  button(): off while not joined, sending or checking              call(): not joined, or told to wait -> the person cannot press; one call at a time
//   4  startCallGuard({ providers, name, indexerUri, onBackup, onChange })  start(): the same five options, nothing else
//        onBackup: (a) => backupNotice(a?.text)                         shown beside the backup button. It asks for a backup file; WHEN a file is made is the scene's to say
//                                                                       (exportBackup), so the person never presses the button by themselves here
//   5  onChange: show(r.advice.text, r.acknowledge) for kind 'show'     see(rs): the person hears what became of the request they were told to wait for, and heard(rs): presses "OK" beside it
//   6    cancelButton.onclick / hidden                                  nothing here: the simulated person waits for the wallet and never presses "cancel" (it is shown only
//                                                                       for a request that was not handed over for a minute)
//   7    checking = rs.some((r) => r.advice.kind === 'auto'); button()  see(rs): `last` is dropped (the button is back) once nothing of it is being checked. The watch calls it; look() calls see()
//                                                                       with the same rows, because in the lab the watch is slowed (below)
//   8  .catch((e) => { show(e.advice?.text ...); throw e; })            open(): a start that throws is shown; the app is loaded again at the next call / recover
//   9  for (const r of cg.recovered) show(r.advice.text, r.acknowledge)  recover(), first time after open: the outcomes of cg.recovered; "OK" is pressed beside each that has it
//  10  const spec = { contractAddress, privateStateId, compiledContract }   spec
//  11  let voting = await cg.join(spec); joined = voting.ok; ... show(voting.advice.text)   start(): j = await s.join(spec); told: the person hears j.advice (one sentence) and does what it says
//  13  if (!voting.ok) return                                           call(): not joined -> ok: false, nothing sent
//  14  sending = true; button(); show('Sending. ...')                   nothing here
//  15  const r = await voting.contract.callTx.vote(choice)              call(): j.contract.callTx[circuit](...args)
//  16  sending = false; checking = !r.ok && r.advice.kind === 'auto'    call(): last = r. The button is on after a 'show', but a person who was told not to repeat THIS request (sendAgain false, not
//                                                                       already-done) does not press it again: the sentence is what the person follows
//  17  if (!r.ok) return show(r.advice.text)                            last = r (one sentence)
//  18  show(r.earlier ? ... : 'Done.')                                  call(): ok: true all the same; what became of an earlier request is one more sentence, and the person presses nothing for it here
//  19  return r.result                                                  call(): ok: true
//  21  onBackupButton() { const b = await cg.makeBackup(); show(b.advice.text); if (b.ok) { saveFile(b.file); showCode(b.code); } }
//                                                                       exportBackup(): the person presses it when the scene says so and keeps the file and the code. No file
//                                                                       (b.ok false) -> it throws what the person was told; pressed once, as every button here
//  22  onRestoreButton(file, code) { cg.restoreBackup(file, code) ...; voting = await cg.join(spec) ... }
//                                                                       importBackup(): the person picks the file and types the code, once. This is what the advice of an empty device
//                                                                       says first ("If you have taken part before, restore your backup file first")
//  26  onNewParticipantButton() { voting = await cg.joinAsNew(spec, freshPrivateState()) ... }
//                                                                       pressed only when this account takes part in this contract for the FIRST time in the run
//                                                                       (a true new participant). On a second, empty device the advice is "restore your backup file first; join
//                                                                       as new only if this is really your first time": without a file the person does not press it
// advice.kind 'auto' (START.md: the app may look at the chain, the watch does the same): the person waits, the app looks;
// when their own call turns out saved it is done (no second press), once it cannot land any more they press again.
// Any other 'show' with sendAgain false: they stop. No resolve(), no discard(), nothing of ./portable by hand.
// The string the bench carries from one device to the other holds what a person carries: { file, code }.
//
// StartEnvironment (START.md: "tests, the lab or a Node script put in place of the browser's own pieces") gets only what a
// browser gives and Node does not: the journal file (IndexedDB), locks (Web Locks: one set per device storage, as B4's
// lock), process liveness, the Level backend, the device secret, and the chain reader through the lab's proxy (the same
// reader over a gated fetch). Timing: DEVNET none (every default of the package); LAB the lab's own numbers (ctx.timing,
// as every arm) and watchMinMs 60 s (the built-in watch runs by the wall clock and would race the fake chain's clock).
// LAB only: sdk = the lab's fake SDK plus txBytes / fromBytes (the default SDK has both; B4's pipeline hook has the same
// encode / decode), find = its private-state step.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as pkg from './node_modules/@proof-kit/call-guard/dist/src/index.js';
import * as pkgVault from './node_modules/@proof-kit/call-guard/dist/vault/index.js';
import { startCallGuard } from './node_modules/@proof-kit/call-guard/dist/start/index.js';
import { decode, encode } from './node_modules/@proof-kit/call-guard/dist/src/seal.js';
import type { LabContext, LabSubject } from '../../engine/contract.ts';
import { kvLevelFactory, LAB_STORE_PASSWORD } from '../level-kv.ts';

/** The lab's journal password (lab/engine/reference/node.ts LAB_JOURNAL_PASSWORD; repeated so this file loads no src). */
const LAB_JOURNAL_PASSWORD = 'lab-journal-password-not-secret';
/** Where the package was loaded from (the result records it: must be lab/subjects/t3/node_modules). */
export const CG_PACKAGE_DIR = fileURLToPath(new URL('./node_modules/@proof-kit/call-guard/', import.meta.url));

const LOCKS = new Map<string, any>();
/** The device's second place for its values (./start/copies.ts keeps them in an IndexedDB of its own): a store of this lab device. */
const copiesOf = (storage: any) => {
  const kv = storage.kv('copies'), read = async (k: string) => { const v = await kv.get(k); return v === undefined || v === null ? null : decode<any>(String(v)); };
  return { get: (k: string) => read(k), kept: (k: string) => read(`${k}#kept`), async put(k: string, c: unknown, kept?: unknown) { await kv.set(k, encode(c)); if (kept) await kv.set(`${k}#kept`, encode(kept)); else if (kept === null) await kv.delete(`${k}#kept`); } };
};
const locksOf = (id: string) => { let l = LOCKS.get(id); if (!l) LOCKS.set(id, (l = pkgVault.memoryLocks())); return l; };
const joinedOnce = new Set<string>(); // run|contract|account that ever took part: the first join is a true new participant
const te = new TextEncoder(), td = new TextDecoder();

export interface CgStartEnv {
  stateHash(s: unknown): string;
  name?: string;
  /** devnet: the real compiled contract, first state and indexer URL; the package's own SDK, find and timing are used. */
  devnet?: { compiledContract: unknown; initial: unknown; indexerUri: string };
}

export function cgStartSubject(env: CgStartEnv): LabSubject & { ownJoin: true } {
  return {
    name: env.name ?? 'cg-start', ownJoin: true,
    caps: { journal: true, durableStore: true, backup: true, tabs: true },
    async open(ctx: LabContext) {
      const { address, privateStateId } = ctx.contract;
      const spec = { contractAddress: address, privateStateId, compiledContract: env.devnet ? env.devnet.compiledContract : {} };
      const freshPrivateState = () => (env.devnet ? structuredClone(env.devnet.initial) : { count: 0n, secret: ctx.marker, sk: te.encode(`sk:${ctx.marker}`) });
      const who = `${path.dirname(ctx.storage.dir)}|${address}|${ctx.scope}`; // one run = one folder (devnet) / one contract (lab)
      let s: any; let j: any; let shownFirst = false;
      let last: any; let ownDone = false;
      const lab = () => ({
        chain: { ...ctx.providers.indexer, anchor: async () => ({ height: 0, blockHash: 'lab-fake-chain', chainTime: (await ctx.providers.indexer.observe([])).time.toISOString() }) },
        sdk: { ...ctx.sdk, txBytes: (tx: any) => te.encode(JSON.stringify(tx)), fromBytes: (b: Uint8Array) => JSON.parse(td.decode(b)) },
        // the lab's find does the private-state step only; the handle it lacks (era, callTx) is added for wrap()
        find: async (p: any, o: any) => ({ ...(await ctx.sdk.findDeployedContract!({ ...p, privateStateProvider: p.privateStateProvider }, o)), era: ctx.sdk.era ?? 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: { [ctx.contract.circuitId]: async () => { throw new Error('unguarded'); } }, deployTxData: { era: ctx.sdk.era ?? 'v9', private: {}, public: { contractAddress: o.contractAddress } } }),
        timing: { waitMs: ctx.timing.waitMs, pollMs: ctx.timing.pollMs, ttlMarginMs: ctx.timing.ttlMarginMs, watchMinMs: 60_000 },
      });
      /** START.md lines 5 and 9: a sentence that comes with acknowledge() has an "OK" button beside it; the person reads it and presses it. */
      const heard = async (rs: any[]) => { for (const r of rs) if (r.advice.kind === 'show') await r.acknowledge?.(); };
      const start = async () => {
        if (!s) {
          const providers = env.devnet ? ctx.providers : { ...ctx.providers, walletProvider: { ...ctx.providers.walletProvider, getCoinPublicKey: () => ctx.scope }, config: { networkId: ctx.network.networkId } };
          s = await startCallGuard({ providers, name: 't3-dapp', indexerUri: env.devnet?.indexerUri ?? 'http://lab.invalid', lang: 'en', onBackup: () => { /* the sentence beside the backup button */ }, onChange: (rs: any[]) => { if (last) see(rs); void heard(rs); } }, {
            journal: new pkg.FileJournalStore(path.join(ctx.storage.dir, 'journal'), LAB_JOURNAL_PASSWORD), liveness: pkg.nodeLiveness(), locks: locksOf(ctx.storage.id),
            levelFactory: kvLevelFactory(ctx.storage), password: () => LAB_STORE_PASSWORD,
            ...(env.devnet ? { chain: ctx.providers.indexer as any } : lab() as any),
            // injection points 6 and 7 (E5): around the store the guard writes through. `store` and `copies` are in 0.1.1-rc3's final pack
            store: (vault: any) => new Proxy(vault, { get: (t: any, k) => (k === 'forContract' ? (a: string) => { const raw = vault.forContract(a); return Object.assign(Object.create(raw), ctx.instrumentStore(raw)); } : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }),
            copies: copiesOf(ctx.storage),
          });
        }
        if (!j?.ok) {
          const first = !joinedOnce.has(who);
          j = await s.join(spec);
          if (!j.ok && j.advice.code === 'state-missing' && first) j = await s.joinAsNew(spec, freshPrivateState());
          if (j.ok) joinedOnce.add(who);
        }
        return s;
      };
      try { await start(); } catch { /* shown; the app is loaded again later: call() / recover() start again */ }
      const see = (rs: any[]) => {
        if (!last) return;
        if (last.advice.code === 'previous-call-open') { if (!rs.some((r) => r.advice.kind === 'auto')) last = undefined; return; }
        if (last.advice.kind !== 'auto') return;
        if (rs.some((r) => r.advice.code === 'saved' || r.advice.code === 'refused-landed')) { ownDone = true; last = undefined; }
        else if (rs.some((r) => r.sendAgain) || !rs.length) last = undefined;
      };
      /**
       * What recover() came to, as START.md's app takes it (lines 7 and 9): the button is off only while a row's advice is 'auto'. An open
       * request the person may press again ('show' with sendAgain: the wallet refused it, or it came with a backup and is not on the chain, I152) is not waited for, so it is not said as 'pending'.
       */
      const word = (r: any) => (r.outcome === 'pending' && r.advice.kind === 'show' && r.sendAgain ? 'press-again' : String(r.outcome));
      const look = async () => { const x = await start(); const rs = await x.recover(); see(rs); await heard(rs); return rs; };
      return {
        async call(circuit, args) {
          try {
            await start();
            if (last && last.advice.kind === 'auto') await look();
            if (ownDone) { ownDone = false; return { ok: true }; }
            if (last && !last.sendAgain && last.status !== 'already-done') return { ok: false, error: `person: told ${last.advice.code}, does not press` };
            if (!j.ok) return { ok: false, error: `person: told ${j.advice.code}, does not press` };
            const r = await j.contract.callTx[circuit](...args);
            if (r.ok) { last = undefined; return { ok: true }; }
            last = r;
            return { ok: false, error: `start: ${r.status}/${r.advice.code} sendAgain=${r.sendAgain}` };
          } catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` }; }
        },
        async recover() {
          const x = await start();
          if (!shownFirst) { shownFirst = true; if (x.recovered.length) { await heard(x.recovered); return { outcomes: x.recovered.map(word) }; } }
          return { outcomes: (await look()).map(word) };
        },
        // E9: the default recommendation never decides for the person; all they get is the sentence (counted as a person step)
        async resolve() { const rs = s ? await s.recover().catch(() => []) : []; return { actions: [...rs.map((r: any) => `told-${r.advice.code}`), ...(j && !j.ok ? [`told-${j.advice.code}`] : [])] }; },
        async exportBackup() {
          const b: any = await (await start()).makeBackup();
          if (!b.ok) throw new Error(`person: told ${b.advice.code}, no file`);
          return JSON.stringify({ file: await b.file.text(), code: b.code });
        },
        async importBackup(kept) {
          const { file, code } = JSON.parse(kept);
          const x = await start(); const r: any = await x.restoreBackup(new Blob([file]), code);
          j = await x.join(spec); if (j.ok) joinedOnce.add(who);
          return { verdicts: (r.report?.rows ?? []).filter((q: any) => !q.target?.signingKey).map((q: any) => String(q.verdict)), outcomes: (r.report?.rows ?? []).filter((q: any) => q.verdict === 'carried' && q.outcome).map((q: any) => String(q.outcome)) };
        },
        async stateHash(_a, id) {
          if (!s) try { await start(); } catch { return null; }
          const v: any = s ? await s.vault.forContract(address).get(id) : null;
          return v === null || v === undefined || (!env.devnet && v.count === 0n) ? null : env.stateHash(v);
        },
        // E12. Two kinds of writer: another program over the same store (scene 25, T-outside-*: a device that is opened only to
        // write), and this very app writing over its own state (H13), which has nothing but what START.md gives it: cg.vault.
        // There a write the store refuses (VaultUnreadOverwriteError, I83) is an error in the app, and nothing is written.
        async labSetState(v) {
          const other = !s, { vault } = await start();
          if (other) return void await Object.getPrototypeOf(vault).forContract(address).set(privateStateId, v);
          try { await vault.forContract(address).set(privateStateId, v); } catch (e) { if ((e as Error)?.name !== 'VaultUnreadOverwriteError') throw e; }
        },
        async join() { try { await start(); } catch (e: any) { return { ok: false, word: 'join-refused', error: String(e?.message ?? e).slice(0, 120) }; } return j.ok ? { ok: true } : { ok: false, word: j.advice.code, error: String(j.advice.text).slice(0, 120) }; }, // E13
        async close() { s?.stop(); },
      };
    },
  };
}
