import type { Meta } from './types.ts';

export const metaIdFor = (privateStateId: string) => `__dps_meta__:${privateStateId}`;

export const emptyMeta = <PS>(): Meta<PS> => ({ v: 1, seq: 0, pending: null, last: null, parked: [] });

interface View { get(id: string): Promise<any>; set(id: string, s: any): Promise<void> }

/** Journal record stored in the SAME private state store, so exports/imports carry it and it is encrypted with it. */
export class Journal<PS> {
  private readonly view: View;
  private readonly privateStateId: string;
  constructor(view: View, privateStateId: string) { this.view = view; this.privateStateId = privateStateId; }
  async read(): Promise<Meta<PS>> {
    const m = await this.view.get(metaIdFor(this.privateStateId));
    if (m == null) return emptyMeta<PS>();
    if (m.v !== 1) throw new Error(`unsupported journal version ${String(m.v)}`);
    return m as Meta<PS>;
  }
  write(m: Meta<PS>): Promise<void> { return this.view.set(metaIdFor(this.privateStateId), m); }
  getState(): Promise<PS | null> { return this.view.get(this.privateStateId); }
  setState(s: PS): Promise<void> { return this.view.set(this.privateStateId, s); }
}
