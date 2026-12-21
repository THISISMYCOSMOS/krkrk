import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { durablePrivateState } from '../src/index.ts';
import { FakeChain, fakeWorld, type Knobs } from './fake-chain.ts';

export const ADDR = 'ab'.repeat(32);
export const PSID = 'counterPrivateState';

export const newDir = () => mkdtempSync(join(tmpdir(), 'durable-'));

/** One "page load": a fresh Level provider over the profile dir, a fresh durable instance. */
export function openProfile(profileDir: string, chain: FakeChain, knobs: Knobs = {}, extra: Record<string, unknown> = {}) {
  const psp = levelPrivateStateProvider({
    midnightDbName: join(profileDir, 'level-db'),
    privateStoragePasswordProvider: () => 'Kp7-qXz!Lw2v-Rt9m',
    accountId: 'test-account',
  });
  const w = fakeWorld(chain, knobs);
  const providers: any = {
    privateStateProvider: psp,
    publicDataProvider: w.publicDataProvider,
    midnightProvider: w.midnightProvider,
    config: { networkId: 'undeployed', ttlSeconds: 60 },
  };
  const durable = durablePrivateState<{ privateCounter: number }>({
    providers,
    compiledContract: {},
    contractAddress: ADDR,
    privateStateId: PSID,
    watchTimeoutMs: 300,
    recoveryWaitMs: 100,
    graceMs: 50,
    deps: w.deps,
    ...extra,
  });
  return { psp, durable, providers };
}
