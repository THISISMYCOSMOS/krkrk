// exportBackup (CONTRACTS 2.3): per key the journal first, then the vault point and state (2.3.2, V-I13); pending
// entries (submitting / submitted) carried whole (2.3.3); the states of each contract in an official export of their own
// (official.ts); the payload checked as an import would (2.2.2) and sealed.
import { again, listAll } from '../src/core/again.ts';
import { JournalUnreadableError, keyOf, isSideKey, lockKeyOf, type JournalEntry, type JournalStore } from '../src/browser.ts';
import { addressOf } from '../src/core/hash.ts';
import { otherScope } from '../src/core/decide.ts';
import { ADDRESS, H, MAX_STATES, PORTABLE_SOURCE, deploymentFault, entryFault, requestFault, isDeploymentState, savedBy, normGenesis, Unreadable, type BackupPayload, type Carried, type KeyPoint, type SigningPoint, type NetworkIdentity, type Writer } from './format.ts';
import { anchorOf, type AnchorReader, type AnchorRead } from './anchor.ts';
import { sealPayload, verifyContents } from './inner.ts';
import { keyring, newBackupKey, writeSigningKeys, writeStates, type BackupKey } from './official.ts';
import { passwordForm } from '../src/core/password.ts';
import { passwordOk } from './staging.ts';
import { BackupExportError, BackupIncompleteError, ExportOfflineError } from './errors.ts';
import { pointFields, type PortMeta, type Slot, type VaultPort } from './vault-port.ts';

export interface ExportOptions {
  /** The backup password (1.5.2): asked for each export, not the vault's; must pass Level's policy. */
  password: string;
  /** The key of this very password, derived before (newBackupKey(password)): the file is then made without a derivation, and its salt is the one of that key. Not checked: with another password's key the file opens with that password. */
  sealKey?: BackupKey;
  vault: VaultPort;
  /** The guard's own journal store: entries are read from it, first, key by key (2.3.2). */
  journal: JournalStore;
  /** I64: the journal of deployments (./start), if this device has one: read before the vault, like `journal`. */
  deploys?: JournalStore;
  /** The network the app runs on (with the genesis read now it is the file's NetworkIdentity, 0.5). */
  networkId: string;
  indexerUri?: string;
  anchor?: AnchorReader;
  /** Only these keys (default: every key the vault indexes). */
  keys?: Array<{ contractAddress: string; privateStateId: string }>;
  /** Carry the official SigningKeyExport too (default off, 1.4.2). */
  includeSigningKeys?: boolean;
  /**
   * Also a state whose call has handed nothing over yet (reserved, built), as it is stored, without that call. Only for a file
   * that is written again before that call goes (./start: the browser's own file): any other would be behind a moment later.
   */
  includeStarting?: boolean;
  /**
   * Default false: a file that would hold nothing, or not everything, is not made (BackupIncompleteError, with `skipped`), so
   * nobody keeps one that brings nothing back. true: it is made, and the app says what `skipped` leaves out.
   */
  partial?: boolean;
  /** 'archive' (every key, 2.3.4) is the only kind a vault on another network can make. */
  kind?: 'backup' | 'archive';
  app?: string;
  /** BackupPayload.writer. */
  writer?: Writer;
}
export interface ExportResult {
  file: string; backupId: string; /** As the file says it. */ createdAt: string; carried: number;
  /** deployment (I64): the key is one of the journal of deployments: being made right now (nothing sent yet), of another network, or not readable. */
  skipped: Array<{ key: string; reason: 'busy' | 'outside-range' | 'no-scope' | 'unreadable'; deployment?: 'open' | 'other-network' | 'unreadable'; /** I334: the journal did not give it now (a read error): try again. */ retry?: true }>;
  /**
   * What is in the file: every key (journal key, or `signing-key:<address>`) with the hash of its state, and beside it the
   * hash a carried call leads to. In-app only (state hashes, 0.7): for telling later whether the file still holds what the
   * device holds.
   */
  held: Array<{ key: string; hashes: string[]; /** The last generation of this device the file covers (a carried call's result is one more, unless the state is that result: I885): a value that comes back later has the same hash and is another one. */ generation?: number }>;
  /** The ids of the requests and deployments that are in the file. In-app only. (A request without private state is in `held` too: requestKey(id); one that was refused is there by its own transactions, I321.) */
  open: string[];
}

/** I64: what the vault holds after an open deployment has landed: its first private state and its signing key, by key. */
export const leadsTo = (e: JournalEntry): Array<{ key: string; hashes: string[] }> => (e.refused ? [refusedOnly(e)] : isDeploymentState(e.nextPrivateState)
  ? [...('state' in e.nextPrivateState ? [{ key: e.key, hashes: [H(e.nextPrivateState.state)] }] : []), { key: `signing-key:${e.contractAddress}`, hashes: [H(e.nextPrivateState.signingKey)] }] : []);

/** I200: how a call without private state is named in `held` and in an import's rows: its key in the journal says nothing outside the device that made it. */
export const requestKey = (id: string) => `request:${id}`;

/**
 * I321: how a refused request (or deployment) is in `held`: by its transactions. What it leads to is no word on what the file holds: the same request pressed again
 * leads to the very same state and key in a transaction that the file knows nothing of.
 */
export const refusedOnly = (e: JournalEntry): { key: string; hashes: string[] } => ({ key: requestKey(e.id), hashes: [...(e.txIds ?? [])] });

type Taken = { slot: Slot & { kind: 'state' }; point: PortMeta; state: unknown };

/**
 * A settled point and the state it describes, read as one: meta, state, meta again; the two metas must agree and the
 * state must hash to the point (else a write slipped in between: read again, at most three times).
 */
async function pointAndState(vault: VaultPort, slot: Slot): Promise<{ meta: PortMeta; state: unknown } | null | 'moving'> {
  for (let i = 0; i < 3; i++) {
    const m1 = await vault.meta(slot);
    if (m1 === null || (m1.tombstone && m1.undone)) return null; // (what a restore put back was never here: carried as deleted, it would make the file that has the value an older one)
    if (m1.stateHash === 'opaque') return { meta: m1, state: undefined };
    const state = m1.tombstone ? null : await vault.read(slot);
    const m2 = await vault.meta(slot);
    if (m2 && m2.generation === m1.generation && m2.lineage === m1.lineage && m2.stateHash === m1.stateHash && H(state) === m1.stateHash) return { meta: m1, state };
  }
  return 'moving';
}

const LEFT_OUT: Record<ExportResult['skipped'][number]['reason'], string> = {
  busy: 'a request on them is being made right now, or its record cannot be read (run reconcile() and try again)',
  'no-scope': 'a request on them was made by a guard without `scope`, and this one has a scope: run reconcile() once with a guard made as before (no scope, the same journal and private state store), then try again',
  unreadable: 'they cannot be decrypted (damaged, or saved with another password): waiting does not help',
  'outside-range': 'they hold values that call-guard cannot carry (see assertJournalable)',
};
/** One damaged value is left out and named, and does not keep the others from being saved. A password that is wrong is not one damaged value. */
const unreadable = (err: unknown): 'unreadable' => {
  if ((err as Error)?.name === 'PrivateStateDecryptionError') return 'unreadable';
  throw err;
};

export async function exportBackup(o: ExportOptions): Promise<ExportResult> {
  if (!o || typeof o.password !== 'string' || !o.password) throw new BackupExportError('give the backup password');
  o = { ...o, password: passwordForm(o.password) }; // I590
  if (!o.vault || !o.journal) throw new BackupExportError('give the vault and the guard\'s journal store');
  if (typeof o.networkId !== 'string' || !o.networkId) throw new BackupExportError('give networkId');
  const kind = o.kind ?? 'backup';
  if (kind !== 'backup' && kind !== 'archive') throw new BackupExportError('kind is backup or archive');
  if (kind === 'archive' && o.keys) throw new BackupExportError('an archive holds every key');
  // 1.5.2: the outer seal checks no policy, so Level's is asked first
  if (!await passwordOk(o.password)) throw new BackupExportError('the backup password does not meet the storage password policy (16+ characters, 3 of 4 character kinds, no runs)', { cause: 'PasswordValidationError' });

  let anchor: AnchorRead;
  try { anchor = await anchorOf(o).read(); } catch (err) { throw new ExportOfflineError(String((err as Error)?.message ?? err), err); }
  const vault = o.vault, scope = vault.scope;
  const vnet = await vault.network();
  const here: NetworkIdentity = { networkId: o.networkId, genesis: normGenesis(anchor.genesis), ...(anchor.origin ? { origin: anchor.origin.hash } : {}) };
  const rec = vnet.recorded ? { networkId: vnet.recorded.networkId, genesis: normGenesis(vnet.recorded.genesis), ...(vnet.recorded.origin ? { origin: vnet.recorded.origin } : {}) } : undefined;
  const away = vnet.state === 'foreign-network' || (rec !== undefined && (rec.genesis !== here.genesis || rec.networkId !== here.networkId || (rec.origin !== undefined && here.origin !== undefined && rec.origin !== here.origin)));
  if (away && kind !== 'archive') throw new BackupExportError('the vault holds another network\'s states (foreign-network): only an archive can be made (2.3.4)');
  if (away && !rec) throw new BackupExportError('the vault was made on another network that it never read: open it with its own networkId first');
  const network: NetworkIdentity = away ? rec! : here;

  const skipped: ExportResult['skipped'] = [];

  // I151 (I35 S8): the refused calls moved aside from a slot (<slot>.r.<id>) go with its key, all of them or the key stays out:
  // they guard the double landing. null: one of them cannot be read. A journal that cannot be listed: no key is exported.
  const landed = new Set<string>();
  const listNow = async () => {
    const out = new Map<string, JournalEntry[] | null>(), told = new Map<string, string>(); // told: the markers of calls that landed, id -> key of the state
    const jl = await listAll(o.journal);
    const plain = jl.entries.filter((e) => e.privateStateId === '').map((e): JournalEntry => { const x = { ...e, contractAddress: e.contractAddress.toLowerCase() }; if (x.landed !== undefined) { delete x.tx; delete x.txTtl; delete x.carriedTx; } return x; });
    for (const e of jl.entries) if (e.privateStateId === '') continue; else if (e.landed !== undefined) told.set(e.id, lockKeyOf(e.key)); else if (isSideKey(e.key) || (typeof e.slot === 'string' && e.slot !== '')) { const l = out.get(lockKeyOf(e.key)); if (l !== null) out.set(lockKeyOf(e.key), [...(l ?? []), e]); }
    for (const u of jl.unreadable) if (isSideKey(u.key)) out.set(lockKeyOf(u.key), null);
    return { beside: out, told, plain, bad: jl.unreadable.map((u) => u.key) };
  };
  const first = await listNow().catch(() => null);
  const seenLanded = new Set(first?.told.keys()); // before any state was read: each of them is in the state read after it
  for (const k of first?.told.values() ?? []) landed.add(k);

  // I64: the deployments too are read before the vault: one that lands in between is then in both, never in neither
  const deployments: Carried[] = [];
  if (o.deploys && !o.keys) {
    let jl: Awaited<ReturnType<JournalStore['list']>>;
    try { jl = await listAll(o.deploys); } catch { jl = { entries: [], unreadable: [{ key: 'deployments', error: '', retry: true }] }; }
    for (const u of jl.unreadable) skipped.push({ key: u.key, reason: 'busy', ...(u.retry ? { retry: true } : { deployment: 'unreadable' }) });
    for (const { req, ...e } of jl.entries) {
      if (e.scope !== scope) continue; // another account's: in that account's backups
      const x: Carried = { ...e, contractAddress: e.contractAddress.toLowerCase(), ...(req === undefined ? {} : { asked: req }) };
      if (x.landed !== undefined) { delete x.nextPrivateState; delete x.tx; delete x.txTtl; delete x.carriedTx; }
      if (!deploymentFault(x, scope, network.genesis)) deployments.push(x);
      else skipped.push({ key: e.key, reason: 'busy', deployment: normGenesis(e.network) !== network.genesis ? 'other-network' : 'open' });
    }
  }

  // targets. I851: listed after the deployments were read: the first state of one that landed and was told in between is then in the list, never in neither
  let targets: Array<{ contractAddress: string; privateStateId: string; key: string; chosen: boolean }>;
  if (o.keys) {
    targets = o.keys.map((k) => {
      const a = typeof k?.contractAddress === 'string' ? addressOf(k.contractAddress).toLowerCase() : '';
      if (!ADDRESS.test(a) || typeof k.privateStateId !== 'string' || !k.privateStateId) throw new BackupExportError('a chosen key is not { contractAddress, privateStateId }');
      return { contractAddress: a, privateStateId: k.privateStateId, key: keyOf(a, k.privateStateId, scope), chosen: true };
    });
  } else {
    const l = await vault.list();
    for (const u of l.unreadable) skipped.push({ key: u, reason: 'unreadable' });
    targets = l.entries.map((e) => ({ contractAddress: e.contractAddress.toLowerCase(), privateStateId: e.privateStateId, key: e.key, chosen: false }));
  }
  const seenKeys = new Set<string>();
  targets = targets.filter((t) => (seenKeys.has(t.key) ? false : (seenKeys.add(t.key), true)));

  // I200: calls without private state: no key of the vault leads to them. One that nothing was handed over of yet (reserved, built) has nothing to carry
  const requests: JournalEntry[] = o.keys ? [] : (first?.plain ?? []).filter((e) => !otherScope(e, scope)).map((e) => ({ ...e, scope })).filter((e) => !requestFault(e, scope, network.genesis));
  /** I380: those are no part of the file either, and the next file of this device can have them: whoever restores this one does not have all that this device has. */
  const begun = o.includeStarting || o.keys ? 0 : (first?.plain ?? []).filter((e) => !otherScope(e, scope) && (e.phase === 'reserved' || e.phase === 'built')).length;
  if (!o.keys) for (const key of first?.bad ?? ['requests']) if (!targets.some((t) => t.key === lockKeyOf(key) || keyOf(t.contractAddress, t.privateStateId) === key)) skipped.push({ key, reason: first ? 'unreadable' : 'busy', ...(first ? {} : { retry: true }) }); // (it may be one)

  const got_ = (key: string) => again(() => o.journal.get(key), (e) => e instanceof JournalUnreadableError);
  // per key: journal first (2.3.2), then point and state
  let taken: Taken[] = [];
  let journal: JournalEntry[] = [];
  const take = async (list: typeof targets) => { for (const t of list) {
    const beside = first === null ? null : first.beside.get(t.key) ?? [];
    if (beside === null || beside.some((e) => entryFault(e, scope, network.genesis))) { skipped.push({ key: t.key, reason: 'busy', ...(first === null ? { retry: true } : {}) }); continue; }
    let entry: JournalEntry | null, legacy: JournalEntry | null;
    try { entry = await got_(t.key); legacy = await got_(keyOf(t.contractAddress, t.privateStateId)); }
    catch (err) { skipped.push({ key: t.key, reason: 'busy', ...(err instanceof JournalUnreadableError ? {} : { retry: true }) }); continue; } // unreadable entry: reconcile() / discard first
    if (entry?.landed !== undefined) { landed.add(t.key); seenLanded.add(entry.id); entry = null; } // I35 (ACCEPTANCE-RC3 #1) / I50: settled and saved, only not told yet: nothing to carry
    if (legacy && legacy.scope === undefined && legacy.landed === undefined) { skipped.push({ key: t.key, reason: 'no-scope' }); continue; } // an unscoped call is still open (I29)
    if (legacy && legacy.scope === undefined) landed.add(t.key);
    if (entry && o.includeStarting && (entry.phase === 'reserved' || entry.phase === 'built')) entry = null;
    if (entry && entry.phase !== 'submitting' && entry.phase !== 'submitted') { skipped.push({ key: t.key, reason: 'busy' }); continue; }
    if (entry && entryFault(entry, scope, network.genesis)) { skipped.push({ key: t.key, reason: 'busy' }); continue; } // never carried (2.2.2)
    const slot = { kind: 'state' as const, key: t.key, contractAddress: t.contractAddress, privateStateId: t.privateStateId };
    const got = await pointAndState(vault, slot).catch(unreadable);
    if (got === 'unreadable') { skipped.push({ key: t.key, reason: 'unreadable' }); continue; }
    if (got === null) { if (t.chosen) throw new BackupExportError('the vault holds no private state for a chosen key'); continue; }
    if (got === 'moving') { skipped.push({ key: t.key, reason: 'busy' }); continue; }
    if (got.meta.stateHash === 'opaque') { skipped.push({ key: t.key, reason: 'outside-range' }); continue; }
    taken.push({ slot, point: pointFields(got.meta), state: got.state });
    journal.push(...beside);
    if (entry) journal.push(entry); // with its req (I144): the restored device knows the same request again, and lets another one through
  } };
  await take(targets);
  // I850: a state that the port remembered can be older than the journal read beside it: another tab saved a request and told of it in between. Those keys once more, journal first
  const late = new Set(await vault.moved?.() ?? []);
  if (late.size) {
    taken = taken.filter((t) => !late.has(t.slot.key)); journal = journal.filter((e) => !late.has(lockKeyOf(e.key)));
    await take(targets.filter((t) => late.has(t.key) && !skipped.some((x) => x.key === t.key)));
  }

  // A call that stepped out of its slot while this was read would be in neither place, also when it landed and was saved after the
  // state was read: that key is read again another time. (One that is in the file, or landed before the state was read, is not lost.)
  const last = taken.length ? await listNow().catch(() => null) : first;
  const idsOf = (l: JournalEntry[] | null | undefined) => (l === null ? null : (l ?? []).map((e) => e.id).sort().join());
  const moved = new Set(taken.map((t) => t.slot.key).filter((k) => last === null || idsOf(last.beside.get(k)) !== idsOf(first?.beside.get(k)) || [...last.told].some(([id, key]) => key === k && !seenLanded.has(id) && !journal.some((e) => e.id === id))));
  if (moved.size) {
    for (const key of moved) skipped.push({ key, reason: 'busy', ...(last === null ? { retry: true } : {}) });
    taken = taken.filter((t) => !moved.has(t.slot.key)); journal = journal.filter((e) => !moved.has(lockKeyOf(e.key)));
  }

  // signing keys (1.4.2, off by default)
  const signing: Array<{ addr: string; point: PortMeta; key: unknown }> = [];
  if (o.includeSigningKeys) {
    const want = o.keys ? new Set(targets.map((t) => t.contractAddress)) : null;
    for (const raw of await vault.signingKeySlots()) {
      const addr = raw.toLowerCase();
      if (want && !want.has(addr)) continue;
      const got = await pointAndState(vault, { kind: 'signing', key: `signing-key:${addr}`, contractAddress: addr }).catch(unreadable);
      if (got === 'unreadable') { skipped.push({ key: `signing-key:${addr}`, reason: 'unreadable' }); continue; }
      if (got === null || got === 'moving' || got.meta.tombstone || got.meta.stateHash === 'opaque') { if (got === 'moving') skipped.push({ key: `signing-key:${addr}`, reason: 'busy' }); continue; }
      signing.push({ addr, point: pointFields(got.meta), key: got.state });
    }
  }

  // I168: a deployment that landed and nobody was told of, and a request on that contract under way now: one key, one entry (every version reads it
  // so). The request goes in; that the deployment landed shows in the state and the signing key beside it
  for (let i = deployments.length; i--;) if (deployments[i].landed !== undefined && journal.some((e) => e.key === deployments[i].key)) deployments.splice(i, 1);

  if (!o.partial) {
    if (skipped.length) throw new BackupIncompleteError(`it would leave out ${skipped.length} of the values here: ${[...new Set(skipped.map((s) => s.reason))].map((x) => LEFT_OUT[x]).join('; ')}. { partial: true } makes the file without them`, skipped);
    if (!taken.length && !signing.length && !deployments.length && !requests.length) throw new BackupIncompleteError('the vault holds no private state and no signing key for this account, so the file would be empty', skipped);
  }

  // group per contract, one official export each
  const byAddr = new Map<string, Taken[]>();
  for (const t of taken) { const l = byAddr.get(t.slot.contractAddress) ?? []; l.push(t); byAddr.set(t.slot.contractAddress, l); }
  for (const l of byAddr.values()) if (l.length > MAX_STATES) throw new BackupExportError(`one contract holds more than ${MAX_STATES} states (the official export's limit)`);
  const contracts: BackupPayload['contracts'] = [];
  let signingKeys: BackupPayload['signingKeys'];
  // one key for the exports and the box around them (official.ts)
  const by = o.sealKey ?? await newBackupKey(o.password), keys = keyring([{ ...by, password: o.password }]);
  for (const [addr, l] of byAddr) {
    const live = l.filter((t) => !t.point.tombstone);
    const exp = live.length ? await writeStates(by, live.map((t) => [t.slot.privateStateId, t.state])) : null;
    contracts.push({ contractAddress: addr, export: exp, points: l.map((t): KeyPoint => ({ v: 2, ...t.point, privateStateId: t.slot.privateStateId })) });
  }
  if (signing.length) signingKeys = { export: await writeSigningKeys(by, signing.map((s) => [s.addr, s.key])), points: signing.map((s): SigningPoint => ({ v: 2, ...s.point, contractAddress: s.addr })) };

  const backupId = globalThis.crypto.randomUUID();
  const payload: BackupPayload = {
    v: 2, kind, backupId, createdAt: new Date().toISOString(), network,
    anchor: { height: anchor.height, blockHash: anchor.blockHash, chainTime: anchor.chainTime },
    source: { vaultId: vault.vaultId, scope, callGuard: PORTABLE_SOURCE, ...(o.app ? { app: o.app } : {}) },
    contracts, ...(signingKeys ? { signingKeys } : {}), journal,
    ...(deployments.length ? { deployments } : {}), ...(requests.length ? { requests } : {}),
    ...(taken.some((t) => landed.has(t.slot.key)) ? { untold: taken.map((t) => t.slot.key).filter((k) => landed.has(k)) } : {}),
    ...(skipped.length + begun ? { missing: skipped.length + begun } : {}), ...(o.writer ? { writer: o.writer } : {}),
  };
  // the same checks an import runs (2.2.2): a file this code writes always opens
  try { await verifyContents(payload, o.password, keys); }
  catch (err) { throw new BackupExportError(`self-check failed: ${err instanceof Unreadable ? err.message : (err as Error)?.name ?? 'error'}`); }
  const nextOf = new Map(journal.filter((e) => e.slot === undefined && !e.refused).map((e) => [e.key, e]));
  const heldOf = ({ slot, point }: Taken) => { const e = nextOf.get(slot.key); return { key: slot.key, hashes: [point.stateHash, ...(e?.nextHash ? [e.nextHash] : [])], generation: point.generation + (e?.nextHash && !savedBy(point, e.id) ? 1 : 0) }; };
  const held: ExportResult['held'] = [
    ...taken.map(heldOf),
    ...signing.map((s) => ({ key: `signing-key:${s.addr}`, hashes: [s.point.stateHash], generation: s.point.generation })),
  ];
  // what a deployment leads to once it lands
  for (const h of deployments.flatMap(leadsTo)) if (!held.some((x) => x.key === h.key)) held.push(h);
  for (const e of requests) held.push(e.refused ? refusedOnly(e) : { key: requestKey(e.id), hashes: [] });
  for (const e of journal) if (e.refused) held.push(refusedOnly(e));
  return { file: await sealPayload(payload, by), backupId, createdAt: payload.createdAt, skipped, carried: journal.length + requests.length, held, open: [...journal, ...deployments, ...requests].map((e) => e.id) };
}
