// The ONE place portable touches the vault (CONTRACTS 1.3). portable codes against VaultPort; fromVault() maps it onto
// the vault surface of CONTRACTS 1.3 (createVault's Vault). When the real vault/** lands, only this file changes.
//
// What portable needs from a vault, and where it is in CONTRACTS 1.3:
//   list()                 Vault.list()                          keys the vault indexes (export of "every key")
//   meta(slot)             Vault.meta(addr, id)                  1.2.2 + 1.2.5 run first (V-I11), so the point is settled
//   read(slot)             Vault.forContract(addr).get(id)       the state itself (export, verify())
//   importRecord(...)      Vault.importRecord(...)               compare-then-write under the key lock (1.3.2, V-I10)
//   network()              Vault.network()                       recorded / current network, foreign-network (1.6)
//   signingKeySlots()      Vault.listSigningKeys()               signing keys with a meta (1.4.2 'include')
//   signing-key slots      Vault.signingKeyMeta / getSigningKey / importSigningKeyRecord: the same 1.2 / 1.3.2 rules
//
// Checked against the real vault (vault/vault.ts): the type Vault is assignable to Vault13 and test/portable.realvault.ts
// passes over it for state keys and signing keys. The real importRecord(ref: KeyRef, ...) takes the pair, as this file
// passes it (plus the key, ignored). signingKeys: 'off' vaults throw VaultSigningKeysOffError from the three members, so
// includeSigningKeys (and judging a file with signing keys) refuses there before anything is written. A vault without
// the members at all gets the noSigning error below. The journal rule archive() carries by is this
// package's entryFault (format.ts), imported by vault/vault.ts: format.ts imports only src/, so no cycle.
import { stepHere, type NetworkIdentity } from './format.ts';
import { PortRaceError, PortableConfigError } from './errors.ts';

/** A point in a key's history (CONTRACTS 1.2). lineage = `${vaultId}.${uuid}`. */
/** to (I167, 0.2.0): the step (stepOf()) the lineage that followed left this point with, when it settled a request. */
export interface Point { lineage: string; generation: number; to?: string }
export const pointOf = (p: Point): Point => ({ lineage: p.lineage, generation: p.generation, ...(typeof p.to === 'string' ? { to: p.to } : {}) });
/** The parts of a vault KeyMeta (1.2) that portable reads and carries (KeyPoint without privateStateId). */
/**
 * The parts of a vault KeyMeta (1.2) that portable reads and carries (KeyPoint without privateStateId). `undone`
 * (REPORT 2026-12-22 §2 사): a tombstone left by importBackup's put-back on a key the device never held; R reads it as
 * no record (fresh). It never travels in a backup (export writes points without it, judge reads backups without it).
 */
export interface PortMeta { root: string; lineage: string; generation: number; ancestry: Point[]; /** I167: stepOf() of this value, and `<generation> <step>` of the ones before it, most recent first. */ by?: string; past?: string[]; /** I234: the app's number of the shape of this value; absent: 0. */ shape?: number; stateHash: string; tombstone?: true; undone?: true }
/** A private state of one contract, or (includeSigningKeys) the signing key of one contract (1.4). */
export type Slot =
  | { kind: 'state'; key: string; contractAddress: string; privateStateId: string }
  | { kind: 'signing'; key: string; contractAddress: string };
/** The device value a write is conditional on (1.3.2): null = neither meta nor state. */
export interface Expect { generation: number; stateHash: string }
export interface PortNetwork { recorded?: NetworkIdentity; current?: NetworkIdentity; state: 'same' | 'foreign-network' | 'unchecked' }

export interface VaultPort {
  readonly vaultId: string;
  readonly scope: string;
  list(): Promise<{ entries: Array<{ key: string; contractAddress: string; privateStateId: string }>; unreadable: string[] }>;
  /**
   * After 1.2.2 / 1.2.5 under the key lock: null only when neither meta nor state exists. `key`, when the vault gives
   * it, is the journal key of the slot the vault read: import refuses a state row whose key differs (N3, a port that
   * reads another contract's slot).
   */
  meta(slot: Slot): Promise<(PortMeta & { key?: string }) | null>;
  read(slot: Slot): Promise<unknown>;
  /** @internal I850: only of a port that answers meta() and read() from what it remembers: the keys it answered so since it was asked last whose value was written by now. From here on they come from the vault itself. */
  moved?(): Promise<string[]>;
  /** Throws PortRaceError (nothing written) when (generation, H(S)) is not `expect` under the key lock. */
  importRecord(slot: Slot, state: unknown, point: PortMeta, expect: Expect | null, mode: 'copy' | 'rollback'): Promise<void>;
  /** I242: makes room for a backup of a value that is damaged on this device. */
  dropDamaged?(slot: Slot): Promise<boolean>;
  network(): Promise<PortNetwork>;
  /** Contract addresses whose signing key the vault keeps (signingKeys: 'include'). Throws when the vault cannot say. */
  signingKeySlots(): Promise<string[]>;
}

/** The vault surface of CONTRACTS 1.3 that fromVault() uses (structural, so the real Vault fits without an import). */
export interface Vault13 {
  readonly vaultId: string;
  readonly scope: string;
  forContract(addr: string): { get(id: string): Promise<unknown> };
  meta(addr: string, id: string): Promise<(PortMeta & { key: string }) | null>;
  list(): Promise<{ entries: Array<{ key: string; contractAddress: string; privateStateId: string }>; unreadable: string[] }>;
  importRecord(key: unknown, state: unknown, point: Record<string, unknown>, expect: Expect | null, mode: 'copy' | 'rollback'): Promise<void>;
  dropDamaged?(ref: { contractAddress: string; privateStateId?: string }): Promise<boolean>;
  network(): Promise<PortNetwork>;
  getSigningKey?(addr: string): Promise<unknown>;
  // Signing keys with points (1.4.2 'include'), vault/vault.ts beside the 1.3 members. Optional.
  signingKeyMeta?(addr: string): Promise<PortMeta | null>;
  listSigningKeys?(): Promise<string[]>;
  importSigningKeyRecord?(addr: string, key: unknown, point: Record<string, unknown>, expect: Expect | null, mode: 'copy' | 'rollback'): Promise<void>;
}

export const pick = (m: (PortMeta & { key?: unknown }) | null, keyed: boolean): (PortMeta & { key?: string }) | null => m === null ? null : ({
  root: m.root, lineage: m.lineage, generation: m.generation,
  ancestry: (Array.isArray(m.ancestry) ? m.ancestry : []).map(pointOf), ...(stepHere(m) ? { by: m.by } : {}), ...(Array.isArray(m.past) ? { past: m.past.slice(0, 16) } : {}), ...(m.shape ? { shape: m.shape } : {}),
  stateHash: m.stateHash, ...(m.tombstone === true ? { tombstone: true as const } : {}), ...(m.tombstone === true && m.undone === true ? { undone: true as const } : {}),
  // N3: the key of the slot the vault read (state slots: keyOf(address, id, scope)); the signing slot's key is the vault's own
  ...(keyed && typeof m.key === 'string' ? { key: m.key } : {}),
});
/** The fields of a point that travel with its value, and no other: what goes into a file, what comes out of one, and what is put back. (One place: a field that is new here is in all three.) */
export const pointFields = (m: PortMeta): PortMeta => ({ root: m.root, lineage: m.lineage, generation: m.generation, ancestry: m.ancestry.map(pointOf), ...(m.by ? { by: m.by } : {}), ...(m.past ? { past: m.past } : {}), ...(m.shape ? { shape: m.shape } : {}), stateHash: m.stateHash, ...(m.tombstone ? { tombstone: true as const } : {}) });
/** KeyMeta (1.2) from a carried point: v 2, the point as is, updatedAt (display only, 0.8). */
const keyMeta = (p: PortMeta) => ({ v: 2, ...pointFields(p), ...(p.tombstone && p.undone ? { undone: true } : {}), updatedAt: new Date().toISOString() });
/** The vault's VaultRaceError (1.3.2), told by name (two package copies may exist, 5.5). */
const race = (err: unknown) => (err as { name?: unknown } | null)?.name === 'VaultRaceError' ? new PortRaceError(String((err as Error).message ?? err).slice(0, 160)) : err;
const noSigning = (what: string) => new PortableConfigError(`this vault does not expose ${what} (signing keys need signingKeyMeta / listSigningKeys / importSigningKeyRecord)`);

export function fromVault(v: Vault13): VaultPort {
  return {
    get vaultId() { return v.vaultId; },
    get scope() { return v.scope; },
    list: () => v.list(),
    async meta(slot) {
      if (slot.kind === 'state') return pick(await v.meta(slot.contractAddress, slot.privateStateId), true);
      if (!v.signingKeyMeta) throw noSigning('signing-key points');
      return pick(await v.signingKeyMeta(slot.contractAddress), false);
    },
    async read(slot) {
      if (slot.kind === 'state') return v.forContract(slot.contractAddress).get(slot.privateStateId);
      if (!v.getSigningKey) throw noSigning('getSigningKey');
      return v.getSigningKey(slot.contractAddress);
    },
    async importRecord(slot, state, point, expect, mode) {
      try {
        // CONTRACTS 1.3 writes importRecord(key, ...). A journal key is a hash: alone it cannot name a pair the vault has
        // never seen (verdict fresh), so the pair goes with it. Change this line if the real vault takes another shape.
        if (slot.kind === 'state') return await v.importRecord({ key: slot.key, contractAddress: slot.contractAddress, privateStateId: slot.privateStateId }, state, keyMeta(point), expect, mode);
        if (!v.importSigningKeyRecord) throw noSigning('importSigningKeyRecord');
        return await v.importSigningKeyRecord(slot.contractAddress, state, keyMeta(point), expect, mode);
      } catch (err) { throw race(err); }
    },
    ...(v.dropDamaged ? { dropDamaged: (slot: Slot) => v.dropDamaged!(slot.kind === 'state' ? { contractAddress: slot.contractAddress, privateStateId: slot.privateStateId } : { contractAddress: slot.contractAddress }) } : {}),
    network: () => v.network(),
    async signingKeySlots() {
      if (!v.listSigningKeys) throw noSigning('listSigningKeys');
      return v.listSigningKeys();
    },
  };
}
