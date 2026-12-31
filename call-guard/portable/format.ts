// Backup file format v2 (CONTRACTS 2): a sealed envelope around the official PrivateStateExport, plus points, pending
// journal entries and an anchor with the network identity. Pure: no I/O, no crypto of its own.
import { keyOf, sideKey, stateHash, assertJournalable, type JournalEntry } from '../src/browser.ts';
import { PBKDF2_ITERATIONS } from '../src/seal.ts';
import type { PortMeta } from './vault-port.ts';

export const FORMAT = 'call-guard-backup';
export const VERSION = 2;
/** source.callGuard of files this code writes (display only). */
export const PORTABLE_SOURCE = 'call-guard-portable/0.2.0';
/** Official limit of one export (PROBE-Q1 1). */
export const MAX_STATES = 10_000;

/** CONTRACTS 0.5: genesis decides; networkId alone cannot tell a restarted network. */
/** origin (ACCEPTANCE-RC3 #9): block 1, the chain instance; absent where the chain's reader gives none. */
export interface NetworkIdentity { networkId: string; genesis: string; origin?: string }
export interface Anchor { height: number; blockHash: string; chainTime: string }
/** The official export of one contract (PROBE-Q1 1): exactly these three fields. */
export interface PrivateStateExport { format: 'midnight-private-state-export'; encryptedPayload: string; salt: string }
export interface SigningKeyExport { format: 'midnight-signing-key-export'; encryptedPayload: string; salt: string }
/** CONTRACTS 2.2 KeyPoint = KeyMeta without next / updatedAt / outsideWrites, with the private-state id. */
export type KeyPoint = { v: 2 } & PortMeta & { privateStateId: string };
export type SigningPoint = { v: 2 } & PortMeta & { contractAddress: string };
export interface BackupPayload {
  v: 2; kind: 'backup' | 'archive'; backupId: string; createdAt: string; network: NetworkIdentity;
  anchor: Anchor; source: { vaultId: string; scope: string; callGuard: string; app?: string };
  contracts: Array<{ contractAddress: string; export: PrivateStateExport | null; points: KeyPoint[] }>;
  signingKeys?: { export: SigningKeyExport; points: SigningPoint[] };
  journal: JournalEntry[];
  /** Journal keys whose state holds a call that landed and that nobody had been told of when the file was made (I50, I35): another device cannot know it otherwise. Absent when there is none. */
  untold?: string[];
  /** I144: how many values the maker's vault held that are not in here (exportBackup({ partial: true })). To tell, never to judge by. */
  missing?: number;
  /**
   * I64 (2026-12-24): contract deployments of ./start that were under way when the file was made (deploymentFault): the
   * address, the signing key and the first private state of each, which nothing else in the file holds; and, as markers, the
   * ones that landed and nobody had been told of. Absent when there is none, and in
   * older files. A version that does not know the field reads the rest of the file and says nothing about it (docs/LIMITS.md).
   */
  deployments?: Carried[];
  /**
   * I200 (2026-12-26): calls on contracts without private state (requestFault): the open ones, as they stand in the journal, and those
   * that landed and nobody had been told of (`landed`). The rest of the file holds nothing of them. Absent when there is none, and in
   * older files. A version that does not know the field reads the rest and says nothing about it.
   */
  requests?: JournalEntry[];
  /**
   * I163 (0.2.0): which device wrote it (a random name, drawn once per device and account), the how-manieth it is at its place, and
   * that place (./start storeId). In here only: a store sees none of it. Absent in older files, which read this one without it.
   */
  writer?: Writer;
}
/** left (I198): the device that wrote it keeps its backups somewhere else since, and goes on: this one stays as it is. */
export interface Writer { device: string; n: number; place?: string; left?: true; /** I273: while that device writes there, every request of it goes only once it is in here: nothing it did is missing. Absent: a file saved by hand, or written where requests go ahead of it. */ all?: true; /** I273: that device goes on from a backup made then, and nobody has said yet whether requests were made after it: whoever goes on from here is asked in its place. */ gap?: string;
  /** I291, only where each device has a file of its own (./start folderStore): what that device put there before, "<hash> <n>" (n 0: one it took over), and the devices it took over from, each with the number of its last envelope then; last: the number of the last one that held anything its device had not put there before. */ sent?: string[]; past?: Record<string, number>; last?: number }

/** asked (I470): the fingerprint of what deploy() was asked for (the `req` of its entry), under a name of its own: an earlier version reads a file with `req` on a deployment as a broken one, and passes this over. */
export type Carried = JournalEntry & { asked?: string };
/** I60: circuitId of a deployment in ./start's journal of deployments, and what the nextPrivateState of its entry is. */
export const DEPLOYMENT = '(deploy)';
/** The privateStateId in the entry of a deployment of a contract without private state: this and the app's own name for that kind of contract. Its DeploymentState has no `state`. */
export const NO_STATE_ID = '(no private state) ';
export const hasNoState = (id: string) => id.startsWith(NO_STATE_ID);
export interface DeploymentState { v: 1; signingKey: unknown; state?: unknown; /** I234: of `state`. */ shape?: number }
export const isDeploymentState = (x: unknown): x is DeploymentState => isObj(x) && x.v === 1 && isObj(x.signingKey) && ('state' in x ? x.state !== undefined && x.state !== null && ('shape' in x ? isGen(x.shape) && Object.keys(x).length === 4 : Object.keys(x).length === 3) : Object.keys(x).length === 2);
/** The outer file (plain JSON, .cgbackup): exactly these four fields (2.1.1). */
export interface BackupFile { format: typeof FORMAT; v: 2; salt: string; box: string }

/** CONTRACTS 0.4: 'absent' for no state, stateHash inside I26, 'opaque' outside (never equal to anything, 3.5). */
export function H(s: unknown): string {
  if (s === null || s === undefined) return 'absent';
  try { assertJournalable(s); } catch { return 'opaque'; }
  return stateHash(s);
}
/** 'opaque' is unequal to every hash, itself included. */
export const sameHash = (a: string, b: string) => a === b && a !== 'opaque';
/** I167: a value and the request that led to it: enough of the hash to know it again, and the id of the journal entry, which a backup carries as it is. */
export const stepOf = (hash: string, id: string) => `${hash.slice(0, 22)} ${id}`;
/** I446: a value that no request made, but the app itself (a write, undoChange()): any id, with a word before it that no journal entry has. back: it went back to a point of the other side (I447). */
export const appStep = (hash: string, how: 'app' | 'back' = 'app') => stepOf(hash, `${how} ${globalThis.crypto.randomUUID()}`);
/** The step a record or point is at: one that names another value is none. */
export const stepHere = (m: { by?: string; stateHash: string }): string | undefined => (typeof m.by === 'string' && m.by.startsWith(`${m.stateHash.slice(0, 22)} `) ? m.by : undefined);
/** I885: this very value was saved by the request with this id: its entry can still be in the journal, but nothing of it is to come. Only the step a point stands on: one further back can be of a side that was given up. */
export const savedBy = (m: { by?: string; stateHash: string }, id: string): boolean => stepHere(m) === stepOf(m.stateHash, id);
/** I551: nothing is there because a request that landed left nothing (I472), or because one may have: its step has an id. What the app itself removed has no step, or an `app` one. */
export const endedHere = (m: { by?: string; stateHash: string }): boolean => { const [hash, id, more] = (stepHere(m) ?? '').split(' '); return hash === 'absent' && !!id && more === undefined; };
/** CONTRACTS 0.5: genesis in lower case without 0x (= the journal's network). */
export const normGenesis = (g: unknown) => typeof g === 'string' ? g.toLowerCase().replace(/^0x/, '') : '';
/** JournalEntry.req (src/core/request.ts): anything else in a file is left out, as if the request were not known. */
export const FINGERPRINT = /^[0-9a-f]{64}(?:\.[0-9a-f]{64}){1,2}$/;
export const ADDRESS = /^[0-9a-f]{64}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const isStr = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const isGen = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 1;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** A file the import cannot use at all (verdict 1, CONTRACTS 2.1.2 / 2.2.2). Carries no plaintext. */
export class Unreadable extends Error { readonly name = 'Unreadable'; why: 'file' | 'password' | 'contents' | 'newer' | 'older' = 'contents'; }
const bad = (why: string): never => { throw new Unreadable(why); };
/** The outer file itself: not a backup file, or damaged. Told apart from a box that did not open and from bad contents (ImportRow.why). */
const notFile = (why: string): never => { throw Object.assign(new Unreadable(why), { why: 'file' as const }); };
/** I234: written by a version after this one: nothing is wrong with the file, this page is old. */
const newer = (why: string): never => { throw Object.assign(new Unreadable(why), { why: 'newer' as const }); };

function checkPoint(p: unknown, where: string): void {
  if (!isObj(p)) bad(`${where} is not an object`);
  const o = p as Record<string, unknown>;
  if (Number.isSafeInteger(o.v) && (o.v as number) > 2) newer(`${where}.v is ${o.v}`);
  if (o.v !== 2) bad(`${where}.v is not 2`);
  if (o.shape !== undefined && !isGen(o.shape)) bad(`${where}.shape is not a whole number >= 1`);
  if (!isStr(o.root) || !isStr(o.lineage)) bad(`${where} has no root / lineage`);
  if (!isGen(o.generation)) bad(`${where}.generation is not a whole number >= 1`);
  if (!Array.isArray(o.ancestry) || o.ancestry.length > 16) bad(`${where}.ancestry is not a list of at most 16`);
  for (const a of o.ancestry as unknown[]) if (!isObj(a) || !isStr(a.lineage) || !isGen(a.generation) || (a.to !== undefined && !isStr(a.to))) bad(`${where}.ancestry holds a bad point`);
  if (o.stateHash !== 'absent' && !(typeof o.stateHash === 'string' && HEX64.test(o.stateHash))) bad(`${where}.stateHash is not a state hash (opaque states are never carried)`);
  if (o.by !== undefined && !isStr(o.by)) bad(`${where}.by is not a step`);
  if (o.past !== undefined && !(Array.isArray(o.past) && o.past.length <= 16 && o.past.every(isStr))) bad(`${where}.past is not a list of at most 16`);
  if ((o.tombstone === true) !== (o.stateHash === 'absent')) bad(`${where}: tombstone and stateHash 'absent' go together`);
  if (o.tombstone !== undefined && o.tombstone !== true) bad(`${where}.tombstone is not true`);
}
function checkExport(x: unknown, format: string, where: string): void {
  if (!isObj(x) || x.format !== format || !isStr(x.encryptedPayload) || !(typeof x.salt === 'string' && HEX64.test(x.salt))) bad(`${where} is not an official ${format}`);
}

/** The outer file (2.1): format, v, salt, box and nothing else. */
export function parseOuter(text: unknown): BackupFile {
  if (typeof text !== 'string') notFile('the file is not text');
  let o: unknown;
  try { o = JSON.parse(text as string); } catch { notFile('the file is not JSON'); }
  if (!isObj(o)) notFile('the file is not a JSON object');
  const f = o as Record<string, unknown>;
  if (f.format !== FORMAT) notFile('format is not call-guard-backup');
  if (Number.isSafeInteger(f.v) && (f.v as number) > VERSION) newer(`outer v is ${f.v}, not ${VERSION}`);
  if (f.v !== VERSION) notFile(`outer v is ${String(f.v).slice(0, 8)}, not 2`);
  if (!(typeof f.salt === 'string' && HEX64.test(f.salt))) notFile('salt is not 32 bytes of hex');
  if (typeof f.box !== 'string') notFile('box is missing');
  const extra = Object.keys(f).filter((k) => !['format', 'v', 'salt', 'box'].includes(k));
  if (extra.length) notFile(`outer fields beyond format / v / salt / box: ${extra.slice(0, 3).join(', ')}`);
  let env: unknown;
  try { env = JSON.parse(f.box as string); } catch { notFile('box is not an envelope'); }
  if (!isObj(env) || env.v !== 3) notFile('box is not envelope v3');
  // the two are outside the authenticated part and are not used to derive the key: any other value is a file this code did not write
  const e = env as Record<string, unknown>;
  if (e.kdf !== 'pbkdf2-sha256' || e.it !== PBKDF2_ITERATIONS) notFile('box names another key derivation than pbkdf2-sha256 with this version\'s iteration count');
  return f as unknown as BackupFile;
}

/** The decoded inner payload (2.2): shape only. The export contents and the entries are checked by the caller. */
export function checkPayloadShape(x: unknown, outerV: number): BackupPayload {
  if (!isObj(x)) bad('inner payload is not an object');
  const p = x as Record<string, unknown>;
  if (p.v !== outerV) bad('inner v differs from outer v');
  if (p.kind !== 'backup' && p.kind !== 'archive') bad('kind is not backup / archive');
  if (!isStr(p.backupId) || !isStr(p.createdAt)) bad('backupId / createdAt missing');
  const n = p.network as Record<string, unknown>;
  if (!isObj(n) || !isStr(n.networkId) || !isStr(n.genesis) || n.genesis !== normGenesis(n.genesis)) bad('network { networkId, genesis } missing or not normalised');
  if (n.origin !== undefined && (!isStr(n.origin) || n.origin !== normGenesis(n.origin))) bad('network.origin is not a normalised block hash');
  const a = p.anchor as Record<string, unknown>;
  if (!isObj(a) || !(Number.isSafeInteger(a.height) && (a.height as number) >= 0) || !isStr(a.blockHash) || !isStr(a.chainTime)) bad('anchor { height, blockHash, chainTime } missing');
  const s = p.source as Record<string, unknown>;
  if (!isObj(s) || !isStr(s.vaultId) || !isStr(s.scope) || !isStr(s.callGuard)) bad('source { vaultId, scope, callGuard } missing');
  if (!Array.isArray(p.contracts)) bad('contracts is not a list');
  const seenAddr = new Set<string>();
  for (const [i, c] of (p.contracts as unknown[]).entries()) {
    if (!isObj(c) || typeof c.contractAddress !== 'string' || !ADDRESS.test(c.contractAddress)) bad(`contracts[${i}].contractAddress is not a lower-case contract address`);
    const cc = c as Record<string, unknown>;
    if (seenAddr.has(cc.contractAddress as string)) bad(`contract ${i} appears twice`);
    seenAddr.add(cc.contractAddress as string);
    if (!Array.isArray(cc.points) || !(cc.points as unknown[]).length || (cc.points as unknown[]).length > MAX_STATES) bad(`contracts[${i}].points is empty or too long`);
    const ids = new Set<string>();
    for (const [j, pt] of (cc.points as unknown[]).entries()) {
      checkPoint(pt, `contracts[${i}].points[${j}]`);
      const id = (pt as Record<string, unknown>).privateStateId;
      if (!isStr(id)) bad(`contracts[${i}].points[${j}] has no privateStateId`);
      if (ids.has(id as string)) bad(`contracts[${i}] carries a private-state id twice`);
      ids.add(id as string);
    }
    const live = (cc.points as Array<{ tombstone?: true }>).some((pt) => !pt.tombstone);
    if (cc.export === null) { if (live) bad(`contracts[${i}].export is null but it carries states`); }
    else { checkExport(cc.export, 'midnight-private-state-export', `contracts[${i}].export`); if (!live) bad(`contracts[${i}] carries an export but only tombstones`); }
  }
  if (p.signingKeys !== undefined) {
    const sk = p.signingKeys as Record<string, unknown>;
    if (!isObj(sk)) bad('signingKeys is not an object');
    checkExport(sk.export, 'midnight-signing-key-export', 'signingKeys.export');
    if (!Array.isArray(sk.points) || !(sk.points as unknown[]).length) bad('signingKeys.points is empty');
    const addrs = new Set<string>();
    for (const [j, pt] of (sk.points as unknown[]).entries()) {
      checkPoint(pt, `signingKeys.points[${j}]`);
      const addr = (pt as Record<string, unknown>).contractAddress;
      if (typeof addr !== 'string' || !ADDRESS.test(addr) || addrs.has(addr)) bad(`signingKeys.points[${j}].contractAddress is bad or repeated`);
      addrs.add(addr as string);
    }
    // a removed signing key travels as a tombstone point next to the live ones (as vault.archive() writes it)
    if (!(sk.points as Array<{ tombstone?: true }>).some((pt) => !pt.tombstone)) bad('signingKeys carries an export but only tombstones');
  }
  if (!Array.isArray(p.journal)) bad('journal is not a list');
  if (p.deployments !== undefined && !Array.isArray(p.deployments)) bad('deployments is not a list');
  if (p.requests !== undefined && !Array.isArray(p.requests)) bad('requests is not a list');
  if (p.writer !== undefined && !(isObj(p.writer) && isStr(p.writer.device) && isGen(p.writer.n) && (p.writer.place === undefined || isStr(p.writer.place)) && (p.writer.left === undefined || p.writer.left === true) && (p.writer.all === undefined || p.writer.all === true) && (p.writer.gap === undefined || (isStr(p.writer.gap) && Number.isFinite(Date.parse(p.writer.gap))))
    && (p.writer.sent === undefined || (Array.isArray(p.writer.sent) && p.writer.sent.every(isStr))) && (p.writer.past === undefined || (isObj(p.writer.past) && Object.values(p.writer.past).every(isGen))) && (p.writer.last === undefined || isGen(p.writer.last)))) bad('writer is not { device, n, place?, left?, all?, gap?, sent?, past?, last? }');
  if (p.untold !== undefined && (!Array.isArray(p.untold) || p.untold.some((k) => !isStr(k)))) bad('untold is not a list of keys');
  return p as unknown as BackupPayload;
}

/**
 * CONTRACTS 2.2.2, per carried entry: its key is keyOf(lower-case address, id, source.scope), its scope and network
 * are the file's, phase submitting / submitted, tx ids and a TTL, prevHash, nextHash = stateHash(nextPrivateState)
 * inside I26, one entry per key. Returns why it is refused, or null. Both export (refuses to carry it) and import
 * (the whole file is unreadable) use it.
 */
export const entryFault = (e: unknown, scope: string, genesis: string): string | null => faultOf(e, scope, genesis, (x) => (isStr(x.privateStateId) ? keyOf((x.contractAddress as string).toLowerCase(), x.privateStateId as string, scope) : null));
/** slotOf: the key of the slot such an entry belongs to; null: it lacks what names it. */
function faultOf(e: unknown, scope: string, genesis: string, slotOf: (x: Record<string, unknown>) => string | null): string | null {
  if (!isObj(e)) return 'an entry is not an object';
  const x = e as Record<string, unknown>;
  const slot = isStr(x.contractAddress) ? slotOf(x) : null, beside = x.slot !== undefined;
  if (slot === null || !isStr(x.id) || !isStr(x.circuitId)) return 'an entry lacks contractAddress / privateStateId / id / circuitId';
  if (beside ? x.slot !== slot || x.key !== sideKey(slot, x.id as string) : x.key !== slot) return 'an entry key is not keyOf(address, id, source.scope), or its place beside that slot';
  if (x.scope !== scope) return 'an entry was written for another account';
  if (normGenesis(x.network) !== genesis || !genesis) return 'an entry was written on another network';
  if (x.phase !== 'submitting' && x.phase !== 'submitted') return 'an entry is not submitting / submitted';
  // I151 (I35 S8): a call the wallet refused, one moved aside (<slot>.r.<id>) and one that went past refused calls are carried with
  // their marks: what guards a double landing is those marks and the entries beside the slot (all of them: exportBackup leaves the key out otherwise).
  if (x.refused === undefined ? beside || x.passedBy !== undefined : typeof x.refused !== 'string' || !Number.isFinite(Date.parse(x.refused))) return 'an entry has a mark of a refused call (I35 S8) that does not fit';
  if ((x.refusedBy !== undefined && x.refusedBy !== 'node') || (x.passedBy !== undefined && (!beside || !isStr(x.passedBy))) || (x.passedRefused !== undefined && !(Array.isArray(x.passedRefused) && x.passedRefused.every(isStr)))) return 'an entry has a mark of a refused call (I35 S8) that does not fit';
  if (x.noResend !== undefined && (typeof x.noResend !== 'string' || !Number.isFinite(Date.parse(x.noResend)))) return 'an entry has a mark of a refused call (I174) that does not fit';
  if (x.landed !== undefined) return 'an entry is a marker of a call that landed';
  if (x.fallibleIn !== undefined && !(Array.isArray(x.fallibleIn) && x.fallibleIn.every((n) => Number.isSafeInteger(n) && n > 0))) return 'an entry has bad segments (I150)';
  if (!Array.isArray(x.txIds) || !x.txIds.length || x.txIds.some((t) => typeof t !== 'string' || !/^[0-9a-fA-F]+$/.test(t))) return 'an entry has no tx ids';
  if (typeof x.ttl !== 'string' || !Number.isFinite(Date.parse(x.ttl))) return 'an entry has no TTL';
  if (x.carriedTx !== undefined && (typeof x.carriedTx !== 'string' || x.tx !== undefined)) return 'an entry has bad carried bytes (I152)';
  if (!isStr(x.prevHash)) return 'an entry has no prevHash';
  if (x.era !== undefined && !isStr(x.era)) return 'an entry era is not a string';
  try { assertJournalable(x.nextPrivateState, 'entry'); } catch { return 'an entry next state is outside the journal range (I26)'; }
  if (x.nextHash !== stateHash(x.nextPrivateState)) return 'an entry nextHash does not match its next state';
  return null;
}

/**
 * I200: entryFault for a call without private state. The name of its slot comes from the journal of the device that made it (tag(), I56), so
 * it is only looked at for its form: what tells the request again is `req`. One that landed (`landed`) carries no transaction any more.
 */
export function requestFault(e: unknown, scope: string, genesis: string): string | null {
  if (!isObj(e) || e.privateStateId !== '') return 'a request is not one without private state';
  if (typeof e.contractAddress !== 'string' || !ADDRESS.test(e.contractAddress)) return 'a request has no lower-case contract address';
  const { landed, ...x } = e;
  if (landed !== undefined && (!isStr(landed) || x.tx !== undefined || x.carriedTx !== undefined)) return 'a request that landed is marked wrong';
  if (x.refused === '') delete x.refused; // (as a marker of a call nobody refused has it)
  if (x.req !== undefined && !(typeof x.req === 'string' && FINGERPRINT.test(x.req))) return 'a request has a bad fingerprint';
  return faultOf(x, scope, genesis, () => { const slot = x.slot ?? x.key; return typeof slot === 'string' && HEX64.test(slot) ? slot : null; });
}

/**
 * I64: entryFault for a deployment, carried as it stands in the journal of deployments. A refused one may travel: it has a contract
 * address of its own, so no other call can land on the same state. A marker (`landed`) carries no key and no state: they are in the
 * device's records.
 */
export function deploymentFault(e: unknown, scope: string, genesis: string): string | null {
  if (!isObj(e) || e.circuitId !== DEPLOYMENT) return 'a deployment is not one';
  if (typeof e.contractAddress !== 'string' || !ADDRESS.test(e.contractAddress)) return 'a deployment has no lower-case contract address';
  if (e.req !== undefined) return 'a deployment carries req';
  if (e.slot !== undefined || e.passedBy !== undefined || (Array.isArray(e.passedRefused) && e.passedRefused.length)) return 'a deployment is marked as one beside another';
  const { refused, landed, ...x } = e;
  if (refused !== undefined && typeof refused !== 'string' || landed !== undefined && !isStr(landed)) return 'a deployment has a bad refused / landed';
  if (landed !== undefined && (x.nextPrivateState !== undefined || x.tx !== undefined)) return 'a deployment that landed carries its key or its transaction';
  const why = entryFault(landed === undefined ? x : { ...x, nextHash: stateHash(undefined) }, scope, genesis);
  if (why !== null) return why;
  return landed !== undefined || (isDeploymentState(x.nextPrivateState) && ('state' in x.nextPrivateState) === !hasNoState(String(x.privateStateId))) ? null : 'a deployment has no signing key or no first private state';
}
