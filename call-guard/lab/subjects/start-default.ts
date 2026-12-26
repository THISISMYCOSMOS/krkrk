// lab subjects for the START path (ACCEPT-RC3 A4): start/index.ts as docs/START.md wires it, driven by a simulated person
// who does only what the ONE default recommendation says. Test code (independent acceptance run), no product code.
//   node lab/cli.ts lab --bench --subject-module lab/subjects/start-default.ts --subjects start-default --out DIR
//   start-default  the person follows the advice to the letter: told "no private data on this device, bring it from the other
//                  device or a backup", they do not press "I am new here" (except the very first time on this contract)
//   start-new      the same person, but in that one case presses "I am new here" (joinAsNew)
// The rules of that person (START.md's code: sendButton.disabled = !r.ok && !r.sendAgain && r.status !== 'already-done'):
//   ok -> done. sendAgain true -> presses again. kind 'auto' -> advice.run(), waits; when their own call turns out saved it
//   is done (no second press); once it did not land / the earlier call is settled, presses again. Any other 'show' -> stops
//   (told to tell the app's team): no resolve(), no discard(). A reopened app starts with the button enabled again.
// Backup (added to the start path after ACCEPTANCE-RC3-R2 had lost all 38 "*.backup-import" cells, 380/380): the person presses
// START.md's backup button when the scene says so, keeps { file, code }, and on the other device picks the file, types the
// code and joins again (onBackupButton, onRestoreButton; the same mapping as lab/subjects/t3/cg-start.ts).
// StartEnvironment fills what a browser gives (journal file, locks, Level backend, password), as the other lab adapters do.
// The built-in watch is slowed (watchMinMs) so it does not race the lab's fake clock: its effect is NOT measured here.
import path from 'node:path';
import * as cg from '../../src/index.ts';
import { memoryLocks } from '../../vault/index.ts';
import { startCallGuard, type StartSession, type JoinResult, type CallOutcome } from '../../start/index.ts';
import { LAB_JOURNAL_PASSWORD } from '../engine/reference/node.ts';
import type { LabContext, LabSubject } from '../engine/contract.ts';
import { kvLevelFactory, LAB_STORE_PASSWORD } from './level-kv.ts';

const joinedOnce = new Set<string>(); // contract|account that ever took part: the first join is a true new participant
const opened = new Set<string>(); // storage ids a session was opened on (START_NOWATCH only)
const te = new TextEncoder();

function startSubject(name: string, pressesNew: boolean): LabSubject {
  return {
    name, caps: { journal: true, durableStore: true, backup: true, tabs: true },
    async open(ctx: LabContext) {
      const { address, privateStateId } = ctx.contract;
      const spec = { contractAddress: address, privateStateId, compiledContract: {} };
      const who = `${address}|${ctx.scope}`;
      let s: StartSession | undefined; let j: JoinResult | undefined; let shownFirst = false;
      let last: Extract<CallOutcome, { ok: false }> | undefined; let ownDone = false;
      const start = async () => {
        if (!s) {
          s = await startCallGuard({ backup: 'remind', providers: { ...ctx.providers, walletProvider: { ...ctx.providers.walletProvider, getCoinPublicKey: () => ctx.scope }, config: { networkId: ctx.network.networkId } }, name: `lab-${ctx.storage.id}`.replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 64), indexerUri: 'http://lab.invalid', lang: 'en' }, {
            journal: new cg.FileJournalStore(path.join(ctx.storage.dir, 'journal'), LAB_JOURNAL_PASSWORD), liveness: cg.nodeLiveness(), locks: memoryLocks(),
            levelFactory: kvLevelFactory(ctx.storage), password: () => LAB_STORE_PASSWORD,
            chain: { ...ctx.providers.indexer, anchor: async () => ({ height: 0, blockHash: 'lab-fake-chain', chainTime: (await ctx.providers.indexer.observe([])).time.toISOString() }) } as any,
            sdk: ctx.sdk as any,
            // the lab's find does the private-state step only; the handle it lacks (era, callTx) is added for wrap()
            find: async (p, o) => ({ ...(await ctx.sdk.findDeployedContract!({ ...p, privateStateProvider: p.privateStateProvider }, o)), era: ctx.sdk.era ?? 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: { [ctx.contract.circuitId]: async () => { throw new Error('unguarded'); } }, deployTxData: { era: ctx.sdk.era ?? 'v9', private: {}, public: { contractAddress: o.contractAddress } } }),
            timing: { waitMs: ctx.timing.waitMs, pollMs: ctx.timing.pollMs, ttlMarginMs: ctx.timing.ttlMarginMs, watchMinMs: 60_000 },
          });
          if (process.env.START_NOWATCH && (process.env.START_NOWATCH === 'cut') === !opened.has(ctx.storage.id)) s.stop(); // check only: whose watch makes a streak of 'busy'? 'cut' = the first session's (a dead page in a real browser, still alive in this process), 'reopened' = the later ones'
          opened.add(ctx.storage.id);
          // injection points 6 and 7 (E5): the guard reads session.providers.privateStateProvider at each use
          const vault = s.vault as any;
          s.providers.privateStateProvider = new Proxy(vault, { get: (t, k) => (k === 'forContract' ? (a: string) => ctx.instrumentStore(vault.forContract(a)) : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) });
        }
        if (!j?.ok) {
          const first = !joinedOnce.has(who);
          j = await s.join(spec);
          if (!j.ok && j.advice.code === 'state-missing' && (first || pressesNew)) j = await s.joinAsNew(spec, { count: 0n, secret: ctx.marker, sk: te.encode(`sk:${ctx.marker}`) });
          if (j.ok) joinedOnce.add(who);
        }
        return s;
      };
      try { await start(); } catch { /* the app is reloaded later: call() / recover() start again */ }
      const see = (rs: { outcome: string; sendAgain: boolean; advice: { kind: string; code: string } }[]) => {
        if (!last) return;
        if (last.advice.code === 'previous-call-open') { if (!rs.some((r) => r.advice.kind === 'auto')) last = undefined; return; }
        if (last.advice.kind !== 'auto') return;
        if (rs.some((r) => r.advice.code === 'saved' || r.advice.code === 'refused-landed')) { ownDone = true; last = undefined; }
        else if (rs.some((r) => r.sendAgain) || !rs.length) last = undefined;
      };
      const look = async () => { const x = await start(); const rs = await x.recover(); see(rs); return rs; };
      return {
        async call(circuit, args) {
          try {
            await start();
            if (last && last.advice.kind === 'auto') await look();
            if (ownDone) { ownDone = false; return { ok: true }; }
            if (last && !last.sendAgain && last.status !== 'already-done') return { ok: false, error: `person: told ${last.advice.code}, does not press` };
            if (!j!.ok) return { ok: false, error: `person: told ${j!.advice.code}, does not press` };
            const r = await j!.contract.callTx[circuit](...args);
            if (r.ok) { last = undefined; return { ok: true }; }
            last = r;
            return { ok: false, error: `start: ${r.status}/${r.advice.code} sendAgain=${r.sendAgain}` };
          } catch (e: any) { return { ok: false, error: `${e?.name ?? 'Error'}: ${String(e?.message ?? e).slice(0, 120)}` }; }
        },
        async recover() {
          const x = await start();
          if (!shownFirst) { shownFirst = true; if (x.recovered.length) return { outcomes: x.recovered.map((r) => String(r.outcome)) }; }
          return { outcomes: (await look()).map((r) => String(r.outcome)) };
        },
        // E9: the default recommendation never decides for the person; all they get is the sentence
        async resolve() { const rs = s ? await s.recover().catch(() => []) : []; return { actions: [...rs.map((r) => `told-${r.advice.code}`), ...(j && !j.ok ? [`told-${j.advice.code}`] : [])] }; },
        async exportBackup() {
          const b = await (await start()).makeBackup();
          if (!b.ok) throw new Error(`person: told ${b.advice.code}, no file`);
          return JSON.stringify({ file: await b.file.text(), code: b.code });
        },
        async importBackup(kept) {
          const { file, code } = JSON.parse(kept) as { file: string; code: string };
          const x = await start(); const r = await x.restoreBackup(new Blob([file]), code);
          j = await x.join(spec); if (j.ok) joinedOnce.add(who);
          const rows = (r.report?.rows ?? []) as { target?: { signingKey?: boolean }; verdict: string; outcome?: string }[];
          return { verdicts: rows.filter((q) => !q.target?.signingKey).map((q) => String(q.verdict)), outcomes: rows.filter((q) => q.verdict === 'carried' && q.outcome).map((q) => String(q.outcome)) };
        },
        async stateHash(_a, id) { const v: any = s ? await s.vault.forContract(address).get(id) : null; return v === null || v === undefined || v.count === 0n ? null : cg.stateHash(v); },
        async labSetState(v) { await (await start()).vault.forContract(address).set(privateStateId, v); }, // E12
        async join() { try { await start(); } catch (e: any) { return { ok: false, word: 'join-refused', error: String(e?.message ?? e).slice(0, 120) }; } return j!.ok ? { ok: true } : { ok: false, word: j!.advice.code, error: j!.advice.text.slice(0, 120) }; }, // E13
        async close() { s?.stop(); },
      };
    },
  };
}

export const subjects: Record<string, LabSubject> = { 'start-default': startSubject('start-default', false), 'start-new': startSubject('start-new', true) };
