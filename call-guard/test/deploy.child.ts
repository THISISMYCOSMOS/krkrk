// Child process for test/deploy.kill.ts: one page of a DApp that deploys a contract, its storage on disk (the vault in
// classic-level folders, both journals in files, the fake chain in a JSON file), so that a SIGKILL leaves what a closed tab
// leaves. Prints one JSON line per step; what was made for a deployment goes to <dir>/made.jsonl before anything else.
//   node test/deploy.child.ts <dir> deploy | recover | press  [moment to be killed at]
import path from 'node:path';
import { appendFileSync } from 'node:fs';
import { ClassicLevel } from 'classic-level';
import { startCallGuard } from '../start/index.ts';
import { FileJournalStore, nodeLiveness } from '../src/index.ts';
import { memoryLocks } from '../vault/index.ts';
import { PW, fileWorld, edit, fakeFind, fakeProviders, type Hooks, rawVault } from './start.fixture.ts';
import { SPEC, PSID, block, buildDeploy, chainOf, sdkOf, type Made } from './deploy.fixture.ts';

const [dir, mode, moment] = process.argv.slice(2);
const io = fileWorld(path.join(dir, 'chain.json')), say = (o: unknown) => console.log(JSON.stringify(o));
const die = (at: string) => { if (at === moment) { say({ step: 'killed', at }); process.kill(process.pid, 'SIGKILL'); } };
const made: Made[] = [], push = made.push.bind(made); made.push = (m: Made) => { appendFileSync(path.join(dir, 'made.jsonl'), JSON.stringify(m) + '\n'); return push(m); };
const hooks: Hooks = { beforeSubmit: () => die('journaled'), afterSubmit: () => die('handed over') };
if (mode === 'deploy') edit(io, (w) => { w.landOnSubmit = moment === 'handed over'; });
const sdk = sdkOf(io, hooks);

const cg = await startCallGuard({ backup: 'remind', providers: fakeProviders(io, hooks), name: 'kill-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en' }, {
  journal: new FileJournalStore(path.join(dir, 'journal'), PW), deployJournal: new FileJournalStore(path.join(dir, 'deploys'), PW), liveness: nodeLiveness(), locks: memoryLocks(),
  levelFactory: (name: string) => new ClassicLevel(path.join(dir, 'level', name), { createIfMissing: true }),
  password: () => PW, chain: chainOf(io), sdk: { ...sdk, submitTxAsync: async (p: any, o: any) => { die('proving'); return sdk.submitTxAsync(p, o); } }, find: fakeFind(), buildDeploy: buildDeploy(io, made),
  timing: { waitMs: 60, pollMs: 5, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 },
});
const vault = async (m: { address: string }) => ({ key: await cg.vault.getSigningKey(m.address as any), state: await cg.vault.forContract(m.address).get(PSID) });
const recovered = (l: typeof cg.recovered) => l.map((r) => [r.outcome, r.advice.code, r.sendAgain, r.deployment?.contractAddress ?? null]);
say({ step: 'opened', recovered: recovered(cg.recovered) });
if (mode === 'recover' && cg.recovered.some((r) => r.outcome === 'pending')) say({ step: 'waited', recovered: recovered(await cg.recover()) }); // I300: sent again, and the start did not wait for it
if (mode === 'deploy') {
  const v = rawVault(cg.vault), write = v.importSigningKeyRecord;
  v.importSigningKeyRecord = async (...a: unknown[]) => { die('state stored'); await write(...a); die('key stored'); };
  const r = await cg.deploy(SPEC); say({ step: 'deploy', ok: r.ok, code: r.ok ? null : r.advice.code }); die('in the pool'); // it waits in the pool
  block(io); await cg.recover();
}
if (mode === 'press') { const r = await cg.deploy(SPEC); say({ step: 'press', ok: r.ok, code: r.ok ? null : r.advice.code, address: r.contractAddress ?? null }); }
const all = (await import('node:fs')).readFileSync(path.join(dir, 'made.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Made);
say({ step: 'held', held: await Promise.all(all.map(vault)), open: (await cg.deployGuard!.pending()).entries.length });
await cg.stop();
process.exit(0);
