// raw.mjs: hand tx bytes to the node by plain RPC (author_submitExtrinsic of midnight.sendMnTransaction); what the node itself answers
import { ApiPromise, WsProvider } from '@polkadot/api';
let api; export async function rawSubmit(hex) { api ??= await ApiPromise.create({ provider: new WsProvider('ws://127.0.0.1:19944'), noInitWarn: true });
  const ext = api.tx.midnight.sendMnTransaction('0x' + hex); try { const h = await api.rpc.author.submitExtrinsic(ext); return { ok: h.toHex() }; } catch (e) { return { err: String(e?.message ?? e), code: e?.code, data: e?.data }; } }
if (process.argv[1]?.endsWith('raw.mjs')) { const { readFileSync } = await import('node:fs'); console.log(new Date().toISOString(), JSON.stringify(await rawSubmit(readFileSync(process.argv[2], 'utf8').trim()))); process.exit(0); }
