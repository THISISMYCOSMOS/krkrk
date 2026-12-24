// The app around the START.en.md code in test/start.browser.ts: what that code expects an app to have (providers, show,
// backupNotice, showCode, ...), a page with real buttons and a real file input, and a fake chain, wallet and SDK behind
// /submit and /graphql. The page itself is made by start.browser.ts from the code blocks of docs/START.en.md, as they are.
import { startCallGuard as start, type StartOptions } from '../start/index.ts';

const hex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
document.body.innerHTML = `
  <p id="say"></p><button id="vote">Vote</button><button id="cancel" hidden>Cancel</button><button id="new">I am new</button>
  <p><button id="backup">Make a backup file</button> <span id="notice"></span> <b id="code"></b></p>
  <p><input id="file" type="file"> <input id="typed" autocomplete="off"> <button id="restore">Restore</button></p><p id="done"></p>`;

// ---- what START.en.md calls "what your app already has"
const account = new URLSearchParams(location.search).get('account') ?? 'c0'.repeat(32);
export const INDEXER_GRAPHQL_URL = `${location.origin}/graphql`;
export const contractAddress = 'a1'.repeat(32);
export const compiledContract = {};
export const providers = {
  config: { networkId: 'undeployed' },
  walletProvider: { getCoinPublicKey: () => account, getEncryptionPublicKey: () => 'e0'.repeat(32) },
  publicDataProvider: { queryContractState: async () => ({}) },
  midnightProvider: {
    async submitTx(tx: { id: string; secret: string }) {
      const r = await fetch('/submit', { method: 'POST', body: JSON.stringify({ id: tx.id, secret: tx.secret }) });
      if (!r.ok) throw new Error('submit failed'); return tx.id;
    },
  },
};
/** The first private data: a secret of this participant and how many of their votes this device knows of. */
export const freshPrivateState = () => ({ votes: 0n, secret: hex() });
export const sendButton = $<HTMLButtonElement>('vote');
export const cancelButton = $<HTMLButtonElement>('cancel');
const said: string[] = [], notices: (string | undefined)[] = [];
export const show = (s: string) => { said.push(s); $('say').textContent = s; };
export const backupNotice = (s?: string) => { notices.push(s); $('notice').textContent = s ?? ''; };
export const showCode = (c: string) => { $('code').textContent = c; };

// ---- in place of midnight-js: the same order of store reads and writes, no proofs (as test/start.fixture.ts)
const sdk = {
  era: 'v9',
  async createUnprovenCallTx(p: any, o: any) {
    const cur = await p.privateStateProvider.forContract(o.contractAddress).get(o.privateStateId);
    return { private: { nextPrivateState: { ...cur, votes: cur.votes + 1n }, result: [], unprovenTx: { id: hex(), ttl: Date.now() + 600_000, secret: cur.secret } }, public: { nextContractState: 'cs' } };
  },
  async submitTxAsync(p: any, o: any) { return p.midnightProvider.submitTx(o.unprovenTx); },
  inspect: (tx: any) => ({ txIds: [tx.id], ttl: tx.ttl, zswap: [], dust: [] }),
};
async function find(p: any, o: any) {
  const ps = p.privateStateProvider;
  let signingKey = await ps.getSigningKey(o.contractAddress);
  if (!signingKey) { signingKey = { tag: 'schnorr', value: hex() }; await ps.setSigningKey(o.contractAddress, signingKey); }
  const initialPrivateState = await ps.forContract(o.contractAddress).get(o.privateStateId);
  if (initialPrivateState === null) throw Object.assign(new Error('no private state'), { name: 'PrivateStateNotFoundError' });
  return { era: 'v9', compiledContract: o.compiledContract, contractAddress: o.contractAddress, callTx: { vote: async () => { throw new Error('unguarded'); } }, deployTxData: { era: 'v9', private: { signingKey, initialPrivateState }, public: { contractAddress: o.contractAddress } } };
}
/** What the page imports as '@proof-kit/call-guard/start': the real one; journal, store, locks and secret are the browser's own. */
export const startCallGuard = (o: StartOptions) => start({ ...o, lang: 'en' }, { sdk: sdk as any, find });

/** Buttons to the functions of START.en.md; window.t is for the driver only. */
export function wire(cg: any, f: { vote(n: number): Promise<unknown>; onBackupButton(): Promise<void>; onRestoreButton(file: File, code: string): Promise<void>; onNewParticipantButton(): Promise<void> }) {
  let n = 0;
  const on = (id: string, fn: () => Promise<unknown>) => { $(id).onclick = async () => { let r: unknown; try { r = await fn(); } catch (e) { r = String(e); } $('done').textContent = `${id} ${++n}`; (window as any).t.last = r; }; };
  on('vote', () => f.vote(1)); on('new', () => f.onNewParticipantButton()); on('backup', () => f.onBackupButton());
  on('restore', () => f.onRestoreButton($<HTMLInputElement>('file').files![0], $<HTMLInputElement>('typed').value));
  (window as any).t = {
    said, notices, last: undefined,
    votes: async () => { const s: any = await cg.vault.forContract(contractAddress).get('voter'); return s ? String(s.votes) : 'none'; },
    pending: async () => (await cg.guard.pending()).entries.length,
  };
  console.log('[page] ready');
}
