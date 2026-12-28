// I329: circuits with the arguments they take, by the type compactc writes. Compiled by `tsc -p start/tsconfig.json` and never run: a line below that is not an error any more is one.
import type { StartSession, Joined } from '../start/index.ts';
import type { Contract } from './nowitness/contract/index.d.ts';
declare const cg: StartSession; const spec = { contractAddress: 'a', compiledContract: {} };
export async function f() {
  const j = await cg.join<Contract>(spec); if (!j.ok) return; await j.contract.callTx.vote(new Uint8Array(32));
  // @ts-expect-error a number is not what the circuit takes
  await j.contract.callTx.vote(5);
  // @ts-expect-error there is no such circuit
  await j.contract.callTx.reveal();
  // @ts-expect-error too many
  await j.contract.callTxWith({}).vote(new Uint8Array(32), 1);
  const k = await cg.joinAsNew(spec, {}); if (!k.ok) return; await k.contract.callTx.anything(5, 'x'); const u: Joined = j.contract as Joined; void u; const w: Joined = j.contract; void w;
}
