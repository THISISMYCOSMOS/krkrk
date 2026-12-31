// Criterion 12: the packed call-guard installed in an empty folder, and the code of docs/START-NODE.md pasted into an app there: a call, a cut, a restore on another machine.
// The app is the example counter (compiled, T3_APP). The official generator's app (create-mn-app 0.5.1) is midnight-js 4.1.1 and call-guard's peer is 6.0: it does not take it.
//   node test/measure/outside/install.ts [--linked]      --linked: the SDK is linked from this repository instead of installed (430 MB)
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pin } from '../pin.ts';
import { walletServer } from './run.ts';

const PKG = path.resolve(import.meta.dirname, '../../..'), E = process.env, linked = process.argv.includes('--linked'), app = mkdtempSync(path.join(tmpdir(), 'cg-install-')), p = await pin(), counter = E.APP ?? '/home/user/t3-work/apps/counter/dist', MJ = 'midnight-js-indexer-public-data-provider midnight-js-node-zk-config-provider midnight-js-http-client-proof-provider midnight-js-protocol midnight-js-level-private-state-provider'.split(' ').map((x) => `@midnightntwrk/${x}@~6.0.0`);
writeFileSync(path.join(app, 'package.json'), JSON.stringify({ name: 'an-empty-folder', private: true, type: 'module' }));
if (linked) symlinkSync(path.resolve(p.dir, '../..'), path.join(app, 'node_modules'), 'dir'); else { const npm = (...a: string[]) => execFileSync('npm', ['install', '--no-audit', '--no-fund', ...a], { cwd: app, stdio: 'inherit' }); npm(p.tgz); npm(...MJ, '@midnight-ntwrk/compact-runtime@0.22.0', 'ws'); }
cpSync(counter, path.join(app, 'counter'), { recursive: true, dereference: true }); if (linked) copyFileSync(path.join(counter, 'index.js'), path.join(app, 'counter/index.js'));
/** The code as the page has it; of the example only the circuit's name and the shape of the private state are the app's own. */
const doc = /```ts\n([\s\S]*?)```/.exec(readFileSync(path.join(PKG, 'docs/START-NODE.md'), 'utf8'))![1], code = doc.replace('contract.callTx.vote(choice)', 'contract.callTx.increment()'); if (code === doc) throw new Error('the page has another example');
const src = `import WebSocket from 'ws'; globalThis.WebSocket ??= WebSocket;
import { indexerPublicDataProvider } from '@midnightntwrk/midnight-js-indexer-public-data-provider'; import { NodeZkConfigProvider } from '@midnightntwrk/midnight-js-node-zk-config-provider';
import { httpClientProofProvider } from '@midnightntwrk/midnight-js-http-client-proof-provider'; import { LedgerTransaction } from '@midnightntwrk/midnight-js-types';
import { CompiledContract } from '@midnightntwrk/midnight-js-protocol/v9/compact-js'; import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime'; import * as counter from './counter/index.js';
const INDEXER_GRAPHQL_URL = process.env.INDEXER!, say = (s: string, x: unknown) => console.log('@ ' + s + ' ' + JSON.stringify(x)), log = (x: string) => say('log', x), zk = './counter/managed/counter', freshPrivateState = () => ({ privateCounter: 0 });
const ask = async (p: string, b: unknown = {}) => { const r = await fetch(process.env.WALLET + p, { method: 'POST', body: JSON.stringify(b) }), j: any = await r.json(); if (!r.ok) throw new Error(j.error); return j; }, hex = (tx: any) => ({ era: tx.era, hex: Buffer.from(tx.serialize()).toString('hex') });
const k = await ask('/keys'), zkConfigProvider = new NodeZkConfigProvider(zk) as any, w: any = { supportedEras: ['v9'], getCoinPublicKey: () => k.coin, getEncryptionPublicKey: () => k.enc, balanceTx: async (tx: any, ttl?: Date) => { const j = await ask('/balance', { ...hex(tx), ttl: ttl?.toISOString() }); return (LedgerTransaction as any).fromBytes(j.era, 'Finalized', Buffer.from(j.hex, 'hex')); }, submitTx: async (tx: any) => { const id = (await ask('/submit', hex(tx))).txId; if (process.env.CUT) process.kill(process.pid, 'SIGKILL'); return id; } };
const pdp: any = indexerPublicDataProvider(INDEXER_GRAPHQL_URL, INDEXER_GRAPHQL_URL.replace(/^http/, 'ws') + '/ws'), providers: any = { publicDataProvider: pdp, zkConfigProvider, proofProvider: httpClientProofProvider(process.env.PROOF!, zkConfigProvider), walletProvider: w, midnightProvider: w, config: { networkId: 'undeployed', ttlSeconds: 600 } };
const compiledContract = (CompiledContract as any).make('counter', (counter as any).Counter.Contract).pipe((CompiledContract as any).withWitnesses((counter as any).witnesses), (CompiledContract as any).withCompiledFileAssets(zk)), contractAddress = process.env.ADDRESS!;
// ---- docs/START-NODE.md, pasted
${code}// ---- the end of it
say('recovered', cg.recovered.map((r: any) => r.advice.code));
let r = await vote(1); for (let i = 0; i < 40 && !r.ok; i++) { say('told', r.advice.code); await new Promise((d) => setTimeout(d, r.advice.kind === 'auto' ? 3000 : 200)); await cg.recover(); r = await vote(1); } say('call', r.ok);
say('device', (await cg.vault.forContract(contractAddress).get('voter') as any)?.privateCounter); say('chain', Number((counter as any).Counter.ledger((await pdp.queryContractState(contractAddress)).contractState.deserialize({ v9: ContractState }).data).round)); await cg.close(); process.exit(0);
`;
writeFileSync(path.join(app, 'app.ts'), src);
const W = await walletServer(), code32 = execFileSync(process.execPath, [path.join(app, 'node_modules/@proof-kit/call-guard/dist/bin/call-guard.js'), 'code'], { encoding: 'utf8', cwd: app }).match(/[0-9A-Z]{4}(?:-[0-9A-Z]{4}){3,}/)![0], env = { ...E, WALLET: W.url, INDEXER: E.INDEXER ?? 'http://127.0.0.1:8088/api/v4/graphql', PROOF: E.PROOF ?? 'http://127.0.0.1:6300', RECOVERY_CODE: code32, BACKUP_DIR: path.join(app, 'another-disk'), STORE_PASSWORD: 'An-Empty-Folder-2026!x' };
const run = (more: Record<string, string>, ...words: string[]) => new Promise<Record<string, any>>((done) => { const c = spawn(process.execPath, ['app.ts', ...words], { cwd: app, env: { ...env, ...more } }); let out = '', err = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { err += d; }); c.on('close', (exit, signal) => { const r: Record<string, any> = { exit: signal ?? exit, told: [], log: [] }; for (const m of out.matchAll(/^@ (\S+) (.*)$/gm)) { const v = JSON.parse(m[2]); if (Array.isArray(r[m[1]])) r[m[1]].push(v); else r[m[1]] = v; } if (exit) r.error = err.trim().split('\n').filter((l) => !/^\s+at /.test(l)).slice(-4).join(' | ').slice(0, 500); console.log(JSON.stringify(r)); done(r); }); });
let good = [0, 0, 0];
try {
  const ADDRESS = /^ADDRESS (\w+)$/m.exec((await promisify(execFile)(process.execPath, [path.join(import.meta.dirname, 'counter.ts'), W.url, counter], { env })).stdout)![1]; console.log(`the counter is at ${ADDRESS}; the package is ${p.sha}${linked ? ', the SDK is linked' : ', installed by npm'}`);
  mkdirSync(env.BACKUP_DIR); const a = await run({ ADDRESS }, '--new'); good[0] = a.call === true && a.device === 1 && a.chain === 1 ? 1 : 0;
  const b = await run({ ADDRESS, CUT: '1' }), c = await run({ ADDRESS }); good[1] = b.exit === 'SIGKILL' && c.call === true && c.device === c.chain && c.chain === 3 ? 1 : 0;
  rmSync(path.join(app, 'data'), { recursive: true, force: true }); const d = await run({ ADDRESS, STORE_PASSWORD: 'Another-Machine-2026!y' }); good[2] = d.call === true && d.device === 4 && d.chain === 4 ? 1 : 0; // nothing but the code and the backup folder
} finally { await W.stop(); rmSync(app, { recursive: true, force: true }); }
console.log(`= ${JSON.stringify({ call: good[0], cut: good[1], restore: good[2] })}`); process.exit(good.every(Boolean) ? 0 : 1);
