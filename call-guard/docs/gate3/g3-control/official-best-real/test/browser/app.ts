// Browser harness: the official Level provider (IndexedDB via browser-level) + Web Locks, with the
// network side faked by the test server (/chain/*), so the chain outlives page reloads and browser kills.
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import type { FinalizedTx, MidnightProviders } from '@midnightntwrk/midnight-js-types';
import { createDurablePrivateState, exportBundle, importBundle, pendingId } from '../../src/index.ts';
import type { CrashPoint, Pipeline } from '../../src/index.ts';

const ADDR = 'ab'.repeat(32);
const PSID = 'counterPrivateState';
const PASSWORD = 'Br0wser-Storage-Pa$$word';

const post = async (path: string, body: unknown) => {
  const r = await fetch(`/chain${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const j = (await r.json()) as { id?: string; error?: string };
  if (j.error) throw new Error(j.error);
  return j;
};
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));
const fakeTx = (hex: string) => ({ era: 'v9', stage: 'Finalized', serialize: () => fromHex(hex) }) as unknown as FinalizedTx;
const idOf = (hex: string) => `00${hex.slice(0, 62).padEnd(62, '0')}`;

const pipeline: Partial<Pipeline> = {
  async build(providers, o) {
    const prev = (await providers.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId)) as { privateCounter: number } | null;
    if (!prev) throw new Error('private state not found');
    return { unprovenTx: {} as never, nextPrivateState: { privateCounter: prev.privateCounter + 1 }, result: [] };
  },
  submit: (providers) => providers.midnightProvider.submitTx(fakeTx(toHex(crypto.getRandomValues(new Uint8Array(40))))),
  txIds: (tx) => [idOf(toHex(tx.serialize()))],
  encode: (tx) => ({ era: tx.era, hex: toHex(tx.serialize()) }),
  decode: (s) => fakeTx(s.hex),
};

const psp = (profile: string) =>
  levelPrivateStateProvider<string, unknown>({
    midnightDbName: `dps-${profile}`,
    privateStoragePasswordProvider: () => PASSWORD,
    accountId: `acct-${profile}`,
  });

const providers = (profile: string) =>
  ({
    privateStateProvider: psp(profile),
    publicDataProvider: {
      async watchForTxData(txId: string, opts?: { maxWaitMs?: number }) {
        const end = opts?.maxWaitMs === undefined ? Infinity : Date.now() + opts.maxWaitMs;
        for (;;) {
          const r = await fetch(`/chain/tx/${txId}`);
          if (r.status === 200) return await r.json();
          if (Date.now() >= end) throw Object.assign(new Error('watch timed out'), { code: 'MIDNIGHT_JS_PR_WATCH_TIMED_OUT' });
          await new Promise((res) => setTimeout(res, 100));
        }
      },
    },
    midnightProvider: { supportedEras: ['v9'], submitTx: async (tx: FinalizedTx) => (await post('/submit', { hex: toHex(tx.serialize()) })).id! },
    config: { networkId: 'undeployed', ttlSeconds: 600 },
  }) as unknown as MidnightProviders;

const durable = (profile: string, crashAt?: CrashPoint) =>
  createDurablePrivateState(providers(profile), {
    pipeline,
    recoverWaitMs: 2_000,
    retry: { attempts: 3, waitMs: 3_000 },
    // A crash point hangs forever: the page is then reloaded or the browser killed under it.
    onStep: (s) => (s === crashAt ? new Promise<void>(() => {}) : undefined),
  });

const callOpts = { compiledContract: {}, contractAddress: ADDR, circuitId: 'increment', privateStateId: PSID };

const dps = {
  locks: () => typeof navigator.locks?.request === 'function',
  seed: (profile: string, n: number) => psp(profile).forContract(ADDR).set(PSID, { privateCounter: n }),
  call: async (profile: string) => (await durable(profile).call(callOpts)).txId,
  startCall: (profile: string, crashAt: CrashPoint) => {
    void durable(profile, crashAt).call(callOpts).catch(() => {});
    return true;
  },
  recover: async (profile: string) => (await durable(profile).recover(ADDR, PSID)).kind,
  state: (profile: string) => psp(profile).forContract(ADDR).get(PSID),
  pending: async (profile: string) => ((await psp(profile).forContract(ADDR).get(pendingId(PSID))) as { phase?: string } | null)?.phase ?? null,
  exportJson: async (profile: string, password: string) => JSON.stringify(await exportBundle(psp(profile), ADDR, { password })),
  importJson: async (profile: string, json: string, password: string) => (await importBundle(psp(profile), JSON.parse(json), { password })).states,
};
(globalThis as unknown as { dps: typeof dps }).dps = dps;
document.getElementById('status')!.textContent = 'ready';
