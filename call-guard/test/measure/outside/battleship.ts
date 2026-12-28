// midnight-examples' battleship with call-guard (docs/START-NODE.md), both players at one machine: each has a folder, a store password, a recovery code and a backup folder
// of its own. Added to the app as src/hotseat.ts; nothing of the app is changed (its contract, witnesses and compiled assets are used as they are).
import { startCallGuardNode, type StartSession } from '@proof-kit/call-guard/start/node';
import { ContractState } from '@midnightntwrk/midnight-js-protocol/v9/compact-runtime';
import { CompiledBattleshipContract, ledger } from '../contract/index.js';
import { createBattlePrivateState } from '../contract/witnesses.js';

const ID = 'battlePrivateState', BOARDS = { player1: [3n, 7n], player2: [5n, 11n] } as const, SEA = 1n; // (nobody has a ship at 1: every shot is a miss, and the game goes on)
export type Player = keyof typeof BOARDS;
const fresh = (p: Player) => createBattlePrivateState(...BOARDS[p] as unknown as [bigint, bigint], 0, 0, crypto.getRandomValues(new Uint8Array(32)));
export class Hotseat {
  private readonly cg: Record<Player, StartSession>; private readonly providers: any; private contracts: Partial<Record<Player, any>> = {}; address = '';
  constructor(cg: Record<Player, StartSession>, providers: any) { this.cg = cg; this.providers = providers; }
  static async open(o: { providers: any; indexerUri: string; dir: string; secrets: Record<Player, { password: string; recoveryCode: string; backupDir: string }>; onChange?: (rs: any[]) => void }): Promise<Hotseat> {
    const one = (p: Player) => startCallGuardNode({ providers: o.providers, name: `battleship-${p}`, indexerUri: o.indexerUri, dir: `${o.dir}/${p}`, ...o.secrets[p], lang: 'en', onChange: o.onChange });
    return new Hotseat({ player1: await one('player1'), player2: await one('player2') }, o.providers);
  }
  get recovered() { return [...this.cg.player1.recovered, ...this.cg.player2.recovered]; }
  recover = async () => [...await this.cg.player1.recover(), ...await this.cg.player2.recover()];
  /** player1 deploys with a board, player2 joins as new and accepts. */
  async begin(): Promise<string> {
    const [x1, x2] = BOARDS.player1, d = await this.cg.player1.deploy({ compiledContract: CompiledBattleshipContract, privateStateId: ID, initialPrivateState: fresh('player1'), args: [x1, x2] }); if (!d.ok) throw new Error(d.advice.text);
    this.address = d.contractAddress!; this.contracts.player1 = d.contract;
    const j = await this.cg.player2.joinAsNew({ contractAddress: this.address, privateStateId: ID, compiledContract: CompiledBattleshipContract }, fresh('player2')); if (!j.ok) throw new Error(j.advice.text);
    this.contracts.player2 = j.contract; const r = await j.contract.callTx.acceptGame(...BOARDS.player2); if (!r.ok) throw new Error(r.advice.text); return this.address;
  }
  async join(address: string): Promise<void> {
    this.address = address; for (const p of ['player1', 'player2'] as const) { const j = await this.cg[p].join({ contractAddress: address, privateStateId: ID, compiledContract: CompiledBattleshipContract }); if (!j.ok) throw new Error(j.advice.text); this.contracts[p] = j.contract; }
  }
  private async table() { const r: any = await this.providers.publicDataProvider.queryContractState(this.address); return ledger(r.contractState.deserialize({ v9: ContractState }).data); }
  /** Where the game stands, 0..3 round and round: player1 shoots, player2 looks, player2 shoots, player1 looks. */
  async progress(): Promise<number> { return [0, 3, 2, 1][Number((await this.table()).turn)]; }
  /** The one button of the table: what is due now. */
  async press(): Promise<any> { const [one, two] = [this.contracts.player1!.callTx, this.contracts.player2!.callTx], n = await this.progress(); return n === 0 ? one.player1Shoot(SEA) : n === 1 ? two.checkBoard2() : n === 2 ? two.player2Shoot(SEA) : one.checkBoard1(); }
  /** What must not get lost: who the two are, and where their ships are. */
  async secret(): Promise<unknown> { const out: unknown[] = []; for (const p of ['player1', 'player2'] as const) { const s: any = await this.cg[p].vault.forContract(this.address).get(ID); out.push(s && [Buffer.from(s.sk).toString('hex'), String(s.x1), String(s.x2), s.boardState]); } return out; }
  close = async () => { await this.cg.player1.close(); await this.cg.player2.close(); };
}
