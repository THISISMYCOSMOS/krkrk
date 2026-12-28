// Puts the example counter on the devnet as anybody would, without call-guard: node counter.ts <wallet url> <compiled app>      prints ADDRESS
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import WebSocket from 'ws';
import { providersOf } from './run.ts';
(globalThis as any).WebSocket ??= WebSocket;
const [url, app] = process.argv.slice(2), zk = path.join(app, 'managed/counter'), mod: any = await import(pathToFileURL(path.join(app, 'index.js')).href), { CompiledContract } = await import('@midnightntwrk/midnight-js-protocol/v9/compact-js') as any, { deployContract } = await import('@midnightntwrk/midnight-js-contracts') as any, mem = new Map<string, unknown>();
const privateStateProvider: any = { forContract: () => privateStateProvider, setContractAddress() {}, get: async (k: string) => mem.get(k) ?? null, set: async (k: string, v: unknown) => { mem.set(k, v); }, remove: async () => {}, clear: async () => {}, setSigningKey: async (k: string, v: unknown) => { mem.set(`key ${k}`, v); }, getSigningKey: async (k: string) => mem.get(`key ${k}`) ?? null };
const d = await deployContract({ ...await providersOf(url, zk), privateStateProvider }, { compiledContract: CompiledContract.make('counter', mod.Counter.Contract).pipe(CompiledContract.withWitnesses(mod.witnesses), CompiledContract.withCompiledFileAssets(zk)), privateStateId: 'x', initialPrivateState: { privateCounter: 0 } });
console.log(`ADDRESS ${d.deployTxData.public.contractAddress}`); process.exit(0);
