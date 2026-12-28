// example-bboard with call-guard: the app's own API with ./bboard.diff (ported to midnight-js 6, integrated by docs/START-NODE.md), and the one button of a command line around it.
import { startCallGuardNode, type StartSession } from '@proof-kit/call-guard/start/node';
import { BBoardAPI, bboardPrivateStateKey } from '../api/src/index';
export class Board {
  private readonly cg: StartSession; private readonly providers: any; private api!: BBoardAPI;
  constructor(cg: StartSession, providers: any) { this.cg = cg; this.providers = providers; }
  static async open(o: { providers: any; indexerUri: string; dir: string; secrets: Record<'player1', { password: string; recoveryCode: string; backupDir: string }>; onChange?: (rs: any[]) => void }): Promise<Board> {
    return new Board(await startCallGuardNode({ providers: o.providers, name: 'bboard', indexerUri: o.indexerUri, dir: o.dir, ...o.secrets.player1, lang: 'en', onChange: o.onChange }), o.providers);
  }
  get recovered() { return this.cg.recovered; }
  recover = () => this.cg.recover();
  async begin(): Promise<string> { this.api = await BBoardAPI.deploy(this.cg, this.providers); return this.api.deployedContractAddress; }
  async join(address: string): Promise<void> { this.api = await BBoardAPI.join(this.cg, this.providers, address); }
  /** Posted and taken down, round and round. */
  async progress(): Promise<number> { const s = await this.api.state(); return (Number(s.sequence) - 1) * 2 + Number(s.state); }
  async press(): Promise<any> { const n = await this.progress(); return n % 2 ? this.api.takeDown() : this.api.post(`message ${n / 2}`); }
  async secret(): Promise<unknown> { const s: any = await this.cg.vault.forContract(this.api.deployedContractAddress).get(bboardPrivateStateKey); return s && Buffer.from(s.secretKey).toString('hex'); }
  close = () => this.cg.close();
}
