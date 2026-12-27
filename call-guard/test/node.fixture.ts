// For test/node.*.ts: the Node start path (start/node.ts) over real folders, with a chain that several processes share (one small file
// per transaction, so that no process writes over another's).
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { startCallGuardNode, type NodeEnvironment, type NodeStartOptions, type StartSession } from '../start/node.ts';
import type { JoinSpec } from '../start/index.ts';
import { ADDR, PW, fakeFind, fakeProviders, type Hooks, type World, type WorldIo } from './start.fixture.ts';
import { buildDeploy, chainOf, sdkOf, type Made } from './deploy.fixture.ts';

process.removeAllListeners('warning'); // (the folders of a test are on one disk, and each start would say so)
export const T0 = Date.parse('2026-12-22T00:00:00Z'), CODE = 'ERK4-D1YK-S23P-S0M6-EQ9N-TDQT-0SBW';
export const SPEC: JoinSpec = { contractAddress: ADDR, privateStateId: 'voter', compiledContract: { name: 'Voting' } };
/** landed/<tx> and mempool/<tx>; `time` when it was moved on. sent.log: every hand-over, one line each. */
export function dirWorld(dir: string): WorldIo {
  const at = (x: string) => path.join(dir, x); for (const x of ['landed', 'mempool']) mkdirSync(at(x), { recursive: true });
  return {
    read(): World { const landed = Object.fromEntries(readdirSync(at('landed')).sort().map((t, i) => [t, i + 1])); return { landed, mempool: Object.fromEntries(readdirSync(at('mempool')).filter((t) => !(t in landed)).map((t) => [t, true as const])), chainTime: T0 + (existsSync(at('time')) ? Number(readFileSync(at('time'), 'utf8')) : 0), offline: existsSync(at('offline')), landOnSubmit: !existsSync(at('hold')) }; },
    write(w) { const now = this.read(); for (const t of Object.keys(w.landed)) if (!(t in now.landed)) writeFileSync(at(`landed/${t}`), ''); for (const t of Object.keys(w.mempool)) if (!(t in now.mempool)) writeFileSync(at(`mempool/${t}`), ''); if (w.chainTime !== now.chainTime) writeFileSync(at('time'), String(w.chainTime - T0)); },
  };
}
export const handed = (dir: string): string[] => { try { return readFileSync(path.join(dir, 'sent.log'), 'utf8').split('\n').filter(Boolean); } catch { return []; } };

/** The backups in a backupDir; what was taken away again leaves its number (start/files.ts folderStore). */
export const envelopes = (dir: string): string[] => readdirSync(dir).filter((f) => readFileSync(path.join(dir, f), 'utf8') !== '"deleted"');

export interface Opened { world: string; dir: string; hooks?: Hooks; made?: Made[]; env?: NodeEnvironment }
export const QUICK = { waitMs: 2_000, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5 };
export async function openNode({ world, dir, hooks = {}, made = [], env = {} }: Opened, opts: Partial<NodeStartOptions> = {}): Promise<StartSession> {
  const io = dirWorld(world), providers = fakeProviders(io, hooks), submit = providers.midnightProvider.submitTx;
  providers.midnightProvider.submitTx = async (tx) => { appendFileSync(path.join(world, 'sent.log'), `${tx.id}\n`); return submit(tx); };
  return startCallGuardNode({ providers, name: 'node-dapp', indexerUri: 'http://indexer.test/api/v4/graphql', lang: 'en', dir, password: PW, ...opts },
    { chain: chainOf(io), sdk: sdkOf(io, hooks), find: fakeFind(), buildDeploy: buildDeploy(io, made), ...env, timing: { ...QUICK, ...env.timing } });
}
