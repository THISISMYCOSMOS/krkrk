// Sealing and opening the box (CONTRACTS 2.1, call-guard/seal: no new crypto, 0.6) and the inner checks of 2.2.2,
// shared by the export's self-check and the import.
import { seal, unseal, encode, decode } from '../src/seal.ts';
import { formOf } from '../src/core/codec.ts';
import { keyOf, sideKey, type JournalEntry } from '../src/browser.ts';
import { FORMAT, VERSION, MAX_STATES, H, Unreadable, parseOuter, checkPayloadShape, deploymentFault, entryFault, requestFault, type BackupPayload, type BackupFile, type PrivateStateExport, type SigningKeyExport } from './format.ts';
import { withStaging } from './staging.ts';
import { keyring, newBackupKey, readSigningKeys, readStates, type BackupKey, type Keys } from './official.ts';

/** encode(payload) sealed with the key derived from the password and `salt`: the four outer fields and nothing else (2.1.1). */
export async function sealPayload(payload: BackupPayload, by: string | BackupKey): Promise<string> {
  const { salt, key } = typeof by === 'string' ? await newBackupKey(by) : by;
  const box = await seal(key, encode(payload));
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
export async function openBox(text: unknown, password: string, keys: Keys = keyring()): Promise<{ payload: BackupPayload; password: string; salt: string }> {
  const outer = parseOuter(text);
  let plain: string | undefined, used = password;
  for (const pw of new Set([password, password.normalize('NFC'), password.normalize('NFD')])) {
    try { plain = await unseal(await keys(pw, outer.salt), outer.box); used = pw; break; } catch { /* the next form */ }
  }
  if (plain === undefined) throw Object.assign(new Unreadable('wrong password or damaged file'), { why: 'password' as const });
  let inner: unknown;
  // I331: the key opened it, so it is a backup of ours, whole, and of another version
  try { inner = decode(plain); } catch { const form = formOf(plain); throw Object.assign(new Unreadable(form === 'older' ? 'it was made by a version before 0.2.0, which this one does not read' : 'the box does not hold a payload'), form === 'older' || form === 'newer' ? { why: form } : {}); }
  return { payload: checkPayloadShape(inner, outer.v), password: used, salt: outer.salt };
}

/**
 * I232: a checked payload of the same account whose key the wallet of the other device writes in another way: the same, under the names it has with
 * `scope`. Slots are named by address, id and scope; the slot of a call without private state by its own journal, so that name stays.
 */
export function respelled(p: BackupPayload, scope: string): BackupPayload {
  const names = new Map<string, string>(), at = (address: string, id: string) => { const to = keyOf(address, id, scope); names.set(keyOf(address, id, p.source.scope), to); return to; };
  const moved = (e: JournalEntry): JournalEntry => { const slot = at(e.contractAddress.toLowerCase(), e.privateStateId); return { ...e, scope, ...(e.slot === undefined ? { key: slot } : { key: sideKey(slot, e.id), slot }) }; };
  for (const c of p.contracts) for (const pt of c.points) at(c.contractAddress, pt.privateStateId);
  const journal = p.journal.map(moved), deployments = p.deployments?.map(moved);
  return { ...p, source: { ...p.source, scope }, journal, ...(deployments ? { deployments } : {}), ...(p.requests ? { requests: p.requests.map((e) => ({ ...e, scope })) } : {}), ...(p.untold ? { untold: p.untold.map((k) => names.get(k) ?? k) } : {}) };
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
  /** I200: calls without private state, each passed requestFault; the refused ones another request went past first (as they have to be journaled). */
  requests: JournalEntry[];
}

/** An export in a layout official.ts does not know (another midnight-js made it): the installed one's own import reads it, into a staging store in memory. */
async function byOfficial(password: string, addr: string, ids: string[], x: { states: PrivateStateExport } | { signing: SigningKeyExport }): Promise<Map<string, unknown>> {
  return withStaging(password, async (st) => {
    const view = st.forContract(addr);
    const r = 'states' in x ? await view.importPrivateStates(x.states as never, { password, conflictStrategy: 'error', maxStates: MAX_STATES }) : await st.importSigningKeys(x.signing as never, { password, conflictStrategy: 'error' });
    const out = new Map<string, unknown>();
    for (const id of ids) { const v = 'states' in x ? await view.get(id) : await st.getSigningKey(id); if (v !== null) out.set(id, v); }
    if (out.size !== r.imported) throw new Unreadable(`the export holds ${r.imported} values, ${out.size} of them named by points`);
    return out;
  });
}

/**
 * 2.2.2: every contract's export is opened (official.ts); it must hold as many states as there are non-tombstone points, every
 * point's id is there, non-null, with H = point.stateHash (and a tombstone point's id is not); every carried entry passes
 * entryFault, one per key. Throws Unreadable.
 */
export async function verifyContents(p: BackupPayload, password: string, keys: Keys = keyring()): Promise<Contents> {
  const states = new Map<string, unknown>(), signing = new Map<string, unknown>(), carried = new Map<string, JournalEntry>();
  for (const [i, c] of p.contracts.entries()) {
    let held = new Map<string, unknown>();
    if (c.export !== null) {
      try { held = await readStates(c.export, password, keys) ?? await byOfficial(password, c.contractAddress, c.points.map((pt) => pt.privateStateId), { states: c.export }); }
      catch (err) { throw new Unreadable(`contract ${i}: its export cannot be read (${err instanceof Unreadable ? err.message : (err as Error)?.name ?? 'error'})`); }
      const want = c.points.filter((pt) => !pt.tombstone).length;
      if (held.size !== want) throw new Unreadable(`contract ${i}: the export holds ${held.size} states, the points name ${want}`);
    }
    for (const pt of c.points) {
      const v = held.get(pt.privateStateId) ?? null;
      const key = keyOf(c.contractAddress, pt.privateStateId, p.source.scope);
      if (pt.tombstone) { if (v !== null) throw new Unreadable(`contract ${i}: a tombstone point has a state in the export`); states.set(key, null); continue; }
      if (v === null) throw new Unreadable(`contract ${i}: a point's id is not in the export`);
      if (H(v) !== pt.stateHash) throw new Unreadable(`contract ${i}: a state does not match its point's hash`);
      states.set(key, v);
    }
  }
  if (p.signingKeys) {
    const { export: x, points } = p.signingKeys;
    let held: Map<string, unknown>;
    try { held = await readSigningKeys(x, password, keys) ?? await byOfficial(password, points[0].contractAddress, points.map((pt) => pt.contractAddress), { signing: x }); }
    catch (err) { throw new Unreadable(`the signing-key export cannot be read (${err instanceof Unreadable ? err.message : (err as Error)?.name ?? 'error'})`); }
    if (held.size !== points.filter((pt) => !pt.tombstone).length) throw new Unreadable('the signing-key export does not hold exactly the keys its points name');
    for (const pt of points) {
      const k = held.get(pt.contractAddress) ?? null;
      if (pt.tombstone) { if (k !== null) throw new Unreadable('a tombstone signing-key point has a key in the export'); signing.set(pt.contractAddress, null); continue; }
      if (k === null || H(k) !== pt.stateHash) throw new Unreadable('a signing key does not match its point');
      signing.set(pt.contractAddress, k);
    }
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
  const deployments = p.deployments ?? [], had = new Set<string>();
  for (const e of deployments) {
    const fault = deploymentFault(e, p.source.scope, p.network.genesis);
    if (fault) throw new Unreadable(fault);
    if (had.has(e.key) || carried.has(e.key)) throw new Unreadable('two carried entries for one key');
    had.add(e.key);
  }
  const requests = p.requests ?? [], ids = new Set<string>();
  for (const e of requests) {
    const fault = requestFault(e, p.source.scope, p.network.genesis);
    if (fault) throw new Unreadable(fault);
    if (had.has(e.key) || ids.has(e.id)) throw new Unreadable('two carried requests under one key or id');
    had.add(e.key); ids.add(e.id);
  }
  return { states, signing, carried, asides, deployments, requests: [...requests].sort((a, b) => Number(b.slot !== undefined) - Number(a.slot !== undefined)) };
}
