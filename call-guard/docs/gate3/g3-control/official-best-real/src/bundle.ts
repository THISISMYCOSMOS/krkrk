import type {
  ImportPrivateStatesResult,
  ImportSigningKeysResult,
  PrivateStateExport,
  PrivateStateProvider,
  SigningKeyExport,
} from '@midnightntwrk/midnight-js-types';

/** Everything one contract's private side needs on another device or browser profile. */
export interface DeviceBundle {
  readonly format: 'durable-private-state-bundle';
  readonly v: 1;
  readonly contractAddress: string;
  /** exportPrivateStates of the contract: its states and any in-flight call record, encrypted. */
  readonly states: PrivateStateExport;
  /** exportSigningKeys (all contracts of this store), encrypted; absent when the store holds none. */
  readonly signingKeys?: SigningKeyExport;
}

const isNoKeys = (e: unknown) => /no .*signing keys|no keys/i.test(String((e as Error)?.message ?? e));

/** Export with the official encrypted export functions. The password is the user's transfer password. */
export async function exportBundle(
  psp: PrivateStateProvider,
  contractAddress: string,
  opts: { password: string; signingKeys?: boolean },
): Promise<DeviceBundle> {
  const states = await psp.forContract(contractAddress).exportPrivateStates({ password: opts.password });
  let signingKeys: SigningKeyExport | undefined;
  if (opts.signingKeys !== false) {
    try {
      signingKeys = await psp.exportSigningKeys({ password: opts.password });
    } catch (e) {
      if (!isNoKeys(e)) throw e;
    }
  }
  return { format: 'durable-private-state-bundle', v: 1, contractAddress, states, ...(signingKeys ? { signingKeys } : {}) };
}

/**
 * Import on the new device. Default conflict strategy is 'error', so an import never silently
 * replaces a state this device already has. Run `recover` afterwards: an in-flight call that came
 * along is then settled here.
 */
export async function importBundle(
  psp: PrivateStateProvider,
  bundle: DeviceBundle,
  opts: { password: string; conflictStrategy?: 'skip' | 'overwrite' | 'error' },
): Promise<{ states: ImportPrivateStatesResult; signingKeys: ImportSigningKeysResult | null }> {
  if (bundle?.format !== 'durable-private-state-bundle' || bundle.v !== 1) throw new Error('not a durable-private-state bundle');
  const conflictStrategy = opts.conflictStrategy ?? 'error';
  const states = await psp
    .forContract(bundle.contractAddress)
    .importPrivateStates(bundle.states, { password: opts.password, conflictStrategy });
  const signingKeys = bundle.signingKeys
    ? await psp.importSigningKeys(bundle.signingKeys, { password: opts.password, conflictStrategy })
    : null;
  return { states, signingKeys };
}
