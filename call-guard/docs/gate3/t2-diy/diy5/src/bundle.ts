import { StaleBundleError } from './types.ts';
import { metaIdFor } from './journal.ts';

/** Everything needed on another device: the contract's states + journal (one encrypted blob) and optionally signing keys. */
export interface Bundle { format: 'durable-private-state-bundle'; v: 1; states: any; signingKeys?: any }
export interface ImportOptions {
  password: string;
  /** 'newer-only' (default) refuses a bundle whose journal seq is below the local one. */
  mode?: 'newer-only' | 'always';
  /** Used to open the bundle without touching the real store. Default: in-memory level provider. */
  scratch?: () => Promise<any> | any;
}

export async function exportBundle(psp: any, address: string, opts: { password: string }): Promise<Bundle> {
  const states = await psp.forContract(address).exportPrivateStates({ password: opts.password });
  let signingKeys: unknown;
  try { signingKeys = await psp.exportSigningKeys({ password: opts.password }); } catch { signingKeys = undefined; } // none stored
  return { format: 'durable-private-state-bundle', v: 1, states, signingKeys };
}

async function defaultScratch() {
  const scratchPassword = `Scr@tch-${globalThis.crypto.randomUUID()}-Zq9!`;
  const { levelPrivateStateProvider } = await import('@midnightntwrk/midnight-js-level-private-state-provider');
  const { MemoryLevel } = await import('memory-level');
  const dbs = new Map<string, any>();
  return levelPrivateStateProvider({
    accountId: 'scratch', privateStoragePasswordProvider: () => scratchPassword,
    levelFactory: (name: string) => { if (!dbs.has(name)) dbs.set(name, new MemoryLevel<string, any>({ valueEncoding: 'utf8' } as any)); return dbs.get(name); },
  });
}

export async function importBundle(psp: any, address: string, privateStateId: string, b: Bundle, opts: ImportOptions) {
  if (b?.format !== 'durable-private-state-bundle' || b.v !== 1) throw new Error('not a durable-private-state bundle');
  const mode = opts.mode ?? 'newer-only';
  const local = (await psp.forContract(address).get(metaIdFor(privateStateId)))?.seq ?? -1;
  if (mode === 'newer-only' && local >= 0) {
    const scratch = await (opts.scratch ?? defaultScratch)();
    const sv = scratch.forContract(address);
    await sv.importPrivateStates(b.states, { password: opts.password });
    const incoming = (await sv.get(metaIdFor(privateStateId)))?.seq ?? 0;
    if (incoming < local) throw new StaleBundleError(local, incoming);
  }
  const states = await psp.forContract(address).importPrivateStates(b.states, { password: opts.password, conflictStrategy: 'overwrite' });
  const keys = b.signingKeys ? await psp.importSigningKeys(b.signingKeys, { password: opts.password, conflictStrategy: 'skip' }) : null;
  return { states, keys };
}
