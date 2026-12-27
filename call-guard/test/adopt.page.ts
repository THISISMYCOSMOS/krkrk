// The app of test/adopt.browser.ts, two versions of it on one origin: ?v=1 keeps its private state with the official Level provider
// (no call-guard); ?v=2 is call-guard's start path. way=adopt: join(spec, { adopt }); way=new: what a developer would write without
// it (joinAsNew with the old value). IndexedDB, Web Locks and the device secret are the browser's own; the chain, the wallet and
// midnight-js are fakes (as test/start.page.ts).
import { levelPrivateStateProvider } from '@midnightntwrk/midnight-js-level-private-state-provider';
import { startCallGuard } from '../start/index.ts';

const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
const q = new URLSearchParams(location.search), account = 'c0'.repeat(32), contractAddress = 'a1'.repeat(32), PSID = 'voter';
const say = (s: string) => console.log(`[page] ${s}`);
const old: any = levelPrivateStateProvider({ midnightDbName: 'old-app', accountId: account, privateStoragePasswordProvider: () => 'Old-App-Pass!x9Q-22' } as any);
const submit = async (tx: any) => { const r = await fetch('/submit', { method: 'POST', body: JSON.stringify(tx) }); if (!r.ok) throw new Error('submit failed'); return tx.id; };

if (q.get('v') === '1') {
  const view = old.forContract(contractAddress), signingKey = { tag: 'schnorr', value: hex() }, secret = hex();
  await old.setSigningKey(contractAddress, signingKey); await view.set(PSID, { votes: 0n, secret });
  await submit({ id: hex(), secret, votes: '1' }); await view.set(PSID, { votes: 1n, secret }); // one call of the version without call-guard
  (window as any).t = { was: { secret, key: signingKey.value } };
  say('ready');
} else {
  const sdk = {
    era: 'v9',
    async createUnprovenCallTx(p: any, o: any) { const cur = await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId); return { private: { nextPrivateState: { ...cur, votes: cur.votes + 1n }, result: [], unprovenTx: { id: hex(), ttl: Date.now() + 600_000, secret: cur.secret, votes: String(cur.votes + 1n) } }, public: { nextContractState: 'cs' } }; },
    async submitTxAsync(p: any, o: any) { return p.midnightProvider.submitTx(o.unprovenTx); },
    inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }),
  };
  const find = async (p: any, o: any) => {
    const ps = p.privateStateProvider; let signingKey = await ps.getSigningKey(o.contractAddress);
    if (!signingKey) { signingKey = { tag: 'schnorr', value: hex() }; await ps.setSigningKey(o.contractAddress, signingKey); }
    const initialPrivateState = await ps.forContract(o.contractAddress).get(o.privateStateId); if (initialPrivateState === null) throw Object.assign(new Error('no private state'), { name: 'PrivateStateNotFoundError' });
    return { era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: { vote: async () => { throw new Error('unguarded'); } }, deployTxData: { era: 'v9', private: { signingKey, initialPrivateState }, public: { contractAddress: o.contractAddress } } };
  };
  const providers = { config: { networkId: 'undeployed' }, walletProvider: { getCoinPublicKey: () => account, getEncryptionPublicKey: () => 'e0'.repeat(32) }, publicDataProvider: { queryContractState: async () => ({}) }, midnightProvider: { submitTx: submit } };
  say('opening');
  const cg = await startCallGuard({ backup: 'remind', providers, name: 'my-dapp', indexerUri: `${location.origin}/graphql`, lang: 'en' }, { sdk: sdk as any, find });
  const spec = { contractAddress, privateStateId: PSID, compiledContract: {} };
  let asked = 0;
  say('moving');
  let j: any;
  if (q.get('way') === 'adopt') j = await cg.join(spec, { adopt: async () => { asked++; return { state: await old.forContract(contractAddress).get(PSID), signingKey: await old.getSigningKey(contractAddress), journal: null }; } });
  else { j = await cg.join(spec); if (!j.ok && j.advice.code === 'state-missing') { const state = await old.forContract(contractAddress).get(PSID); if (state !== null) j = await cg.joinAsNew(spec, state); } }
  say('moved');
  (window as any).t = {
    code: j.ok ? 'joined' : j.advice.code, asked: () => asked,
    vote: async () => { if (!j.ok) return j.advice.code; const r = await j.contract.callTx.vote(1); return r.ok ? 'ok' : r.advice.code; },
    held: async () => { const s: any = await cg.vault.forContract(contractAddress).get(PSID), k: any = await cg.vault.getSigningKey(contractAddress as any); return { votes: s ? String(s.votes) : 'none', secret: s?.secret, key: k?.value }; },
  };
  say('ready');
}
