// Sealing and opening the box (CONTRACTS 2.1, call-guard/seal: no new crypto, 0.6) and the inner checks of 2.2.2,
// shared by the export's self-check and the import.
import { seal, unseal, deriveKey, newSalt, encode, decode } from '../src/seal.ts';
import { keyOf, type JournalEntry } from '../src/browser.ts';
import { FORMAT, VERSION, MAX_STATES, H, Unreadable, parseOuter, checkPayloadShape, deploymentFault, entryFault, type BackupPayload, type BackupFile } from './format.ts';
import { withStaging } from './staging.ts';

/** encode(payload) sealed with deriveKey(password, fresh salt): the four outer fields and nothing else (2.1.1). */
export async function sealPayload(payload: BackupPayload, password: string): Promise<string> {
  const salt = newSalt();
  const box = await seal(await deriveKey(password, salt), encode(payload));
  const file: BackupFile = { format: FORMAT, v: VERSION, salt, box };
  return JSON.stringify(file);
}

/** 2.1.2: anything wrong with the file, the box or the password is one verdict, unreadable (as the official import). */
export async function openFile(text: unknown, password: string): Promise<BackupPayload> { return (await openBox(text, password)).payload; }

/**
 * openFile, with the password form that opened it. The same letters typed on another system can be other code points
 * (Korean or accented letters: NFC on Windows / Android, NFD from some macOS input). The password is tried as typed first,
 * then in the two normal forms; the inner official exports were sealed with the same form, so the caller goes on with it.
 */
export async function openBox(text: unknown, password: string): Promise<{ payload: BackupPayload; password: string }> {
  const outer = parseOuter(text);
  let plain: string | undefined, used = password;
  for (const pw of new Set([password, password.normalize('NFC'), password.normalize('NFD')])) {
    try { plain = await unseal(await deriveKey(pw, outer.salt), outer.box); used = pw; break; } catch { /* the next form */ }
  }
  if (plain === undefined) throw Object.assign(new Unreadable('wrong password or damaged file'), { why: 'password' as const });
  let inner: unknown;
  try { inner = decode(plain); } catch { throw new Unreadable('the box does not hold a payload'); }
  return { payload: checkPayloadShape(inner, outer.v), password: used };
}

export interface Contents {
  /** Backup states by journal key (keyOf(address, id, source.scope)); a tombstone point maps to null. */
  states: Map<string, unknown>;
  /** Signing keys by contract address. */
  signing: Map<string, unknown>;
  /** Carried entries by key, each passed entryFault. */
  carried: Map<string, JournalEntry>;
  /** I151: refused calls beside a slot, by the key of that slot. */
  asides: Map<string, JournalEntry[]>;
  /** I64: deployments, each passed deploymentFault. */
  deployments: JournalEntry[];
}

/**
 * 2.2.2: every contract's export goes through the official import into a fresh in-memory staging store; imported
 * must be the number of non-tombstone points, every point's id reads back non-null with H = point.stateHash (and a
 * tombstone point's id reads null); every carried entry passes entryFault, one per key. Throws Unreadable.
 */
export async function verifyContents(p: BackupPayload, password: string): Promise<Contents> {
  const states = new Map<string, unknown>(), signing = new Map<string, unknown>(), carried = new Map<string, JournalEntry>();
  const live = p.contracts.filter((c) => c.export !== null);
  if (live.length || p.signingKeys) {
    await withStaging(password, async (st) => {
      for (const [i, c] of p.contracts.entries()) {
        const view = st.forContract(c.contractAddress);
        if (c.export !== null) {
          let r: { imported: number };
          try { r = await view.importPrivateStates(c.export as never, { password, conflictStrategy: 'error', maxStates: MAX_STATES }); }
          catch (err) { throw new Unreadable(`contract ${i}: the official import refused its export (${(err as Error)?.name ?? 'error'})`); }
          const want = c.points.filter((pt) => !pt.tombstone).length;
          if (r.imported !== want) throw new Unreadable(`contract ${i}: the export holds ${r.imported} states, the points name ${want}`);
        }
        for (const pt of c.points) {
          const v = await view.get(pt.privateStateId);
          const key = keyOf(c.contractAddress, pt.privateStateId, p.source.scope);
          if (pt.tombstone) { if (v !== null) throw new Unreadable(`contract ${i}: a tombstone point has a state in the export`); states.set(key, null); continue; }
          if (v === null) throw new Unreadable(`contract ${i}: a point's id is not in the export`);
          if (H(v) !== pt.stateHash) throw new Unreadable(`contract ${i}: a state does not match its point's hash`);
          states.set(key, v);
        }
      }
      if (p.signingKeys) {
        let r: { imported: number };
        try { r = await st.importSigningKeys(p.signingKeys.export as never, { password, conflictStrategy: 'error' }); }
        catch (err) { throw new Unreadable(`the official signing-key import refused it (${(err as Error)?.name ?? 'error'})`); }
        if (r.imported !== p.signingKeys.points.filter((pt) => !pt.tombstone).length) throw new Unreadable('the signing-key export does not hold exactly the keys its points name');
        for (const pt of p.signingKeys.points) {
          const k = await st.getSigningKey(pt.contractAddress);
          if (pt.tombstone) { if (k !== null) throw new Unreadable('a tombstone signing-key point has a key in the export'); signing.set(pt.contractAddress, null); continue; }
          if (k === null || H(k) !== pt.stateHash) throw new Unreadable('a signing key does not match its point');
          signing.set(pt.contractAddress, k);
        }
      }
    });
  } else {
    for (const c of p.contracts) for (const pt of c.points) states.set(keyOf(c.contractAddress, pt.privateStateId, p.source.scope), null);
  }
  for (const e of p.journal) {
    const fault = entryFault(e, p.source.scope, p.network.genesis);
    if (fault) throw new Unreadable(fault);
    if (carried.has(e.key)) throw new Unreadable('two carried entries for one key');
    carried.set(e.key, e);
  }
  // I151: an entry beside a slot comes under its slot, and never twice for one call
  const asides = new Map<string, JournalEntry[]>();
  for (const [key, e] of [...carried]) {
    if (e.slot === undefined) continue;
    carried.delete(key); asides.set(e.slot, [...(asides.get(e.slot) ?? []), e]);
    if (carried.get(e.slot)?.id === e.id) throw new Unreadable('one call is carried in its slot and beside it');
  }
  const deployments = p.deployments ?? [], keys = new Set<string>();
  for (const e of deployments) {
    const fault = deploymentFault(e, p.source.scope, p.network.genesis);
    if (fault) throw new Unreadable(fault);
    if (keys.has(e.key) || carried.has(e.key)) throw new Unreadable('two carried entries for one key');
    keys.add(e.key);
  }
  return { states, signing, carried, asides, deployments };
}
