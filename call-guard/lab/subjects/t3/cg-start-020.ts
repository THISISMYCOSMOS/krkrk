// T3 arm CG "cg-start-020": the same app code as ./cg-start.ts (sealed, not changed: docs/gate3/SEALS.md), over call-guard 0.2.0, whose new
// default would stop the first request. backup: 'remind' is what an app that moves up from 0.1.1 writes to keep what it had.
// With env.first it is ./cg-start-020-first.ts. What the person does, line by line of docs/START.md, is in the head of ./cg-start.ts.
// What differs from that file: the package (this working tree, or CG_020_DIST), `backup`, and for `first` a store, the key of the
// backups and the backup screen. The key is in this process's memory: `first` runs in the in-process runner (fake), not in the kill runner.
// NOT a measurement and not sealed: run it with --subject-module lab/subjects/t3/index-020.ts.
import path from 'node:path';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import type { BackupStore } from '../../../start/index.ts';
import type { LabContext, LabSubject } from '../../engine/contract.ts';
import { kvLevelFactory, LAB_STORE_PASSWORD } from '../level-kv.ts';

/** The lab's journal password (lab/engine/reference/node.ts LAB_JOURNAL_PASSWORD; repeated so this file loads no src). */
const LAB_JOURNAL_PASSWORD = 'lab-journal-password-not-secret';
/** Where the package was loaded from (a result has to record it): CG_020_DIST, the dist/ folder of an unpacked tgz, or else this working tree. */
export const CG_020_FROM = process.env.CG_020_DIST ? pathToFileURL(path.resolve(process.env.CG_020_DIST) + path.sep) : new URL('../../../', import.meta.url);
const load = (f: string): Promise<any> => import(new URL(`${f}.${process.env.CG_020_DIST ? 'js' : 'ts'}`, CG_020_FROM).href);
const [pkg, pkgVault, { startCallGuard }, { decode, encode }] = await Promise.all(['src/index', 'vault/index', 'start/index', 'src/seal'].map(load));

const LOCKS = new Map<string, any>();
/** The device's second place for its values (./start/copies.ts keeps them in an IndexedDB of its own): a store of this lab device. */
const copiesOf = (storage: any) => {
  const kv = storage.kv('copies'), read = async (k: string) => { const v = await kv.get(k); return v === undefined || v === null ? null : decode(String(v)); };
  return { get: (k: string) => read(k), kept: (k: string) => read(`${k}#kept`), async put(k: string, c: unknown, kept?: unknown) { await kv.set(k, encode(c)); if (kept) await kv.set(`${k}#kept`, encode(kept)); else if (kept === null) await kv.delete(`${k}#kept`); } };
};
const locksOf = (id: string) => { let l = LOCKS.get(id); if (!l) LOCKS.set(id, (l = pkgVault.memoryLocks())); return l; };
const joinedOnce = new Set<string>(); // run|contract|account that ever took part: the first join is a true new participant
const te = new TextEncoder(), td = new TextDecoder();

/** The app's own server for the backups (docs/BACKUP-STORE.md), one per run: a file each, version = how often it was written. */
const shelfOf = (dir: string): BackupStore => {
  const at = (id: string) => path.join(dir, `${id}.json`), read = async (id: string) => { try { return JSON.parse(await readFile(at(id), 'utf8')) as { text: string; version: string }; } catch { return null; } };
  return {
    get: read,
    put: async (id, text, o) => { await mkdir(dir, { recursive: true }); const was = await read(id); if (o?.ifVersion !== undefined && (was?.version ?? null) !== o.ifVersion) return { ok: false, conflict: true }; const version = String(Number(was?.version ?? 0) + 1); await writeFile(at(id), JSON.stringify({ text, version })); return { ok: true, version }; },
  };
};
/** The browser keeps the key of the backups in IndexedDB, where it cannot be read out: here in the memory of this process, by device. */
const KEYS = new Map<string, any>();

export interface CgStartEnv {
  /** backup: 'first' with a store; else backup: 'remind'. */
  first?: boolean;
  stateHash(s: unknown): string;
  name?: string;
  /** devnet: the real compiled contract, first state and indexer URL; the package's own SDK, find and timing are used. */
  devnet?: { compiledContract: unknown; initial: unknown; indexerUri: string };
}

export function cgStart020Subject(env: CgStartEnv): LabSubject & { ownJoin: true } {
  return {
    name: env.name ?? (env.first ? 'cg-start-020-first' : 'cg-start-020'), ownJoin: true,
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
      /** The backup screen, once, by the person who takes part for the first time: before the scene has done anything. */
      const ready = async () => {
        const b = await s.setUpBackup(); if (!b.ok) throw new Error(`person: told ${b.advice.code}, no backup`);
        if (!b.confirmed) { const c = await s.confirmCode(b.code.split('-')[s.codeQuestion().group - 1]); if (!c.ok) throw new Error(`person: told ${c.advice.code}, code not taken`); }
      };
      const start = async () => {
        if (!s) {
          const providers = env.devnet ? ctx.providers : { ...ctx.providers, walletProvider: { ...ctx.providers.walletProvider, getCoinPublicKey: () => ctx.scope }, config: { networkId: ctx.network.networkId } };
          s = await startCallGuard({ providers, name: 't3-dapp', indexerUri: env.devnet?.indexerUri ?? 'http://lab.invalid', lang: 'en', onBackup: () => { /* the sentence beside the backup button */ }, ...(env.first ? { backup: 'first', backupStore: shelfOf(path.join(path.dirname(ctx.storage.dir), 'backup-store', address.slice(-16))), onBackupNeeded: () => { /* ready() was done before; a press that is stopped all the same says so */ } } : { backup: 'remind' }), onChange: (rs: any[]) => { if (last) see(rs); void heard(rs); } }, {
            journal: new pkg.FileJournalStore(path.join(ctx.storage.dir, 'journal'), LAB_JOURNAL_PASSWORD), liveness: pkg.nodeLiveness(), locks: locksOf(ctx.storage.id),
            levelFactory: kvLevelFactory(ctx.storage), password: () => LAB_STORE_PASSWORD,
            ...(env.devnet ? { chain: ctx.providers.indexer as any } : lab() as any),
            // injection points 6 and 7 (E5): around the store the guard writes through. `store` and `copies` are in 0.1.1-rc3's final pack
            store: (vault: any) => new Proxy(vault, { get: (t: any, k) => (k === 'forContract' ? (a: string) => { const raw = vault.forContract(a); return Object.assign(Object.create(raw), ctx.instrumentStore(raw)); } : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }),
            copies: copiesOf(ctx.storage), keys: { get: async () => KEYS.get(`${ctx.storage.id}|${ctx.scope}`) ?? null, set: async (k: any) => { KEYS.set(`${ctx.storage.id}|${ctx.scope}`, k); } },
          });
        }
        if (!j?.ok) {
          const first = !joinedOnce.has(who);
          j = await s.join(spec);
          if (!j.ok && j.advice.code === 'state-missing' && first) j = await s.joinAsNew(spec, freshPrivateState());
          if (j.ok && first && env.first) await ready();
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
          return JSON.stringify({ file: env.first ? null : await b.file.text(), code: b.code }); // first: the person has the code, the store has the backup
        },
        async importBackup(kept) {
          const { file, code } = JSON.parse(kept);
          const x = await start(); const r: any = await x.restoreBackup(file === null ? null : new Blob([file]), code);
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
