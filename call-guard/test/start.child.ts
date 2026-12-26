// Child process for test/start.kill.ts: one "tab" of a DApp on the start path, its storage on disk (the Level store in
// classic-level folders, the journal in files, the fake chain in a JSON file), so a SIGKILL or a clean exit (a reload)
// leaves what a closed tab leaves. Prints one JSON line per step.
//   node test/start.child.ts <dir> setup|cut|precut|reload|resume|other
// resume: the person opens the page again and presses the same button (vote 'yes'); held once if that landed before (I50), so the
// press after it is printed too. other: the same page, but another button (vote 'no').
import path from 'node:path';
import { ClassicLevel } from 'classic-level';
import { startCallGuard } from '../start/index.ts';
import { FileJournalStore, nodeLiveness } from '../src/index.ts';
import { memoryLocks } from '../vault/index.ts';
import { ADDR, PSID, PW, fileWorld, edit, fakeChain, fakeProviders, fakeSdk, fakeFind, type Hooks } from './start.fixture.ts';

const [dir, mode] = process.argv.slice(2);
const io = fileWorld(path.join(dir, 'chain.json'));
const say = (o: unknown) => console.log(JSON.stringify(o));
const hooks: Hooks = {};
if (mode === 'cut') hooks.afterSubmit = () => { say({ step: 'node-accepted' }); process.kill(process.pid, 'SIGKILL'); };
if (mode === 'precut') hooks.nextState = () => { say({ step: 'proving' }); process.kill(process.pid, 'SIGKILL'); }; // killed while building / proving
if (mode === 'reload') edit(io, (w) => { w.landOnSubmit = false; });

const cg = await startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'kill-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' }, {
  journal: new FileJournalStore(path.join(dir, 'journal'), PW), liveness: nodeLiveness(), locks: memoryLocks(),
  levelFactory: (name: string) => new ClassicLevel(path.join(dir, 'level', name), { createIfMissing: true }),
  password: () => PW, chain: fakeChain(io), sdk: fakeSdk(io, hooks), find: fakeFind(),
  timing: { waitMs: 80, pollMs: 5, ttlMarginMs: 1_000, watchMinMs: 60_000 },
});
say({ step: 'recovered', recovered: cg.recovered.map((r) => ({ outcome: r.outcome, code: r.advice.code, kind: r.advice.kind, sendAgain: r.sendAgain })) });
const SPEC = { contractAddress: ADDR, privateStateId: PSID, compiledContract: { name: 'Voting' } };
const state = async () => cg.vault.forContract(ADDR).get(PSID);

if (mode === 'setup') {
  const j = await cg.join(SPEC);
  say({ step: 'join', ok: j.ok, code: j.ok ? null : j.advice.code });
  const n = await cg.joinAsNew(SPEC, { votes: 0, secret: 'device-1' });
  say({ step: 'joinAsNew', ok: n.ok, state: await state() });
} else {
  const j = await cg.join(SPEC);
  if (!j.ok) { say({ step: 'join', ok: false, code: j.advice.code }); process.exit(2); }
  const press = async (step: string) => {
    const t = performance.now(); const r = await j.contract.callTx.vote(mode === 'other' ? 'no' : 'yes');
    say({ step, ok: r.ok, ...(r.ok ? { status: r.result.status, earlier: r.earlier?.outcome ?? null } : { status: r.status, code: r.advice.code, kind: r.advice.kind, sendAgain: r.sendAgain }), state: await state(), open: (await cg.guard.pending()).entries.length, ms: Math.round(performance.now() - t) });
    return r;
  };
  const r = await press('call');
  if (!r.ok && r.status === 'already-done') await press('again');
}
await cg.stop();
process.exit(0);
