// The page of test/deploy.browser.ts: startCallGuard with the browser's own storage and locks; fake midnight-js, wallet, chain.
import { Buffer } from 'buffer';
import { startCallGuard } from '../start/index.ts';
const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
const post = async (p: string, b: unknown) => (await fetch(p, { method: 'POST', body: JSON.stringify(b) })).json();
const own = (address: string, key?: string): Promise<string | null> => post('/made', { address, key }); // what the "contract" names, kept by the test's server (localStorage does not survive a SIGKILL), for the check only
let proof: Promise<void> | undefined, answer = () => {}; const told: any[] = []; let cancel: (() => Promise<void>) | undefined;
const sdk = {
  era: 'v9', inspect: (t: any) => ({ txIds: [t.id], ttl: t.ttl, zswap: [], dust: [] }),
  txBytes: (t: any) => new TextEncoder().encode(JSON.stringify(t)), fromBytes: (b: Uint8Array) => JSON.parse(new TextDecoder().decode(b)),
  async createUnprovenCallTx() { throw new Error('no calls here'); },
  async submitTxAsync(p: any, o: any) { await proof; return p.midnightProvider.submitTx(o.unprovenTx); },
};
const providers = {
  config: { networkId: 'undeployed' }, walletProvider: { getCoinPublicKey: () => 'c0'.repeat(32), getEncryptionPublicKey: () => 'e0'.repeat(32) },
  publicDataProvider: { queryContractState: async (a: string) => ((await post('/contract', a)) ? {} : null) },
  midnightProvider: { submitTx: async (t: any) => { await post('/submit', { id: t.id, address: t.address }); return t.id; } },
};
const row = (r: any) => ({ code: r.advice.code, address: r.deployment?.onChain ? r.deployment.contractAddress : undefined });
const cg = await startCallGuard({ backup: 'remind', providers, name: 'deploy-dapp', indexerUri: `${location.origin}/graphql`, lang: 'en', onChange: (rs) => { told.push(...rs.map(row)); cancel = rs.find((r) => r.cancel)?.cancel; } }, {
  sdk: sdk as any, timing: { stallMs: 300 },
  find: async (p: any, o: any) => ({ era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: {}, deployTxData: { era: 'v9', private: { signingKey: await p.privateStateProvider.getSigningKey(o.contractAddress) }, public: { contractAddress: o.contractAddress } } }),
  buildDeploy: async (_p: any, o: any) => {
    const address = hex(), signingKey = { tag: 'schnorr', value: hex() }; await own(address, signingKey.value);
    return { era: 'v9', public: { contractAddress: address }, private: { signingKey, initialPrivateState: o.initialPrivateState, unprovenTx: { id: hex(), address, ttl: Date.now() + 600_000 } } };
  },
});
told.push(...cg.recovered.map(row));
/** I235: what comes back is what was given, from a store and a journal in IndexedDB. */
const STATE = () => ({ n: 1n, seen: new Map([['r1', new Set([1n])]]), at: new Date(5), raw: Buffer.from('hi'), wide: new Uint16Array([1, 500]), least: Infinity });
const whole = (x: any): boolean => x.n === 1n && x.seen instanceof Map && x.seen.get('r1') instanceof Set && x.seen.get('r1').has(1n) && x.at instanceof Date && x.at.getTime() === 5 && Buffer.isBuffer(x.raw) && x.raw instanceof Buffer && x.raw.toString('utf8') === 'hi' && x.wide instanceof Uint16Array && x.wide[1] === 500 && x.least === Infinity;
(window as any).t = {
  ready: true, told: () => told, canCancel: () => !!cancel, cancel: () => cancel!(),
  stall: (on: boolean) => { if (on) proof = new Promise((r) => { answer = r; }); else { answer(); proof = undefined; } },
  deploy: async (plain: boolean) => { const r = await cg.deploy({ compiledContract: {}, ...(plain ? { kind: 'token' } : { privateStateId: 'owner', initialPrivateState: STATE() }) }); return r.ok ? { ok: true, contractAddress: r.contractAddress } : { ok: false, status: r.status, code: r.advice.code, contractAddress: r.contractAddress, why: String((r.error as any)?.stack ?? r.error).slice(0, 600) }; },
  held: async (a: string) => { const k: any = await cg.vault.getSigningKey(a as any); return { key: !k ? 'none' : k.value === await own(a) ? 'its own' : 'WRONG', state: await cg.vault.forContract(a).get('owner').then((x: any) => x !== null && (whole(x) || 'NOT WHOLE')) }; },
};
