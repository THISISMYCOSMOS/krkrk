// call-guard/start: the device's backup (INVARIANTS I51-I53). ./portable makes and reads the file (a sealed envelope around
// the official exports, points, open calls); this file only decides what the start path does with it, so that an app has two
// buttons and one sentence each:
//   makeBackup()              everything this device holds of the connected wallet account, sealed with its recovery code here
//   restoreBackup(file, code) portable's verdicts as they are: it never overwrites a newer or parted state, and asks nothing
//   onBackup(advice | null)   whether the last file made or restored here still holds everything stored here
// and, with backup: 'first' (I161-I165), setUpBackup(): a request on a contract with private state goes to the wallet only once a
// backup that holds that state is somewhere else and the person has the code. Two things, asked apart: ready (a place is chosen,
// and the code was asked back: gate(), before anything is built) and held (the envelope is written there: hold(), right before the hand-over).
// "Holds everything" is all that can be known: a file was made. Whether the person saved it, and wrote the code down, is not
// known here, and no text says "you are backed up" (advice.ts).
//
// The recovery code: drawn once per install and wallet account, on the first backup, and kept in that account's vault (Vault.record: encrypted with the
// store's password, which on this path is the device secret kept beside it: whoever can run code on this origin or read this
// browser profile can read the code, as they can read the states themselves). Every makeBackup() of that account gives the same code. A device
// without one takes over the code it restores with, so an account has one code across devices; a device that has handed out
// its own keeps it. Another wallet account in the same browser has its own code, and no file of one holds anything of the
// other: the file name carries four characters that go with the code (labelOf), which say nothing about the account. It is never derived from the device secret (a file must open without this device), and never in an error,
// an event, an advice text, the journal or a file.
import { exportBackup, importBackup, requestKey, fromVault, keyring, newBackupKey, openBox, type BackupKey, type Keys, type Writer, type AnchorReader, type BackupPayload, type ExportResult, type GuardLike, type ImportChoice, type ImportContext, type ImportReport, type ImportRow } from '../portable/index.ts';
import { pick as metaOf, type Slot } from '../portable/vault-port.ts';
import { savedBy } from '../portable/format.ts';
import { bringBack, onlyEnded, onlyRemoved } from './removed.ts';
import { keyOf, lockKeyOf, wasNotSent, type EntryInfo, type JournalEntry, type JournalStore } from '../src/browser.ts';
import { encode } from '../src/core/codec.ts';
import { unreadStore } from './unread.ts';
import { again as reads, listAll } from '../src/core/again.ts';
import { otherScope } from '../src/core/decide.ts';
import { sameRequest, type Request } from '../src/core/request.ts';
import { H, OPAQUE, ABSENT, type LockManagerLike, type Vault } from '../vault/index.ts';
import { adviceForFailure, backupAdvice, BackupFirstError, codeOfCause, NOTE, SAY, type Advice, type AdviceCode, type AdviceContext } from './advice.ts';
import { folderStore, type AutoFolder, type AutoState } from './autofile.ts';
import { drawCode, groupOf, labelOf, readCode } from './code.ts';
import { alike, choicesFor, hashesOf, isKey, lacks as lacksOf, standOf, type Fate, type Side, type SidesDeps, type Values } from './sides.ts';
import { after, asked, hashIn, hashOf, knows, SENT, StoreError, storeFile, storeId, type BackupStore, type KeptKey, type KeyStore, type StoreFile, type StoreState } from './place.ts';
import { pressIn } from './waits.ts';

/** ok: save `file` and show `code` to the person; `advice` says so. ok: false: no file, `advice` is what to do. */
export type BackupResult =
  | { ok: true; file: File; /** The recovery code of the files this device makes for this wallet account. For the screen only: do not log it or send it anywhere. */ code: string; advice: Advice }
  | { ok: false; advice: Advice; error?: unknown };
/** ok: this device now holds everything the file holds, or something later of the same history. `report`: portable's rows, for a log (state hashes, no states, no code). */
export interface RestoreResult { ok: boolean; advice: Advice; report?: ImportReport; error?: unknown }

/** What the vault keeps for this file (Vault.record 'backup'): one record per wallet account, as everything in the vault. */
interface Kept {
  v: 1;
  /** The recovery code of this device's files for this account. */
  code?: string;
  /** The last file handed out or restored here: per key the state hashes it holds or leads to, and `#<the last generation it covers>`. */
  holds?: Record<string, string[]>;
  /** The same, of a file only (the envelope in the store counts for `holds` too, until it is deleted). */
  file?: Record<string, string[]>;
  /** The same, of the file that is written by itself (I90). */
  auto?: Record<string, string[]>;
  /** State hashes the calls lead to that a restore brought along and journaled here: this device settled them itself. Of one without private state (I200) the key of its row. */
  took?: string[]; // (I436: and of one that its person ended here with OK: a backup that has it has nothing this device does not know of)
  /** I271: ids of requests that hold() stopped, although a file that has them may be out (the store took it, and its answer was lost): a restore of that file here does not bring them back. */
  stopped?: string[];
  /** I425: requests that came here with a backup and were never sent from here, by entry id: the device that wrote that backup, and the number of it. */
  came?: Record<string, { device: string; n: number }>;
  /** Set right before a restore writes; still there when no restore runs: it was cut off. The code goes with it, so that the device does not draw another one after such a cut; keys: what it was about to write. */
  restoring?: { code: string; keys: string[]; /** I475: of which envelope, and the requests it brings (entry ids). */ of?: { device: string; n: number; place?: string; ids: string[] } };
  /** I161: where the backups go. window, store: written by themselves; hand: files the person saves. */
  place?: 'store' | 'window' | 'hand';
  /** The person gave a part of the code back, or came with it. */
  confirmed?: true;
  /** continueWithout(): since when (ISO). */
  without?: string;
  /** I245: in the place of this code was an envelope of the network before (the same name, made anew): it stays there, and the envelopes of this network are beside it. */
  beside?: { code: string; net: string };
  /** I163: this device's name inside the envelopes (and in the name of its file in a folder, I290), the number of the last one it made, and what it put into the store or the folder or took over from there, the last one first: "<hash> <its own number, 0 for one it took over>". */
  device?: string; n?: number; sent?: string[]; /** Which of them `auto` tells about. */ of?: string;
  /**
   * Something of this device is in the store: another device could go on from it. Not said of a first write whose answer never came (docs/LIMITS.md). 'maybe': what is here came
   * with a file of another device, and that one can have its backups there: it is asked for as well, and hears that this one goes on (I163, I198).
   */
  there?: boolean | 'maybe';
  /** This device's backups go somewhere else since, and what is in the store says so (Writer.left). */
  left?: true;
  /** The same of the folder: its file there does not say so yet. What it holds (as `auto` before). */
  leaves?: Held; /** I291: the number of the last envelope in the folder that held something new. */ last?: number;
  /** I293: the files in the folder that nobody can read, of which the person was told and went on. */
  noted?: string;
  /** I902: what this device's machine looked like when it took its name (BackupDeps.machine). */ machine?: string;
  /** The devices this one took over from, each with the number of its last envelope then. Numbers of one device only are compared. */
  past?: Record<string, number>;
  /**
   * I163: another device goes on with this data (its envelope was in the store: 'device', or in the folder: 'folder'), or what this device had in the
   * store is not there any more, and nobody can say whether another one went on with it ('gone'). Kept here, not in the page: the envelope that showed it can be gone at the next look. Only a press ends it: takeOver(), a restore, setUpBackup(), continueWithout().
   */
  other?: 'device' | 'folder' | 'gone';
  /** I273: what is here came from a backup that need not hold everything its device did: when that one was made. The first new request is held once with that sentence; the press after it is the person's word. */
  gap?: string;
  /** What the person was told of once and has to answer with another press (askOnce(), 'gone'): kept, for a program can be a new process at each request. */
  heard?: string[];
  /** I169: the ids of the requests that are open in the envelope there. */
  open?: string[];
  /** Requests that are in the envelope there as they will stand in the journal in a moment (hold()), by entry id: another tab's envelope has them as well. How they will stand is in a record of its own (Going): the bytes of a transaction are in it, and this one is read all the time. */
  going?: string[];
}
/** vault.record('going'): of the requests in Kept.going, by entry id, what differs from the journal. without: what the entry there has and this has not (I320: the refusal of the transaction before). */
type Going = Record<string, Partial<JournalEntry> & { without?: string[] }>;
/** What is stored here: by key, the hash, the generation, the contract (lower case) and the step that led to it. */
type Now = Map<string, { hash: string; n: number; at: string; by?: string }>;
type Held = Record<string, string[]>;
type Say = { code: AdviceCode; what?: keyof typeof SAY; notes?: (keyof typeof NOTE)[]; /** {n}, {nth} and {when} (ISO) of a text. */ n?: number; nth?: number; when?: string; /** {min} (I462). */ min?: number };
/** I603: it stands at the proof server or in the wallet: nothing was handed over, so no time of the chain ends it. */
const unsent = (e: { readonly phase?: string }) => e.phase === 'reserved' || e.phase === 'built';

/** What setUpBackup() used. store: the app's own; window: a folder in which the browser keeps a file of this device by itself; share: the phone's share sheet; file: `file` is to be saved by the app. */
export type BackupPlace = 'store' | 'window' | 'share' | 'file';
/**
 * ok: show `code` until the person says it is written down, then hide it and ask codeQuestion(); confirmed: it was asked before.
 * file: to be saved (how: 'file'), or a copy of what was shared. None: nothing is stored on this device yet.
 */
export type SetUpResult = { ok: true; how: BackupPlace; code: string; confirmed: boolean; file?: File; advice: Advice; /** I773: what showCode or ask of the app threw. */ error?: unknown } | { ok: false; advice: Advice; error?: unknown };
/** What the app's backup screen can do. With showCode and ask, setUpBackup() goes through to the end by itself. */
export interface BackupScreen {
  /** Show the code with this sentence until the person presses "I wrote it down", hide it, and only then resolve. */
  showCode?: (code: string, text: string) => Promise<unknown>; // (also at each later press of the backup button: a person who forgot the code sees it again on the device that has it)
  /** Ask this question; what the person typed, or null when they closed it. */
  ask?: (question: string) => Promise<string | null>;
  /** Download this file. */
  saveFile?: (file: File) => unknown;
}
/** @internal I804: what the app gives as its screen may be an object of a class: a copy made with `...` has none of its functions, and a file that is never saved would be called saved. */
export const ownScreen = <T extends { with?: BackupPlace } & BackupScreen>(o: T): T => {
  const { ask, showCode, saveFile } = o, at = o.with;
  return { ...o, ...(at === undefined ? {} : { with: at }), ...(ask && { ask: ask.bind(o) }), ...(showCode && { showCode: showCode.bind(o) }), ...(saveFile && { saveFile: saveFile.bind(o) }) };
};
/** code: only after three wrong answers: show it once more. */
export type ConfirmResult = { ok: true; advice: Advice } | { ok: false; advice: Advice; code?: string };
/**
 * A request waits for the backup: `advice` says why. Open the app's backup screen; its button calls setUpBackup(), which does what is missing.
 * cancel: only while a request waits for the file that holds it to be saved (I205): the person does not want it after all. Saving the file sends it.
 */
export interface BackupNeed { advice: Advice; cancel?: () => void }
/** The phone's share sheet. send: from a press only. */
export interface ShareSheet { phone: boolean; send(file: File): Promise<'shared' | 'closed' | 'no'> }
export function shareSheet(n: any = (globalThis as any).navigator): ShareSheet | undefined {
  if (typeof n?.canShare !== 'function' || typeof n.share !== 'function') return undefined;
  return { phone: (globalThis as any).matchMedia?.('(pointer: coarse)')?.matches === true, async send(file) {
    // (Chrome on Android shares files of known kinds only; a restore looks into the file, not at its name)
    const f = [file, new File([file], `${file.name}.txt`, { type: 'text/plain' })].find((x) => { try { return n.canShare({ files: [x] }); } catch { return false; } });
    if (!f) return 'no';
    try { await n.share({ files: [f] }); return 'shared'; } catch (e) { return (e as Error)?.name === 'AbortError' ? 'closed' : 'no'; }
  } };
}

export interface BackupDeps {
  name: string; networkId: string; era?: string;
  /** I902: something that is another on another machine and stays as it is on this one. undefined: nobody can say. */ machine?: () => Promise<string | undefined> | string | undefined;
  vault: Vault; journal: JournalStore; locks: LockManagerLike;
  guard: Omit<GuardLike, 'pending'> & { pending(): Promise<{ entries: ReadonlyArray<EntryInfo>; unreadable: ReadonlyArray<{ key: string; error?: string; retry?: true }> }> };
  /** The journal of deployments (start/deploy.ts, I64): recorded(), null when this device has none; journal(), made if it has to be. */
  deploys: { recorded(): Promise<JournalStore | null>; journal(): JournalStore | null; reconcile(): Promise<ReadonlyArray<{ entry?: { id: string }; outcome: string }>> };
  /** Where the network is read (portable's anchor). */
  anchor: { indexerUri: string } | { anchor: AnchorReader };
  ctx: AdviceContext;
  /** Acknowledges the refused calls that landed on these slots (I35): the result of this restore tells the person. */
  tell: (slots: string[]) => Promise<void>;
  /** I369: when the first request on these slots was pressed that ends only with its person's OK; its row is shown once more. */
  asks: (slots: string[]) => Promise<string | undefined>;
  /** This device and the backup each went on with a record the start path keeps (a payment, steps). true: the one here has nothing the other lacks but what never went out: that one is taken. */
  yields: (at: { contractAddress: string; privateStateId: string }, here: unknown, there: unknown) => Promise<boolean>;
  /** I383: the other way round: the one here has all that the backup's has: it stays. */
  keeps: (privateStateId: string, here: unknown, there: unknown) => boolean | Promise<boolean>;
  /** I404, I421: each has a transaction of its own under way for one payment, or for one step. true: the record here knows of both now, and nobody is asked. */
  both: (at: { contractAddress: string; privateStateId: string }, here: unknown, there: unknown, /** A request of this device holds the restore. */ held: boolean) => Promise<boolean>;
  /** I323: a private state that is only a note of the start path, removed by it when it is done with (a key on its way). Never one of the app. */
  isNote: (privateStateId: string) => boolean;
  /** I244, I271 (start/sides.ts). */
  /** I462: in how many minutes these are over at the latest. */ minutes: (es: readonly { readonly txIds?: readonly string[]; readonly ttl?: string }[]) => Promise<number>;
  aside: SidesDeps['aside']; counts: SidesDeps['counts']; /** What became of a request that was under way when a backup was made. Throws when the chain cannot be read. */ fate: (e: JournalEntry) => Promise<Fate>;
  /** Contracts (lower-case addresses) this page asked for and found no state of. */
  missing: ReadonlySet<string>;
  onBackup?: (advice: Advice | null) => void;
  /** I90-I93, I290: the folder in which a file of this device is written by itself, once the person picked it. */
  auto?: AutoFolder; fileMs?: number;
  /** backup: 'first'. Without it nothing here holds up a request. */
  first?: boolean;
  /** I248: every request waits for its envelope where the page writes it by itself (a store, a chosen folder). true: also where its person saves a file by hand. false: only the first ones of a contract. */
  strict?: boolean;
  store?: BackupStore; keys: KeyStore; share?: ShareSheet; /** Instead of one drawn here (StartEnvironment.code). */ code?: string;
  onNeeded?: (need: BackupNeed) => void;
  /** How long a request waits for an envelope that is not the first one of its contract, and when a store that failed is tried again. */
  laterMs?: number; retryMs?: number; /** How long nothing happens before the envelope is written once more only to leave a told request out (I169). */ tidyMs?: number; /** How long a request waits for its person to save the file that holds it (I205). */ handMs?: number; /** How long a request waits for its person to allow the backup folder (I255). */ askMs?: number;
}

/** vault.record('fresh'): the first states joinAsNew() made here, by key, and (was) the one a restore put aside for the backup's. */
type Fresh = { v: 1; made: Record<string, { address: string; hash: string; was?: unknown }> };

const HEAD = '"call-guard-backup"';
/** The file as text; null: not a backup file (told from its first bytes, so a film picked by mistake is not read); unread: it is one, or nobody can say, and it cannot be read to its end (too big for this browser, or gone meanwhile: I359). */
async function contentOf(file: unknown): Promise<string | null | { unread: unknown }> {
  if (typeof file === 'string') return file.slice(0, 300).includes(HEAD) ? file.replace(/^\uFEFF/, '') : null;
  const f = file as Blob | null | undefined; if (typeof f?.text !== 'function' || typeof f.slice !== 'function') return null;
  try { return (await f.slice(0, 300).text()).includes(HEAD) ? await f.text() : null; } catch (error) { return { unread: error }; }
}
/** I604: when a backup was made, as the name of its file says it. The last block is up to a minute older; its time counts only where the clock of that device was wrong (I273).
 * I720: or the chain (or its indexer) stood still, and nobody can tell which; it was made then or later in either case, and a time without a fraction of a second says that. */
const madeAt = ({ anchor, createdAt }: Pick<ImportReport, 'anchor' | 'createdAt'>) => (anchor && Number.isFinite(Date.parse(anchor.chainTime)) && !(Math.abs(Date.parse(createdAt ?? '') - Date.parse(anchor.chainTime)) < 120_000) ? new Date(anchor.chainTime).toISOString().replace(/\.\d+Z$/, 'Z') : createdAt);
const fileName = (name: string, label: string, d: Date) => { const p = (n: number) => String(n).padStart(2, '0'); return `${name}-${label}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.cgbackup`; };
const holdsOf = (rows: ImportRow[]): Held => ({ ...Object.fromEntries(rows.flatMap((r) => r.leadsTo ?? []).map((h) => [h.key, h.hashes])), ...Object.fromEntries(rows.filter((r) => r.key && r.backup).map((r) => [r.key!, [r.backup!.stateHash, ...(r.carriedHash && !r.refusedOnly ? [r.carriedHash] : [])]])) });

/** A record the start path keeps, and no data of the app: '(payment)', '(steps)', the note of a key. */
const isOwn = (id: string | undefined) => id !== undefined && id.startsWith('(');
/**
 * One recommendation for a whole import, the worst row first. The states decide; a signing key that was not replaced is
 * told beside it (keys: of an envelope: it is a side as the states are, for this device is going to write over the only copy, I380). took: whether this device settled a call itself that an earlier restore brought here (its next-state hash).
 * fate: what the chain says of one that was under way when the backup was made (start/sides.ts).
 * mark: what becomes of the "restore is running" mark (Kept.restoring): 'none' the restore came to its end;
 * 'stays' a part of the backup is on the device and the rest is not; 'before' this file did nothing, so an earlier restore
 * that was cut off is still cut off.
 */
export function sayOfReport(report: ImportReport, took: (hash: string) => boolean = () => false, fate: (hash: string) => Fate = () => 'open', keys = false): Say & { ok: boolean; mark: 'none' | 'stays' | 'before' } {
  let notes: (keyof typeof NOTE)[] = [];
  const no = (code: AdviceCode, what?: keyof typeof SAY, mark: 'none' | 'stays' | 'before' = 'before') => ({ ok: false, mark, code, ...(what ? { what } : {}), ...(notes.length ? { notes } : {}) });
  const whole = report.rows.find((r) => r.key === undefined);
  if (whole) {
    switch (whole.why) {
      case 'password': return no('backup-code-other'); case 'newer': return no('app-outdated', 'newerFile'); case 'older': return no('backup-unreadable', 'olderFile'); // (I331)
      case 'account': return no('backup-other-account');
      case 'network': return no('backup-other-network');
      case 'restarted': return no('backup-other-network', 'networkRestarted');
      default: return no('backup-unreadable');
    }
  }
  const rows = report.rows, states = rows.filter((r) => !isKey(r)), judged = states.length ? states : rows;
  if (!rows.length && !report.missing) return { ok: true, mark: 'none', code: 'backup-same', notes: [] }; // (all it ever held were requests, and they are over: I200)
  if (report.applied !== 'all') return no('restore-unfinished', undefined, report.applied === 'partial' ? 'stays' : 'before');
  // what was brought in stays, whatever is said about the rest
  const brought = rows.some((r) => r.changed);
  const about: (keyof typeof NOTE)[] = [
    ...(states.some((r) => r.verdict === 'carried' && !r.refusedOnly && r.outcome !== 'stored' && r.outcome !== 'dropped') ? ['underWay' as const] : []),
    ...(rows.some((r) => r.changed && r.untold) ? ['untoldThere' as const] : []),
    ...(report.missing && rows.some((r) => r.changed) ? ['notAllThere' as const] : []),
    ...(states.some((r) => (r.sideBySide && !report.ownFile && !isOwn(r.target?.privateStateId)) || alike(report, r, took).map(fate).includes('landed')) ? ['sideBySide' as const] : []),
    ...(rows.some((r) => isKey(r) && (r.verdict === 'diverged' || r.verdict === 'unknown')) ? ['otherKey' as const] : []),
  ];
  if (brought) notes = ['restRestored', ...about.filter((n) => n !== 'otherKey')];
  const busy = judged.filter((r) => r.verdict === 'busy').map((r) => r.why);
  if (busy.includes('other-network')) return no('store-other-network');
  if (busy.includes('entry-unreadable')) return no('unreadable');
  if (busy.includes('era') || busy.includes('no-point') || busy.includes('no-deploys')) return no('app-config');
  if (busy.includes('tell-first')) return no('refused-landed', 'refusedLandedFirst');
  if (busy.length) return no('previous-call-open', 'restoreWaits');
  const stands = [...judged, ...(keys && judged !== rows ? rows.filter((r) => isKey(r) && (r.verdict === 'diverged' || r.verdict === 'unknown')) : [])].map((r) => standOf(report, r, took, fate));
  if (stands.includes('apart')) return no('backup-parted', undefined, 'none');
  if (stands.includes('waits')) return no('backup-older', 'olderCall', 'none'); // nobody can say yet which of the two is newer
  const code = judged.some((r) => r.verdict === 'fresh' || r.verdict === 'newer' || r.verdict === 'carried') ? 'restored' : judged.some((r) => r.verdict === 'older') ? 'backup-older' : 'backup-same';
  return { ok: true, mark: 'none', code, notes: about };
}

export function createBackups(d: BackupDeps) {
  const { vault, locks, ctx } = d;
  const port = fromVault(vault);
  /** For one envelope: what this page has read and nobody wrote since is not read again for each of them (I371). */
  const quick = async (): Promise<typeof port> => {
    let its = await vault.known(); const said = new Map<string, { slot: Slot; was: string }>(), late = new Set<string>();
    const of = (slot: Slot) => (late.has(slot.key) ? null : its(slot.contractAddress, slot.kind === 'state' ? slot.privateStateId : undefined)), point = (x: ReturnType<typeof its>) => (x ? `${x.meta.lineage} ${x.meta.generation} ${x.meta.stateHash}` : '');
    return { ...port, get vaultId() { return port.vaultId; }, get scope() { return port.scope; },
      meta: async (slot) => { const x = of(slot); if (!x) { said.delete(slot.key); return port.meta(slot); } said.set(slot.key, { slot, was: point(x) }); return metaOf(slot.kind === 'state' ? { ...x.meta, key: slot.key } : x.meta, slot.kind === 'state'); },
      read: async (slot) => { const x = of(slot); return x ? x.state : port.read(slot); },
      // I850: what is known is as of one moment, and the journal is read after it. One look at the count of writes says which of the answers are not what stands there now
      moved: async () => { its = await vault.known(); const out = [...said].filter(([, { slot, was }]) => point(of(slot)) !== was).map(([k]) => k); said.clear(); for (const k of out) late.add(k); return out; } };
  };
  // Calls hold it shared for as long as they run; a restore takes it alone, or not at all. So no call is built on a state
  // that is being replaced, in any tab. (Outside it, portable still compares before it writes.)
  const LOCK = `call-guard-start:${d.name}:backup`;
  const read = () => reads(() => vault.record<Kept>('backup')); // (I332: asked again when it fails; what fails still is thrown, and is never "there is none")
  const keep = (fn: (k: Kept) => Kept | undefined) => vault.record<Kept>('backup', (k) => fn(k ?? { v: 1 }));
  const without = <T extends object>(k: T, ...names: (keyof T)[]): T => { const x = { ...k }; for (const n of names) delete x[n]; return x; };
  const say = (s: Say) => backupAdvice(s.code, ctx, s.what, s.notes, s);
  const failed = (error: unknown, otherwise: AdviceCode = 'backup-failed') => adviceForFailure(error, otherwise, ctx.lang);
  const FILE_MS = d.fileMs ?? 10_000, LATER_MS = d.laterMs ?? 3_000, RETRY_MS = d.retryMs ?? 30_000;

  // ---- I160: one key per code, drawn from it once and kept on the device
  let sealing: KeptKey | null = null;
  const keyId = (code: string) => hashOf(`call-guard backup key 1:${code}`);
  async function setKey(code: string, k: BackupKey): Promise<BackupKey> { sealing = { id: await keyId(code), salt: k.salt, key: k.key }; await d.keys.set(sealing).catch(() => { /* drawn again next time */ }); return sealing; }
  let drawing: { id: string; key: Promise<BackupKey> } | null = null;
  async function sealKey(code: string): Promise<BackupKey> {
    const id = await keyId(code); if (sealing?.id === id) return sealing;
    if (drawing?.id !== id) { const key = d.keys.get().catch(() => null).then(async (k) => (k?.id === id ? sealing = k : setKey(code, await newBackupKey(code)))); drawing = { id, key }; key.catch(() => {}).finally(() => { drawing = null; }); }
    return drawing!.key;
  }
  const ring = async (code: string): Promise<Keys> => { const id = await keyId(code), k = sealing?.id === id ? sealing : await d.keys.get().catch(() => null); return keyring(k?.id === id ? [{ ...k, password: code }] : []); };

  // ---- I163, I164, I290: the two places that the page writes to by itself: the app's store (in Node also a folder), and the folder the person picked
  let place: { of: string; id: string; net?: string } = { of: '', id: '' };
  const besideId = (code: string, net?: string) => storeId(d.name, net === undefined ? d.networkId : `${d.networkId} ${net}`, code);
  const placeOf = async (code: string) => { if (place.of === code) return place.id; const b = (await read())?.beside; const net = b?.code === code ? b.net : undefined; return (place = { of: code, id: await besideId(code, net), net }).id; };
  /** Written down once something of this device is there, or came from there: an empty device takes no network for having looked. */
  const noteBeside = () => keep((k) => (k.code === place.of && place.net !== undefined && k.beside?.net !== place.net ? { ...k, beside: { code: place.of, net: place.net } } : undefined));
  /**
   * I245: an envelope of another chain under the same network name is nobody's that goes on here, and nothing this device may write over: the indexer can have been the wrong
   * one, and it may be the only copy. true: from now on the place beside it counts, the same one for every device with this code on this network.
   */
  async function movedFrom(code: string, of: { genesis: string; origin?: string }): Promise<boolean> {
    const { current, recorded } = await vault.network(), here = current?.genesis ? current : recorded; if (!here?.genesis) return false;
    const net = here.genesis !== of.genesis ? here.genesis : here.origin && of.origin && here.origin !== of.origin ? here.origin : undefined; if (net === undefined) return false;
    const id = await besideId(code, net); if (await placeOf(code) === id) return false;
    place = { of: code, id, net }; await noteBeside(); return true;
  }
  const OTHER = { code: 'changed-elsewhere', what: 'otherDevice' } as const, SAYS = { device: OTHER, folder: OTHER, gone: { code: 'backup-first', what: 'storeLost' } } as const;
  /** Why nothing is sent from here since another device goes on, or may. */
  const elsewhere = (k: Kept): Say | null => (k.other ? SAYS[k.other] : null);
  const isThere = (k: Kept | null | undefined) => k?.there === true, /** Or a device that this one came from is. */ near = (k: Kept | null | undefined) => isThere(k) || k?.there === 'maybe';
  type Where = 'store' | 'window';
  /**
   * I296: a place that says nothing for FILE_MS is given up on; a device that is slow is not. With many contracts it needs longer than that to make an envelope, each time, and no request would ever
   * go. So only the time counts in which that place was asked and had not answered, each place for itself. Of this device's own steps none may take longer than OWN_MS: whoever waits for one that never
   * ends does not wait forever.
   */
  const OWN_MS = 12 * FILE_MS; let step = 0; const meter = () => ({ out: 0, askedAt: 0, silent: 0 }), meters: Record<Where, ReturnType<typeof meter>> = { store: meter(), window: meter() };
  const quiet = (at: Where) => { const m = meters[at]; return m.silent + (m.out ? performance.now() - m.askedAt : 0); };
  const watched = <T extends object>(of: T, did: <R>(p: Promise<R>) => Promise<R>, which = (_: string | symbol) => true): T => new Proxy(Object.create(of) as T, { get: (_, k) => { const o = of, f = Reflect.get(o, k); /* (I611: a frozen one, too) */ return typeof f !== 'function' || !which(k) ? f : (...a: unknown[]) => { const r = f.apply(o, a); return r instanceof Promise ? did(r) : r; }; } });
  /** (after FILE_MS nobody waits for this answer any more: asked()) */
  const asking_ = (at: Where) => <R>(p: Promise<R>): Promise<R> => { const m = meters[at]; if (!m.out++) m.askedAt = performance.now(); within(p, () => undefined).catch(() => {}).finally(() => { if (!--m.out) m.silent += performance.now() - m.askedAt; step = performance.now(); }); return p; };
  const steps = <T extends object>(of: T): T => watched(of, (p) => p.finally(() => { step = performance.now(); }));
  // (of a folder its files are asked for: not its window and its permission, for those wait for a person)
  const stores: Record<Where, BackupStore | undefined> = { store: d.store && watched(d.store, asking_('store')), window: d.auto && folderStore(watched(d.auto, asking_('window'), (k) => k === 'names' || k === 'read' || k === 'write' || k === 'remove')) };
  /** Where the envelopes of a code are. In a folder a person sees the name: the app, the four characters that go with the code, and which account and network. */
  const nameIn = async (at: Where, code: string) => { const id = await placeOf(code); return stores[at]!.apart ? `${d.name}-${await labelOf(code)}-${id.slice(0, 12)}` : id; };
  /** And, in a folder, which device. */
  const by = async () => { await ownName(); return (await read())?.device?.slice(0, 8); };
  /**
   * I902: a browser profile or an app folder that was copied to another machine has the name of this device too, and two that write their first file in the same moment write one file: a
   * program that brings folders together keeps one of the two. So on another machine than the one that took the name it takes one of its own, before its first look at the folder in a page.
   */
  let named: Promise<unknown> | undefined;
  const ownName = () => (named ??= (async () => {
    const at = await d.machine?.(); if (!at) return;
    await keep((c) => (!c.device || c.machine === at ? undefined : c.machine === undefined ? { ...c, machine: at } : { ...c, machine: at, device: globalThis.crypto.randomUUID(), past: after(c.past, { device: c.device, n: c.n ?? 0 }) }));
  })().catch(() => { named = undefined; /* (not readable now: the next look) */ }));
  /** The text of an envelope never changes: opened once in a page. */
  const boxes = new Map<string, Pick<BackupPayload, 'writer' | 'network' | 'createdAt' | 'anchor'>>();
  const inBox = async (text: string, hash: string, code: string, keys?: Keys) => { let x = boxes.get(hash); if (!x) { const { payload } = await openBox(text, code, keys ?? await ring(code)); x = { writer: payload.writer, network: payload.network, createdAt: payload.createdAt, anchor: payload.anchor }; boxes.set(hash, x); if (boxes.size > 64) boxes.delete(boxes.keys().next().value!); } return x; };
  /**
   * This device has what that envelope holds, and its person knows whose it is. I905: a device that left the store goes on elsewhere, so what a file by hand told of it does not answer for that: only who
   * took that very envelope over was told.
   */
  const answers = (at: Where, k: Kept, w: Writer, hash: string) => (at === 'store' && w.left && w.device !== k.device ? (k.sent ?? []).some((x) => hashIn(x) === hash) : knows(k, w, hash));
  const make = (at: Where, store: BackupStore): StoreFile => storeFile({
    store, ms: FILE_MS, by,
    noted: async () => { const k = await read(); return { id: k?.code ? await nameIn(at, k.code) : null, there: at === 'store' && isThere(k), sent: (k?.sent ?? []).map(hashIn), known: k?.of }; },
    there: async () => { if (at === 'store') await keep((k) => (isThere(k) ? undefined : { ...k, there: true })); },
    sending: async (h, n) => { await keep((k) => ({ ...k, sent: [`${h} ${n}`, ...(k.sent ?? []).filter((x) => hashIn(x) !== h)].slice(0, SENT) })); },
    late: () => void recheck(at),
    async whose(text, hash, name) {
      const k = await read(); if (!k?.code) return 'other';
      /** I290: the file of this device holds what it did not put there. It is left as it is, and this device has another name from now on, and so another file. */
      const anew = async () => { await keep((c) => (c.device === k.device ? { ...c, device: globalThis.crypto.randomUUID() } : undefined)); return 'moved' as const; };
      try {
        const { writer: w, network } = await inBox(text, hash, k.code); if (await movedFrom(k.code, network)) return 'moved';
        const ours = w !== undefined && w.place === await placeOf(k.code); if (ours && !answers(at, k, w, hash) && (d.first || !store.apart)) { if (store.apart && w.device === k.device) await anew(); return 'other'; }
        return !store.apart || name !== undefined || (ours && answers(at, k, w, hash)) ? 'old' : anew(); // (backup: 'remind' stops nothing: each device has its own file, and that is all)
      } catch (e) {
        if ((e as Error)?.name !== 'Unreadable') throw e; if ((e as { why?: string }).why === 'older') return 'other'; /* I331: not written over */ if (store.apart) return name === undefined ? anew() : 'unread';
        try { const o = JSON.parse(text) as { format?: unknown; v?: unknown }; if (o?.format === 'call-guard-backup' && o.v !== 2) return 'other'; } catch { /* no JSON */ } // a later version's
        return 'old';
      }
    },
  });
  const stock = stores.store && make('store', stores.store), folder = stores.window && ((f: StoreFile): StoreFile => { const ask = async () => { const s = await d.auto!.state(); return s === 'on' ? f.ask() : s; }; return { ...f, ask, state: ask }; })(make('window', stores.window));
  const fileAt = (at: Where) => (at === 'store' ? stock : folder);
  const target = (k: Kept | null | undefined): StoreFile | undefined => (k?.place === 'store' || k?.place === 'window' ? fileAt(k.place) : undefined);
  /** Another place for the backups of this device from now on (undefined: none). */
  const placed = (k: Kept, to?: Kept['place']): Kept => ({ ...without(k, 'place', 'leaves', 'auto'), ...(to ? { place: to } : {}), ...(to !== 'window' && (k.place === 'window' || k.leaves) ? { leaves: k.leaves ?? k.auto ?? {} } : {}) });
  /** Kept when it is said for the first time, and void when a press decided it while the store was asked. */
  const verdict = (s: StoreState, at: Where = 'store') => reads(() => keep((k) => {
    if (s === 'other') return (k.other && k.other !== 'gone') || (k.sent ?? []).some((x) => hashIn(x) === fileAt(at)!.found()) ? undefined : { ...unheard(k, 'lost'), other: at === 'store' ? 'device' : 'folder' };
    if (at !== 'store') return undefined;
    if (s === 'gone') return k.other || !isThere(k) ? undefined : { ...unheard(k, 'gone'), other: 'gone' };
    return k.other === 'gone' && isThere(k) ? without(k, 'other') : undefined; // its own envelope is there after all
  }));
  /**
   * One at a time in all tabs, at each place by itself: a store that says nothing is waited for by whatever asks it, never by a request whose envelope goes into a folder (I270).
   */
  const alone = <T>(fn: () => Promise<T>, at: Where = 'store'): Promise<T> => locks.request(`${LOCK}:${at}`, { mode: 'exclusive' }, fn);
  /** What a place has now. "Nothing there" is believed only while nobody here writes: a first envelope may be on its way. */
  async function askStore(at: Where = 'store'): Promise<StoreState> {
    const ask = () => fileAt(at)!.ask(), s = await ask();
    if (s === 'gone') return alone(async () => { const now = await ask(); await verdict(now, at); return now; }, at);
    await verdict(s, at); return s;
  }
  /** Which places there is a reason to ask: another device can have gone on with what this one put into the store, also when its backups go somewhere else since. */
  const asks = (k: Kept | null | undefined): Where[] => (!k?.code ? [] : [...(stock && (k.place === 'store' || near(k)) ? ['store' as const] : []), ...(folder && d.first && k.place === 'window' ? ['window' as const] : [])]);
  const askAll = async (k: Kept | null | undefined) => Promise.all(asks(k).map(askStore));
  const stateOf = async (f: StoreFile): Promise<AutoState> => {
    const k = await read(); if (k?.other === 'device' || k?.other === 'folder') return 'other';
    if (f === folder) { const s = await folder.state(); await verdict(s, 'window'); return s === 'gone' ? 'empty' : s; }
    let s = k?.other ? 'gone' as const : await stock!.state(); if (s === 'gone') s = await askStore(); else await verdict(s);
    if ((s === 'gone' || s === 'other') && !(await read())?.other) s = await askStore(); // a press decided it meanwhile
    return s === 'gone' ? 'other' : s;
  };
  /** An answer came for a write that was given up, or may come: it can stand in the place of a later envelope, or of one that was deleted. */
  async function recheck(at: Where): Promise<void> {
    if (stopped) return; if (at === 'window') return look();
    const over = (k: Kept | null) => k?.place !== 'store' && !near(k); // deleted, or the person went on without the store
    if (stock!.drop && over(await read().catch(() => null))) { await alone(async () => { if (over(await read()) && await stock!.drop!() === true) await keep((k) => ({ ...k, there: false })); }).catch(() => {}); return; }
    stock!.again(); look();
  }
  /**
   * I198: this device's backups go somewhere else from now on, and it goes on: what is in the store says that it stays behind, or another device would take it for the newest.
   * Not reached: tried again at the next look.
   */
  const leave = async (): Promise<void> => { await Promise.all([alone(async () => {
    const k = await read(); if (!stock || !k?.code || !near(k) || k.place === 'store' || k.left || k.other) return;
    if (!isThere(k) && (!k.place || !await asked(stores.store!, FILE_MS, by).get(await nameIn('store', k.code)))) return; // (nobody is there who has to be told)
    const b = await build(true, 'store'); if (!b.ok) return;
    const put = await stock.write(b.text, b.n); if (put === true) await keep((c) => (c.place === 'store' || !isThere(c) ? undefined : { ...c, left: true })); else if (put) await verdict(put);
  }).catch(() => {}), alone(async () => { // the folder is let go after that: only its own page could look into it
    if (!folder || !(await read())?.leaves || await d.auto!.state() !== 'on') return;
    const b = await build(true, 'window'); if (b.ok && !await folder.write(b.text, b.n)) return;
    let done = false; await keep((c) => { done = !!c.leaves; return done ? without(c, 'leaves') : undefined; }); if (done) await d.auto!.off();
  }, 'window').catch(() => {})]); };
  /** Which envelope in the store this page has told of that its device does not write it any more. */
  let toldLeft = '';
  const unheard = (k: Kept, what: string): Kept => (k.heard?.includes(what) ? { ...k, heard: k.heard.filter((x) => x !== what) } : k);
  /** Only of a program: a person who comes back to a page is asked anew (I273). */
  const hear = async (what: string) => { if (ctx.program) await keep((k) => (k.heard?.includes(what) ? undefined : { ...k, heard: [what, ...(k.heard ?? [])].slice(0, 8) })).catch(() => { /* asked once more, then */ }); };
  /** I555: what node.ts gets ready by itself is nobody's answer: it neither counts as one for the next process nor is one. */
  let itself = false, /** I760: what such a start goes on from although a person would have been asked first: said there, and the first request stops for it. */ goesOn: ((what: 'left') => void) | undefined;
  const hearNow = async (what: string) => { if (!itself) await hear(what); }, heardBefore = async (what: string) => !!ctx.program && !itself && !!(await read())?.heard?.includes(what);
  const heardGone = async () => { warned = 'gone'; await hear('gone'); };
  /** What this page has told: only after it does a press go on from this device's data although another device may have gone on with it. */
  let warned: Kept['other'];
  /** I273, I293: what a person is asked once: what this page has told of, and what a press answered: it began after the person was told, so it was not one of two at once. */
  const toldOf = new Map<string, /** When. */ number>(), answered = new Set<string>();
  const askOnce = async (what: string | undefined, s: () => Say, done: (k: Kept) => Kept | undefined) => { if (!what) return; if (!answered.has(what) && (toldOf.has(what) || !(await read())?.heard?.includes(what)) /* (heard in a process before this one: answered) */) { if (!toldOf.has(what)) toldOf.set(what, performance.now()); await hear(what); throw stop(s(), false); } await keep(done); };
  const UNREAD: Say = { code: 'backup-gap', what: 'unreadBeside' };
  /** For such a press: the first one only says what it means. null: go on. lost: the backup of the other device is not in the store any more. */
  const warn = async (k: Kept | null | undefined, lost = false): Promise<Say | null> => {
    const is = k?.other; if (!is || warned === is || (is === 'gone' && k.heard?.includes(is)) || (lost && await heardBefore('lost'))) return null;
    warned = is; if (is === 'gone') await hear(is); else if (lost) await hearNow('lost'); return is === 'gone' ? SAYS.gone : { code: 'changed-elsewhere', what: lost ? 'otherLost' : 'apart' };
  };
  /** The person knows, and goes on from what this device has. I871: with it the question of the two is answered: what the other device does later is a question of its own. */
  const isParted = (heard: string) => heard.startsWith('parted '), decided = (c: Kept): Kept => { toldParted = null; const k = c.heard?.some(isParted) ? { ...c, heard: c.heard.filter((x) => !isParted(x)) } : c; if (!k.other) return k; warned = undefined; return { ...without(unheard(k, 'lost'), 'other', 'auto'), there: false }; };

  /** I880: while this press waited, another tab gave this device another code or took the place of its backups away: what it set out to do is not done over that. */
  const MOVED: Say = { code: 'previous-call-open', what: 'otherTabBackup' };
  /** I881: such a press: `other` is dropped only as the person was told of it. One that came up while this press waited is told first; null: written down. */
  const decide = async (was: Kept['other'], fn: (c: Kept) => Kept, /** The code of the file it made: I880. */ of?: string): Promise<Say | null> => {
    for (;;) { let is: Kept['other']; const k = await keep((c) => { is = c.other; return (is && is !== was) || (of !== undefined && c.code !== of) ? undefined : fn(c); }); if (of !== undefined && k?.code !== of) return MOVED; if (!is || is === was) return null; const s = await warn(await read()); if (s) return s; was = is; }
  };

  let cutNow: NonNullable<Kept['restoring']> | null = null, restoringHere = false;
  /** A restore was cut off before its end (a mark, and nobody is restoring). I335: thrown when that cannot be read: "no" would let midnight-js draw a signing key in the place of the one that is still to come (I66). */
  async function cut(): Promise<boolean> {
    const mark = (await read())?.restoring; cutNow = mark && await locks.request(LOCK, { mode: 'shared', ifAvailable: true }, async (lock) => !!lock) ? mark : null;
    return cutNow !== null;
  }

  /** Every private state and signing key stored here, by key, with its hash. Removed ones are not there. */
  const stored = async (halt?: () => boolean): Promise<Now> => new Map((await vault.held(halt)).map(({ key, ...x }) => [key, x]));
  /** The file covers generation n of this key. Not written down for a file that was restored here: the hash has to do. */
  const covers = (holds: Held, k: string, n: number) => { const g = holds[k]?.find((x) => x.startsWith('#')); return g === undefined || n <= Number(g.slice(1)); };
  const holdsAll = (holds: Held, now: Now) => [...now].every(([k, x]) => x.hash === OPAQUE || (Object.hasOwn(holds, k) && holds[k].includes(x.hash) && covers(holds, k, x.n)));

  /** I162: something of this contract (of any, without one) was in no backup yet: a state, or a signing key that is new. */
  const lacks = (holds: Held | undefined, now: Now, address?: string) => [...now].some(([k, x]) => x.hash !== OPAQUE && (address === undefined || x.at === address.toLowerCase())
    && (!holds || !Object.hasOwn(holds, k) || (k.startsWith('signing-key:') && !holds[k].includes(x.hash))));
  /** How often what is stored changed since that file; undefined where that is not known (a file that was restored here says no number: see covers). */
  const since = (holds: Held, now: Now) => [...now].some(([k, x]) => x.hash !== OPAQUE && Object.hasOwn(holds, k) && !holds[k].includes(x.hash) && !holds[k].some((y) => y.startsWith('#'))) ? undefined : [...now].reduce((n, [k, x]) => { const g = Number(holds[k]?.find((y) => y.startsWith('#'))?.slice(1)); return n + (x.hash === OPAQUE || (holds[k]?.includes(x.hash) && covers(holds, k, x.n)) ? 0 : Math.max(1, x.n - (Number.isFinite(g) ? g : 0))); }, 0);

  // ---- the notice. Beside the calls, never in their way: started, not awaited; one look at a time; told again only when
  // what is stored or what to say changed.
  let told = '', looking = false, again = false, stopped = false, wrote = false, /** When the envelope is written again only to leave a told request out; 0: not at all. */ due = 0, later: ReturnType<typeof setTimeout> | undefined, wait = 0;
  /** Private states whose request went without its envelope. */
  const behind = new Set<string>(), /** The same of requests without private state, by the id of their entry (I200). */ plainBehind = new Map<string, JournalEntry>();
  /**
   * I169: the envelope there holds a request as open that is not open here any more: its person heard how it ended, or it never went. It is
   * written once more without it, else another device tells of it again and holds the next request for it once (I50). Nothing is missing there, so nothing is said.
   */
  const leftover = async (k: Kept | null | undefined): Promise<boolean> => {
    if (!d.first || !k?.open?.length) return false;
    if (k.going?.length) { const g = await vault.record<Going>('going'); if (k.going.some((id) => !going.has(id) && !g?.[id])) return true; } // (I320: it was stopped, and the record it goes on with is still here)
    const deploys = await d.deploys.recorded(), said: Going = Object.fromEntries((k.going ?? []).map((id) => [id, { phase: 'submitting' }])), now = new Set((await Promise.all([ahead(d.journal, said).list(), ...(deploys ? [ahead(deploys, said).list()] : [])])).flatMap((l) => l.entries).filter((e) => e.phase === 'submitting' || e.phase === 'submitted').map((e) => e.id));
    return k.open.some((id) => !now.has(id));
  };
  function look(): void {
    if ((!d.onBackup && !folder && !stock) || stopped) return;
    wrote = false;
    if (looking) { again = true; return; }
    looking = true;
    void (async () => {
      do {
        again = false;
        try {
          const now = await stored(() => stopped); // a page that was stopped reads no more: Level has one key cache for all, and would draw its keys over and over beside the next session
          let k = await read(); const isCut = await cut(), f = target(k), store = k?.place === 'store', first = store ? RETRY_MS : FILE_MS;
          const auto: AutoState | 'stuck' = isCut ? 'off' : k?.other && (k.other !== 'gone' || !store) ? 'other' : !f ? 'off' : await within(stateOf(f), () => 'stuck' as const).catch(() => 'stuck' as const).then((s) => (s !== 'stuck' ? s : k?.other ? 'other' : !k?.auto && !store ? 'off' : s));
          k = await read(); // (with what the store has just said)
          // switched on: that file is the one that counts, also when another one was made by hand since
          if (!isCut && !k?.other && (k?.leaves || (near(k) && !store && !k!.left))) void leave();
          const holds = auto === 'off' ? k?.holds : auto === 'empty' ? undefined : k?.auto;
          const any = now.size > 0 || (auto !== 'off' && await waiting()); // (a request without private state is all there may be: I200)
          let code: AdviceCode | null = isCut ? 'restore-unfinished' : !any ? null : !holds ? 'backup-missing' : holdsAll(holds, now) && (auto === 'off' || await holdsCalls(holds, now)) ? null : 'backup-stale';
          const tidy = code === null && (auto === 'on' || auto === 'stuck') && await leftover(k); due = tidy ? due || Date.now() + (d.tidyMs ?? 1_000) : 0;
          if ((auto === 'on' || auto === 'empty') && (code !== null || (tidy && Date.now() >= due)) && !wrote) {
            wrote = true; const w = writeAuto();
            const r = await within(w, () => 'stuck' as const); // a folder that went away may never answer: then it is said, and looked at again when it does
            if (r === 'stuck') void w.then((b) => { if (b?.ok) look(); }); else if (r?.ok) { again = true; continue; } // looked at once more
          }
          if (auto === 'other') code = 'changed-elsewhere'; else if (auto === 'paused' || auto === 'lost') code = `auto-backup-${auto}`;
          // a write that failed, or one of another tab that is still on its way: looked at again by itself, less and less often
          const soon = due - Date.now(); clearTimeout(later); if (tidy && !wrote && soon > 0) later = setTimeout(look, soon); // not in the way of a press that comes at once: its envelope is without it anyway
          else if ((auto === 'on' || auto === 'empty' || auto === 'stuck') && (code !== null || tidy) && !stopped) { later = setTimeout(() => { stock?.again(); look(); }, wait = Math.max(wait, first)); wait = Math.min(wait * 2, 300_000); } else wait = 0;
          (later as any)?.unref?.();
          const mayGo = code === 'backup-missing' || code === 'backup-stale' ? await cleared() : false, bare = await vault.uncopied(), s = notice(code, k, holds, now, auto !== 'off', bare?.error);
          if (bare && !wait && !(tidy && soon > 0) && !stopped) { clearTimeout(later); later = setTimeout(look, first); (later as any)?.unref?.(); } // I208: until every value has its second copy
          const sig = s === null ? '' : `${s.code} ${s.what ?? ''} ${[...now].map(([key, x]) => `${key} ${x.hash}`).join(' ')}`;
          if (sig !== told && !stopped) { told = sig; try { if (d.onBackup && s?.what === 'storeLost') await heardGone(); d.onBackup?.(s === null ? null : say(mayGo ? { ...s, notes: [...(s.notes ?? []), 'mayBeCleared'] } : s)); } catch { /* an app handler must not stop this */ } }
        } catch { if (!stopped) { clearTimeout(later); later = setTimeout(look, wait = Math.max(wait, RETRY_MS)); wait = Math.min(wait * 2, 300_000); (later as any)?.unref?.(); } /* the store cannot be read now: looked at again by itself, less and less often */ }
      } while (again && !stopped);
      looking = false;
    })();
  }

  /** The sentence for what the notice found; with backup: 'first' a few of its own. */
  function notice(code: AdviceCode | null, k: Kept | null | undefined, holds: Held | undefined, now: Now, itself: boolean, /** I208: why a stored value has no second copy. */ bare?: unknown): Say | null {
    if (code === 'changed-elsewhere') return k!.other === 'gone' ? { code: 'backup-missing', what: 'storeLost' } : elsewhere(k!) ?? SAYS.device;
    if (bare !== undefined && (code === null || code === 'backup-stale' || code === 'backup-missing')) return codeOfCause(bare) === 'storage-full' ? { code: 'storage-full', what: 'copyFull' } : { code: 'storage-unavailable', what: 'copyFailed' };
    if (code !== 'restore-unfinished' && d.first && k?.without && now.size) return { code: 'backup-without' };
    if (code === null && d.first && k?.place === 'store' && now.size && stock?.unfit()) return { code: 'app-config' }; // (I248: all is in there, but no request goes with such a store any more)
    if (code === null) return null;
    if ((code === 'backup-stale' || code === 'backup-missing') && itself && (d.first || k?.place === 'store')) return { code: k?.place === 'store' && stock?.unfit() ? 'app-config' : 'backup-behind' };
    if (code === 'backup-stale' && d.first && holds) { const n = since(holds, now); return { code, ...(n === undefined ? {} : { notes: ['changedSince' as const], n }) }; }
    return { code };
  }
  /** How much of ms is left, from now on. at: the places that are waited for, without the time this device worked itself (I296); without it: all the time. */
  const patience = (ms: number, ...at: Where[]) => { const from = performance.now(), was = at.map(quiet); return () => (at.length ? Math.min(...at.map((x, i) => ms - (quiet(x) - was[i])), Math.max(step, from) + OWN_MS - performance.now()) : ms - (performance.now() - from)); };
  /** A promise of the file system or a store, for FILE_MS at most. at: for an envelope that is made and written there. */
  const within = <T, E>(p: Promise<T>, late: () => E, ms = FILE_MS, ...at: Where[]): Promise<T | E> => { let t: ReturnType<typeof setTimeout>; const left = patience(ms, ...at); return Promise.race([p, new Promise<E>((r) => { const over = () => { if (at.length && left() > 0) t = setTimeout(over, left()); else r(late()); }; t = setTimeout(over, ms); })]).finally(() => clearTimeout(t)); };
  const written = async (at?: Where) => { const to = at ?? whereOf(await read().catch(() => null)); return within(writeAuto(), () => null, FILE_MS, to); };
  const pendingAll = () => listAll({ list: () => d.guard.pending() }); // (I334)
  const recordedAll = async () => { const j = await d.deploys.recorded(); return j && listAll(j); };
  /** I200: a request without private state that is with the wallet or the chain, or landed and nobody was told of it. */
  const waits = (e: JournalEntry) => !otherScope(e, vault.scope) && e.privateStateId === '' && (e.phase === 'submitting' || e.phase === 'submitted');
  const waiting = async () => (await listAll(d.journal)).entries.some(waits);
  /** I321: it was refused, and the file has it with the very transactions it went in. */
  const asRefused = (holds: Held | undefined, e: JournalEntry) => !!e.refused && !!e.txIds?.length && !!holds && Object.hasOwn(holds, requestKey(e.id)) && e.txIds.every((x) => holds[requestKey(e.id)].includes(x));
  /** The file has this request: as it was refused (I321), one without private state by its own name (I200), any other as what its place leads to. Said here only: holdsCalls() and inAuto() ask it. */
  const has = (holds: Held | undefined, e: JournalEntry): boolean => !!holds && (asRefused(holds, e) || (e.privateStateId === '' ? Object.hasOwn(holds, requestKey(e.id)) : !!e.nextHash && !!holds[lockKeyOf(e.key)]?.includes(e.nextHash)));
  /** The generation this request leads to, or led to (I885). */
  const leadsUpTo = (e: JournalEntry, x: ReturnType<Now['get']>) => (x === undefined ? 0 : x.n + (savedBy({ stateHash: x.hash, by: x.by }, e.id) ? 0 : 1));
  /** I91: every request that is with the wallet or the chain now is in the file too (its state after it is among the hashes; I200: one without private state by its own name). */
  const holdsCalls = async (holds: Held, now: Now): Promise<boolean> => (await listAll(d.journal)).entries.every((e) => (waits(e) ? has(holds, e) : otherScope(e, vault.scope) || e.privateStateId === '' || e.landed !== undefined || (e.phase !== 'submitting' && e.phase !== 'submitted')
    || !e.nextHash || asRefused(holds, e) || (has(holds, e) && covers(holds, lockKeyOf(e.key), leadsUpTo(e, now.get(lockKeyOf(e.key)))))))
    && ((await recordedAll())?.entries ?? []).every((e) => otherScope(e, vault.scope) || e.landed !== undefined || (e.phase !== 'submitting' && e.phase !== 'submitted') || asRefused(holds, e) || Object.hasOwn(holds, `signing-key:${e.contractAddress.toLowerCase()}`));
  /** The browser said it did not promise to keep this site's data (navigator.storage.persisted()). Unknown: not said. */
  const cleared = async (): Promise<boolean> => { try { return await (globalThis as any).navigator?.storage?.persisted?.() === false; } catch { return false; } };

  // ---- I90-I93: the envelope that is written by itself. One write at a time in all tabs at each place; whoever asks during one gets the next one.
  const lines: Record<Where, { writing: Promise<unknown>; next: Promise<Built | null> | null }> = { store: { writing: Promise.resolve(), next: null }, window: { writing: Promise.resolve(), next: null } };
  const whereOf = (k: Kept | null | undefined): Where => (k?.place === 'window' ? 'window' : 'store');
  /** null: could not be written now; the notice stays, and it is tried again at the next change. */
  async function writeAuto(): Promise<Built | null> {
    const to = whereOf(await read().catch(() => null)), line = lines[to];
    if (line.next) return line.next;
    const run = async (): Promise<Built | null> => {
      line.next = null;
      try {
        let at = to; const once = async (): Promise<Built | null | 'moved'> => {
          const now = await read(), is = now?.other; if (is && is !== 'gone') return null; // I163
          if (whereOf(now) !== at) { at = whereOf(now); return 'moved'; } // the backups of this device go somewhere else since
          let is_: Now; const nothing = !!now?.auto && !unheld.size && holdsAll(now.auto, is_ = await stored()) && await holdsCalls(now.auto, is_); unmade = true; const b = await build(true, undefined, nothing); unmade = !b.ok; if (!b.ok) return b;
          // never less than the file holds now
          const k = b.kept, f = target(k); if (!f || (b.left && Object.keys(k.auto ?? {}).some((x) => !x.startsWith(requestKey('')) && !Object.hasOwn(b.holds, x)))) return null;
          const hash = await hashOf(b.text), put = await f.write(b.text, b.n).catch((e) => { heavy = Math.max(heavy, b.text.length); throw e; }); if (put === true && b.text.length >= heavy) heavy = 0;
          if (put !== true) { if (put) await verdict(put, at); return null; } // (what was found, noted now: the store may not answer the next time)
          const ids = Object.keys(b.going); if (ids.length || k.going?.length) await vault.record<Going>('going', () => b.going);
          const noted = await keep((c) => (c.code === b.code && c.place === k.place && c.device === b.device ? { ...without(c, ...(at === 'store' ? ['left' as const] : []), ...(c.other === 'gone' ? ['other' as const] : []), ...(c.confirmed && c.place ? ['without' as const] : [])), holds: b.holds, auto: b.holds, open: b.open, going: ids, of: hash, last: b.last } : undefined)); if (noted?.device !== b.device) return 'moved'; // (I290: its file has another name since: what is in it says so as well)
          unheld.clear(); behind.clear(); plainBehind.clear(); // (I248: and "without" was for as long as the place took nothing; with no place chosen it stays, or the next request asks the wallet and is stopped)
          return b;
        };
        let done: Built | null | 'moved'; do done = await alone(once, at); while (done === 'moved');
        failing = done === null; whyNot = undefined; return done;
      } catch (e) { failing = true; whyNot = e; return null; }
    };
    const mine = line.writing.then(run); line.next = mine; line.writing = mine;
    return mine;
  }
  /**
   * I91: a request is about to go to the wallet, and its journal entry is written: a file made now lets another device go on
   * with it. Waited for `ms` at most; then the request goes, and the notice says so if the file stays behind.
   */
  async function beforeHandOver(ms: number): Promise<void> {
    if ((!folder && !stock) || cutNow) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    /** true: it is in there, or nothing has to be. */
    const write = async (): Promise<boolean> => {
      const k = await read(), f = target(k); if (!f || (d.first && (behind.size || plainBehind.size || k?.without))) return true; // hold() waited for it already
      const goes = d.first ? (await listAll(d.journal)).entries.filter((e) => e.phase === 'submitting') : [], past = goes.some((e) => e.passedRefused?.length);
      if (goes.length && !past && goes.every((e) => k?.open?.includes(e.id) && inAuto(k, e))) return true; // hold() wrote it a moment ago
      const now = d.first && k?.auto && !past ? await stored() : undefined; if (now && holdsAll(k!.auto!, now) && await holdsCalls(k!.auto!, now)) return true;
      const s = await stateOf(f); return (s === 'on' || s === 'empty') && !!(await writeAuto())?.ok;
    };
    const there = await Promise.race([write().catch(() => false), new Promise<false>((r) => { t = setTimeout(() => r(false), ms); })]);
    clearTimeout(t); if (there || !d.first) return;
    // it goes now, and its envelope is not there: the result of its press says so, whatever took it out again since hold()
    const k = await read().catch(() => null), now = await stored().catch(() => null);
    if (k?.place && now) for (const e of (await listAll(d.journal).catch(() => null))?.entries ?? []) if (!otherScope(e, vault.scope) && e.phase === 'submitting' && !inAuto(k, e)) { if (e.privateStateId === '') plainBehind.set(e.id, e); else behind.add(lockKeyOf(e.key)); }
  }
  /** The envelope there has this request, as far as is noted here. */
  const inAuto = (k: Kept, e: JournalEntry): boolean => has(k.auto, e);
  type No = { ok: false; advice: Advice; error?: unknown };
  const noFile = (error: unknown): No => ({ ok: false, advice: (error as Error)?.name === 'SecurityError' ? say({ code: 'auto-backup-off', what: 'pressAgain' }) : failed(error), error });
  /** The folder of the last press took nothing: the next press asks for one, also when this one is still there. */
  let broke = false;
  /** From a press only: the browser opens the window and asks for the permission in the seconds after one. null: there is a folder. */
  async function pick(): Promise<Say | null> {
    if (!d.auto?.able) return { code: 'auto-backup-unavailable' };
    const s = await d.auto.choose(broke); if (s === 'on') { broke = false; return null; }
    return s === null ? { code: 'backup-first', what: 'noFolderChosen' } : { code: 'auto-backup-paused' };
  }
  let offs = 0; // I417
  async function stopKeeping(): Promise<Advice> {
    offs++; const stored = (await read().catch(() => null))?.place === 'store';
    try { await keep((k) => placed(k)); await within(leave(), () => null, LATER_MS); } catch { return say({ code: 'backup-failed', what: 'stillOn' }); } finally { told = '\0'; look(); }
    return say({ code: 'auto-backup-off', ...(stored ? { what: 'storeOff' as const } : {}) });
  }

  // ---- I161, I162: the backup first
  /** The code of this account: drawn here when there is none, also before anything is stored. */
  async function ownCode(): Promise<string> {
    const k = await read(), had = k?.code ?? k?.restoring?.code, drawn = had ?? (d.code ?? await drawCode()), code = (await keep((c) => (c.code ? undefined : { ...c, code: drawn })))!.code!;
    void sealKey(code).catch(() => {}); // its key now, not in the first request's way
    return code;
  }
  /** Why no request may go now; null: nothing. deploy: its state is made in the press (or it has none), so a file by hand cannot hold it before: hold() waits for one (I205). */
  async function notReady(address: string | undefined, deploy: boolean, k: Kept | null): Promise<Say | null> {
    if (k?.other === 'gone') k = await known(Math.min(LATER_MS, 500)); // (another device's may be there by now, or its own again)
    if (k?.other) { if (k.other === 'gone') await heardGone(); return elsewhere(k); } // before all else: nothing the person said about this device makes the other one stop
    if (k?.without) return null;
    if (!k?.code || !k.place || (k.place === 'store' && !stock) || (k.place === 'window' && (!d.auto || await within(d.auto.state(), () => 'paused' as const).catch(() => 'paused' as const) === 'off'))) return { code: 'backup-first', ...(k?.place || k?.confirmed || k?.holds ? {} : { notes: ['usedElsewhere' as const] }) };
    if (!k.confirmed) return { code: 'backup-first', what: 'confirmFirst' };
    if (k.place !== 'hand' || deploy) return null;
    const now = await stored(); return lacks(k.holds, now, address) || (d.strict && k.holds && !holdsAll(k.holds, now)) ? { code: 'backup-first', what: 'fileFirst' } : null;
  }
  const stop = (s: Say, needs = true, cause?: unknown) => new BackupFirstError(say(s), needs, cause);
  /**
   * I161: at a press, before anything is built or the wallet asked. A request that is open there is never stopped here: this press may be
   * the one that settles it or sends it on, or hears that it landed (what it would send anew, hold() stops). Throws BackupFirstError.
   */
  async function gate(at: { address?: string; slot?: string; circuit?: string; deploy?: true; /** As for sure(). */ plain?: true; /** Whether it is open, for what is in neither journal (a payment). */ open?: () => Promise<boolean>; /** The same press came by before: it is not asked for the permission twice. */ again?: true; /** I761: when it was pressed (performance.now()), where it waited for its turn since: what was told meanwhile it did not know of. */ since?: number }): Promise<void> {
    if (!d.first) return;
    const k = await read(), why = await notReady(at.address, !!at.deploy || !!at.plain, k);
    if (!at.again) for (const [x, when] of toldOf) if (at.since === undefined || when < at.since) answered.add(x); // I273
    // the permission of the folder ends with the last tab of the site: this press may ask for it (a "no" does not stop the request here)
    if (!why && !at.again && d.auto && k?.place === 'window' && await within(d.auto.state(), () => 'off' as const).catch(() => 'off') === 'paused') await within(d.auto.ask().catch(() => {}), () => {}, d.askMs ?? 60_000);
    if (!why) { if (asks(k).length) askNow(k); return; }
    const open = at.open ? await at.open() : at.deploy ? ((await recordedAll())?.entries ?? []).some((e) => !otherScope(e, vault.scope)) : (await pendingAll()).entries.some((e) => lockKeyOf(e.key) === at.slot && (e.landed === undefined || e.circuitId === at.circuit));
    if (!open) throw stop(why, why.what !== 'notWritten');
  }
  /** Why nothing could be written, for a request that does not go without it. */
  const notThere = async (k: Kept): Promise<BackupFirstError> => {
    if (k.place === 'store' && stock?.unfit()) return stop({ code: 'app-config' }, false, stock.unfit());
    const s = k.place === 'window' && d.auto ? await within(d.auto.state(), () => 'off' as const).catch(() => 'off' as const) : 'off';
    return s === 'paused' ? stop({ code: 'backup-first', what: 'folderFirstAllow' }) : s === 'lost' ? stop({ code: 'backup-first', what: 'folderLost' }) : stop({ code: 'backup-first', what: 'notWritten', notes: ['otherWay'] }); // (I248: with the button that leads on when waiting does not help)
  };
  /** The store and the folder are asked whether another device went on, for ms at most (at: without the time this device needs to open what lies there); false: no answer. Throws when one did. asking: it was asked already, for this press. */
  async function askWhose(ms: number, asking: Promise<unknown> = read().then(askAll), ...at: Where[]): Promise<boolean> {
    const s = await within(asking.then(() => true), () => null, ms, ...at).catch(() => null), k = await read(), why = k && elsewhere(k); if (why) { if (k.other === 'gone') await heardGone(); throw stop(why); }
    return s !== null;
  }
  /** What gate() asked the store for the press it let through: sure() waits for that answer, so that a slow store costs a press as little as it can. */
  let asking: { s: Promise<unknown>; at: number } | undefined;
  const askNow = (k: Kept | null) => { asking = { s: askAll(k), at: Date.now() }; asking.s.catch(() => {}); };
  /** A write that failed, and none that worked since. */
  let failing = false, /** What it threw. */ whyNot: unknown, /** I772: how long the longest envelope is that was not taken, as long as none of that length was: a request needs a longer one than the button. */ heavy = 0, /** No envelope could be made at all: trying the place again helps nothing. */ unmade = false;
  /**
   * I161: right before something new is made and the person is asked for it (a state change, a deployment, a payment, a signing key): what would stop it for certain at its
   * hand-over stops it here, so that nobody proves and confirms for nothing. Throws BackupFirstError.
   */
  type Sure = { address?: string; deploy?: true; /** A request without private state (I200). */ plain?: true };
  /** soon: the same press looks once more right after (I770: patchState writes in between), and that look has the answer of this one. */
  const sure = async (at: Sure, soon = false): Promise<void> => { await (await nearly(at, soon))?.(); };
  /**
   * The same, for a caller who has something to do that asks nobody for anything: where nothing but the answer of the store is missing (and that one worked a moment ago), given back is what waits for
   * it, and throws. The envelope of the request needs no such answer: the store compares as it is written.
   */
  async function nearly(at: Sure, soon = false): Promise<(() => Promise<void>) | undefined> {
    if (!d.first) return;
    const k = (await read())!, why = await notReady(at.address, !!at.deploy || !!at.plain, k); if (why) throw stop(why, why.what !== 'notWritten');
    // I273: this device knows nothing of what was done after the backup it goes on from: the same request may have landed. The chain cannot tell: it does not say whose request changed
    // a contract, and one that was sent a minute before the device was lost is not on it yet. So the person is asked, once
    const gap = k.gap; await askOnce(gap, () => ({ code: 'backup-gap', when: gap }), (k) => (k.gap === gap ? without(k, 'gap') : undefined));
    if (asks(k).length && !(asking && Math.abs(Date.now() - asking.at) < LATER_MS)) askNow(k); const asked = asking?.s; if (!soon) asking = undefined; // (an older answer is another press's)
    const now = await stored(), itself = !k.without && k.place !== 'hand', none = at.plain ? !k.auto : lacks(k.auto, now, at.address), must = itself && (d.strict !== false || !!at.deploy || none);
    const its: Where[] = must && k.place === 'store' ? ['store'] : [], heard = async () => { if (asks(k).length && !await askWhose(its.length ? FILE_MS : Math.min(LATER_MS, 500), asked, ...its) && its.length) throw await notThere(k); };
    if (its.length && !stores.store!.apart && !none && !failing) { const h = heard(); h.catch(() => {}); return () => h; }
    await heard();
    const odd = target(k)?.unread() ?? ''; if (odd !== k.noted) await askOnce(odd, () => UNREAD, (c) => ({ ...c, noted: odd })); // I293
    if (!must) return;
    const shut = k.place === 'window' && ['paused', 'lost'].includes(await within(d.auto!.state(), () => 'off' as const).catch(() => 'off' as const));
    // (nothing is stored yet: there is nothing to write before this request makes it)
    if (!shut && (!now.size || (!failing && !none) || await written())) return;
    const said = await read(); throw said?.other ? stop(elsewhere(said)!) : await notThere(k);
  }
  /** Requests as they are journaled next, by entry id: the envelope that is written for one holds it (I161). */
  const going = new Map<string, JournalEntry>(), /** Those that no envelope was written for yet: the next one is not worth a try to say that it holds nothing new (build()). */ unheld = new Set<string>();
  /** The journal as it will be: exportBackup() reads get() and list(), nothing else. shared: what the envelope there has of other tabs' requests; used: what this one will have. */
  const ahead = (j: JournalStore, shared: Going = {}, used: Going = {}): JournalStore => {
    const as = <E extends JournalEntry | null>(e: E): E => {
      if (!e || (!going.has(e.id) && !shared[e.id])) return e;
      const { without: gone = [], ...its } = shared[e.id] ?? {}, g = going.get(e.id) ?? { ...without(e as JournalEntry, ...gone as (keyof JournalEntry)[]), ...its } as JournalEntry;
      // I320: written there is the transaction, not the phase: a deployment pressed again after a refusal keeps its record (start/again.ts), and until this one is in it, it is the refused one
      if (e.phase !== 'reserved' && e.phase !== 'built' && (g.txIds ?? []).every((x) => e.txIds?.includes(x))) { going.delete(e.id); return e; }
      const less = Object.keys(e).filter((k) => (e as any)[k] !== undefined && (g as any)[k] === undefined);
      used[e.id] = { ...Object.fromEntries(Object.entries(g).filter(([k, v]) => { const was = (e as any)[k]; return v !== was && encode(v) !== encode(was); })), ...(less.length ? { without: less } : {}) }; // (what a journal holds has bigints and bytes in it)
      return g as E;
    };
    return { get: async (key: string) => as(await j.get(key)), list: async () => { const l = await j.list(); return { ...l, entries: l.entries.map(as) }; } } as unknown as JournalStore;
  };
  /**
   * I162: a request is about to be journaled as sent (GuardOptions.beforeHandOver), or a new signing key to be handed over: the envelope that
   * holds it is written first, and must be there: else nothing goes (I248). With strict: false only the first envelope of a contract, or with a new signing key, must; a later one is
   * waited for LATER at most; then the request goes, its result says 'behind', and the write is tried again. Throws BackupFirstError.
   * I424: the same gate for one that came with a backup, whatever it is and wherever from: the device that made it may have given it up since, and made it anew.
   * I200: a request without private state too. Nothing but its journal entry says that it went, so that is in the envelope; the first envelope of this device must be there.
   */
  const mayHave = new Set<string>(); // I367: private states ('': what has none, and all that is new) whose request may be in an envelope since its press began
  const mayBe = new WeakSet<object>(); // I891: the same by what hold() threw: two presses at once can share the '' above, and the first of them to end takes it away
  async function hold(entry: JournalEntry | null, at: { address: string; deploy?: true; /** I424: it came with a backup, and is pressed here: it is journaled already, and whatever stops it now it stays what it was. */ came?: true; /** Of a contract without private state: address is where the record of these steps is. */ steps?: true; /** I600: a step of a contract with private state: its state and its entry are in the envelope as those of any call, but it never goes without. */ step?: true; /** I691: of what comes without its entry: a payment (pressIn() of it), a new signing key (its press); I856: and of a deployment that is sent on as it is, whose entry is not of this press. */ press?: string }): Promise<void> {
    if (!d.first) return;
    const plain = entry?.privateStateId === '' && !at.steps && !at.deploy, slot = at.steps ? '' : entry ? lockKeyOf(entry.key) : undefined; if (slot !== undefined) behind.delete(slot);
    const k = (await read())!, fresh = !entry || !!at.deploy, why = await notReady(at.address, fresh || !!at.steps || !!at.step || plain, k); if (why) throw stop(why, why.what !== 'notWritten');
    const more = asks(k).filter((at) => k.without || at !== k.place); if (more.length) await askWhose(Math.min(LATER_MS, 500), Promise.all(more.map(askStore))); // (the write below asks its own place itself)
    if (k.without) return;
    const byItself = k.place !== 'hand', must = (byItself ? d.strict !== false : !!d.strict) || fresh || !!at.steps || !!at.step || (plain ? !(byItself ? k.auto : k.holds) : byItself && lacks(k.auto, await stored(), at.address)), leads = at.steps || plain ? undefined : at.deploy ? `signing-key:${at.address.toLowerCase()}` : entry?.key;
    if (!byItself && !must) return;
    if (entry && !at.came) { going.set(entry.id, entry); unheld.add(entry.id); }
    const off = async () => { if (!entry || at.came || (at.deploy && await notGone(entry.id))) return; going.delete(entry.id); unheld.delete(entry.id); await keep((c) => ({ ...c, stopped: [entry.id, ...(c.stopped ?? [])].slice(0, 16) })); };
    const inIt = async (b: Extract<Built, { ok: true }>) => (!entry || (at.came ? b.open.includes(entry.id) : Object.hasOwn(b.going, entry.id))) /* (as it goes: its place, its key and what it leads to can be there from an earlier transaction, I320) */ && !lacks(b.holds, await stored(), at.address) && (!plain || b.open.includes(entry!.id)) && (leads === undefined || (Object.hasOwn(b.holds, leads) && (!!at.deploy || b.holds[leads].includes(entry!.nextHash!))));
    if (!byItself) for (;;) {
      let how: Given; try { how = await byHand(at.press ?? (entry ? pressIn(entry) : '')); } catch (error) { await off(); throw error; }
      if (how === 'moved') return hold(entry, at);
      if (how === 'no') { await off(); throw stop({ code: 'backup-first', what: 'fileNotSaved' }, false); }
      if (await inIt(how)) return; // (else one that was made before this request came)
    }
    let w: Promise<Built | null>, b: Built | null, said: Kept | null; const its: Where[] = must ? [whereOf(k)] : [], left = patience(must ? FILE_MS : LATER_MS, ...its);
    if (!at.came) mayHave.add(fresh || at.steps || plain ? '' : slot!);
    for (let round = 0; ; round++) {
      w = writeAuto(); b = await within(w, () => null, Math.max(0, left()), ...its); said = await read();
      if (!said?.other && b?.ok && await inIt(b)) return;
      if (said?.other || !b?.ok || round === 4 || left() <= 0) break; // (it was written, and lacks what came in the meantime, say the new key of a key change pressed at the same moment: once more, I249)
    }
    if (!b) void w.then(() => look()); // it may be there after all, with a request that did not go or as the one that is waited for
    if (said?.other || must) { await off(); if (said?.other === 'gone') await heardGone(); const no = said?.other ? stop(elsewhere(said)!) : await notThere(k); if (!at.came) mayBe.add(no); throw no; }
    if (plain) plainBehind.set(entry!.id, entry!); else behind.add(slot!);
  }
  /**
   * I320: a deployment that goes on with the record of a refused one was stopped before it went. That record stays what it was: its transaction did go, so a restore must not
   * leave it out (Kept.stopped), and no envelope says from here on that this one goes. false: there is no such record, or this one went.
   */
  async function notGone(id: string): Promise<boolean> {
    const e = going.get(id), was = e && await (await d.deploys.recorded())?.get(e.key).catch(() => null); if (!e || was?.id !== id || !was.txIds?.length || e.txIds?.every((x) => was.txIds!.includes(x))) return false;
    going.delete(id); unheld.delete(id); await vault.record<Going>('going', (g) => (g?.[id] ? without(g, id) : undefined)); look(); return true;
  }
  /**
   * I205: a place that the page cannot write to by itself. What nothing else could bring back (a new contract and its key, a payment, how far steps are) goes only once its person has
   * the file that holds it: made here, after the wallet and before the hand-over, given by setUpBackup() or makeBackup(). One press; two requests at once are both in it.
   */
  type Given = 'moved' | 'no' | Extract<Built, { ok: true }>;
  let atHand: { b: Extract<Built, { ok: true }>; file: File; ends: Set<(how: Given) => void> } | undefined;
  /** I691: who waits for the file, by press (pressIn(); a new signing key has one of its own), and those that were stopped before they asked for it. */
  const waitsFor = new Map<string, () => void>(), quit = new Set<string>();
  /** I691: its press was stopped with the button of its row (I54): nobody waits for the file any more, so the backup button does not say that the request goes with it. */
  const letGo = (id: string) => { quit.add(id); waitsFor.get(id)?.(); };
  const byHand = async (id: string): Promise<Given> => {
    const b = await build(true); if (!b.ok) throw stop({ code: 'backup-first', what: 'notWritten' }, false); if (quit.has(id)) return 'no';
    const file = await fileOf(b), ends = atHand?.ends ?? new Set<(how: Given) => void>(); atHand = { b, file, ends };
    return new Promise<Given>((r) => {
      const t = setTimeout(() => end('no'), d.handMs ?? 300_000), end = (how: Given) => { clearTimeout(t); waitsFor.delete(id); ends.delete(end); if (!ends.size && atHand?.ends === ends) atHand = undefined; r(how); }; ends.add(end); waitsFor.set(id, () => end('no'));
      setTimeout(() => { try { d.onNeeded?.({ advice: say({ code: 'backup-first', what: 'fileNow' }), cancel: () => end('no') }); } catch { /* an app handler must not stop this */ } }, 0);
    });
  };
  /** The person has it, or chose a place that the page writes to. A task later: the caller has had the file by then. */
  const given = (how: Given) => { const ends = atHand?.ends; if (ends) setTimeout(() => { if (typeof how === 'object') handedOut(how.code, how.holds, how.was); for (const f of [...ends]) f(how); }, 0); };
  /** What a result carries beside its advice: for a request that was stopped here, what opens the app's backup screen; for one that went without its envelope, that it did. */
  function beside(error: unknown, slot = '', of?: { contractAddress: string; request: Request }): { setUp?: () => void; backup?: 'behind'; mayBeSent?: true } {
    const shared = mayHave.delete(slot), may = (shared || (typeof error === 'object' && error !== null && mayBe.has(error))) && wasNotSent(error); if (may) return { ...besides(error, slot, of), mayBeSent: true };
    return besides(error, slot, of);
  }
  function besides(error: unknown, slot: string, of?: { contractAddress: string; request: Request }): { setUp?: () => void; backup?: 'behind' } {
    if (error instanceof BackupFirstError) {
      if (!error.needs) return {};
      const need = { advice: error.advice }, setUp = () => { try { d.onNeeded?.(need); } catch { /* an app handler must not stop this */ } };
      setTimeout(setUp, 0); // after the press has said how it ended: the last word is the one with the button
      return { setUp };
    }
    const late = behind.has(slot) || (of !== undefined && [...plainBehind.values()].some((e) => e.contractAddress.toLowerCase() === of.contractAddress.toLowerCase() && sameRequest(e, of.request) !== false));
    return !wasNotSent(error) && late ? { backup: 'behind' } : {};
  }

  let setting: Promise<SetUpResult> | null = null;
  /** One at a time: a button that is pressed twice opens one window. */
  const setUpBackup = (o: { with?: BackupPlace; /** @internal ./node (I555, I760) */ itself?: (what: 'left') => void } & BackupScreen = {}): Promise<SetUpResult> => setting ??= (itself = !!o.itself, goesOn = o.itself, (async () => { const s = safely(o), r = await through(s.o); return s.threw ? { ...r, error: s.threw.e } : r; })()).finally(() => { setting = null; itself = false; goesOn = undefined; told = '\0'; look(); });
  /** I773: what the app's screen throws is not the end of the button without a word: a question that was not asked is one that was closed, and a code that was not shown is not confirmed. The app gets it as `error`. */
  const safely = (o: { with?: BackupPlace } & BackupScreen) => {
    const s: { o: { with?: BackupPlace } & BackupScreen; threw?: { e: unknown } } = { o: ownScreen(o) }, { ask, showCode } = s.o;
    if (ask) s.o.ask = async (q) => { try { return await ask(q); } catch (e) { s.threw = { e }; return null; } };
    if (showCode) s.o.showCode = async (c, t) => { try { await showCode(c, t); return true; } catch (e) { s.threw = { e }; return false; } };
    return s;
  };
  /** I165: with a screen: the code is shown, hidden, and one part of it asked back; the same part again after a wrong answer, and the code once more after three. */
  async function through(o: { with?: BackupPlace } & BackupScreen): Promise<SetUpResult> {
    const from = offs, w = atHand, kept = await read().catch(() => null), { other } = kept ?? {}; small = false; let b = await setUp(o, o.ask ? null : 'here', from);
    // I271: this device and the backup are apart: the person says which one goes on. Asked again when either of them changed meanwhile
    while (!b.ok && b.advice.code === 'backup-parted' && o.ask) { const typed = numberOf(await o.ask(say({ code: 'backup-parted', what: 'whichSide' }).text) ?? ''); if (typed !== '1' && typed !== '2') return b; b = await setUp(o, typed === '1' ? 'here' : 'backup'); }
    const elsewhere = !b.ok && b.advice.code === 'backup-store-unreachable' && !!kept?.confirmed && !kept.without && !other && ((kept.place === 'hand' && !!kept.holds) || kept.place === 'window'); if (!b.ok && elsewhere) b = { ...b, advice: say({ code: 'backup-store-unreachable', what: small ? 'storeSmallElse' : 'storeOutElse' }) }; // I662
    if (!b.ok) return b.advice.code === 'backup-store-unreachable' && !o.with && o.ask ? wayOn(b, o, elsewhere) : b;
    if (w && b.how === 'file' && b.file) try { await o.saveFile?.(b.file); } catch (error) { return { ok: false, advice: say({ code: 'backup-first', what: 'fileNow' }), error }; } // (it waits for it still, or for the button of its row)
    if (w) given(b.how === 'store' || b.how === 'window' ? 'moved' : w.b); // I205
    if (b.confirmed && !w && !other) await o.showCode?.(b.code, say({ code: 'backup-ready', what: 'codeShown' }).text); // (not where the press did something else, whose sentence is the news: a request that waited for its file goes, or this device goes on)
    if (b.confirmed || !o.showCode || !o.ask) return b;
    for (let code: string | undefined = b.code, text = b.advice.text; ;) {
      if (code) { if (await o.showCode(code, text) === false) return { ...b, advice: say({ code: 'backup-code-unconfirmed' }) }; text = codeQuestion().text; }
      const typed = await o.ask(text); if (typed === null) return { ...b, advice: say({ code: 'backup-code-unconfirmed' }) };
      const c = await confirmCode(typed); if (c.ok) return { ...b, confirmed: true, advice: c.advice };
      code = c.code; text = c.advice.text;
    }
  }
  /** When the store last gave no answer to a press: the next look at it is a short one, or one button would wait three times. */
  let dark = -Infinity;
  const numberOf = (typed: string) => typed.normalize('NFKC').replace(/\D/g, '');
  /** I248: the store does not answer, and no request goes without it: the same screen offers what else there is. Anything but the two numbers changes nothing. */
  async function wayOn(b: Extract<SetUpResult, { ok: false }>, o: BackupScreen, /** I673: this device has a backup elsewhere: that one is not given up here. */ elsewhere = false): Promise<SetUpResult> {
    if (!small) dark = performance.now(); const typed = numberOf(await o.ask!(say({ code: 'backup-store-unreachable', what: small ? (o.saveFile ? 'storeSmallWays' : 'storeSmallWait') : o.saveFile ? 'storeWays' : 'storeWait' }).text) ?? '');
    if (typed === '1' && o.saveFile) return through({ ...o, with: 'file' });
    return typed === '2' && !elsewhere ? { ok: false, advice: await continueWithout() } : b;
  }
  /** I255: a sheet that never says how it ended does not keep the button for ever: the app is given the file then. */
  const shared = async (file: File) => (d.share ? within(d.share.send(file), () => 'no' as const, d.handMs ?? 300_000) : 'no' as const);
  async function setUp(o: { with?: BackupPlace } & BackupScreen, /** Where this device and the store are apart (restoreBackup()): the backup button, pressed again, keeps this device's data; null: a question comes first. */ side: Side | null, o_ = offs): Promise<SetUpResult> {
    const no = (s: Say): SetUpResult => ({ ok: false, advice: say(s), ...(s.code === 'app-config' && stock?.unfit() ? { error: stock.unfit() } : {}) });
    const yes = async (how: BackupPlace, advice?: Advice, file?: File, /** The code of that file. */ of?: string): Promise<SetUpResult> => {
      const k = (await keep((c) => without(c, 'without')))!, confirmed = !!k.confirmed; if (of !== undefined && k.code !== of) return no(MOVED); // (I880: that file opens with the code of before, and the screen would show the new one beside it)
      return { ok: true, how, code: k.code!, confirmed, ...(file ? { file } : {}), advice: advice ?? say({ code: 'backup-ready', ...(confirmed ? {} : { what: how === 'store' ? 'writeDownStore' as const : how === 'window' ? 'writeDownWindow' as const : file ? 'writeDown' as const : 'writeDownNoFile' as const }) }) };
    };
    let how = o.with; try {
      const here = await read(); how ??= (here?.other === 'folder' ? 'window' : stock ? 'store' : d.auto?.able ? 'window' : d.share?.phone ? 'share' : 'file');
      if (how === 'store' && !stock) return no({ code: 'app-config' });
      if (how === 'store' || how === 'window') {
        if (how === 'window') { const first = here?.other === 'folder' ? null : await warn(await known(1_000)), not = first ?? await pick(); if (not) return no(not); } // (not longer: the browser opens the window only right after the press)
        const code = await ownCode(), why = await into(how, o_); if (!why) return await yes(how);
        if (why !== OTHER) return no(why);
        // I370: a request of this device waits for its file, and holds up the restore: it cannot go beside the other device, so it ends as not sent, and the restore goes on
        if (atHand) { for (const f of [...atHand.ends]) f('no'); await within(locks.request(LOCK, { mode: 'exclusive' }, async () => {}), () => {}, LATER_MS); }
        const r = await restoreFrom(how, code, side); // another device wrote there last: this press makes this one the device that goes on
        return r.ok ? yes(how, r.advice) : { ok: false, advice: r.advice, ...(r.error === undefined ? {} : { error: r.error }) };
      }
      if (atHand) { // I205: the file that the request waits for
        const { file, b: { code } } = atHand, sent = how === 'share' ? await shared(file) : 'no'; if (sent === 'closed') return no({ code: 'backup-first', what: 'notShared' });
        return { ok: true, how: sent === 'shared' ? 'share' : 'file', code, confirmed: true, file, advice: say({ code: 'backup-made', what: 'fileGoes' }) };
      }
      const at = await known(), first = await warn(at); if (first) return no(first); // another place for this device's backups does not make another device stop
      await ownCode(); const byHand_ = (of?: string) => decide(at?.other, (c) => placed(decided(c), 'hand'), of);
      if (!(await stored()).size) { const other = await byHand_(); return other ? no(other) : await yes('file'); }
      const f = await fileNow(); if (!f.ok) return f;
      const sent = how === 'share' ? await shared(f.file) : 'no'; if (sent === 'closed') return no({ code: 'backup-first', what: 'notShared' });
      if (sent === 'no') try { await o.saveFile?.(f.file); } catch (error) { return { ok: false, advice: say({ code: 'backup-failed', what: 'fileUnsaved' }), error }; } // I773: before anything says that there is one
      const other = await byHand_(f.b.code); if (other) return no(other); handedOut(f.b.code, f.b.holds, f.b.was);
      await within(leave(), () => null, LATER_MS);
      return await yes(sent === 'shared' ? 'share' : 'file', !(await read())?.confirmed ? undefined : f.advice.code === 'backup-made' ? say({ code: 'backup-made', what: 'madeAgain', notes: f.notes }) : f.advice, f.file, f.b.code);
    } catch (error) {
      // (I315: a reload helps no folder: the next press opens the window for one, see broke)
      const place = error instanceof StoreError ? how : undefined, s: Say | null = place === 'store' ? { code: 'backup-store-unreachable' } : place === 'window' && codeOfCause(error) !== 'storage-full' ? { code: 'backup-failed', what: 'folderRefused' } : null;
      return s ? { ok: false, advice: say(s), error } : noFile(error);
    }
  }
  /** The store, or the folder that was picked, takes this device's envelopes from now on; null. Else why not, and the place is what it was. */
  let small = false; // I772
  async function into(at: Where, /** offs, when this was pressed. */ o = offs): Promise<Say | null> {
    const f = fileAt(at)!, not = (): Say => (at === 'window' ? { code: 'backup-failed' } : f.unfit() ? { code: 'app-config' } : { code: 'backup-store-unreachable' });
    /** The folder is let go when nothing of this device is known to be in it; else only the next press asks for another one. */
    const letGo = async (was: Kept['place']) => { if (at !== 'window') return; if (was === at) broke = true; else await d.auto!.off(); };
    // I417: it is turned off meanwhile, in this page or another one: what was pressed last counts, and the place neither is ready nor failed
    const off: Say = { code: 'auto-backup-off', ...(at === 'store' ? { what: 'storeOff' } : {}) };
    let s: StoreState; try { s = await askStore(at); } catch (e) { if (at === 'store') { if (e instanceof StoreError) return not(); throw e; /* (I335: it is this device that cannot be read or written, not the store) */ } await letGo((await read())?.place); throw e; }
    if (s === 'other') return OTHER;
    const k = await read(), was = k?.place, first = await warn(k, k?.other === (at === 'store' ? 'device' : 'folder')); if (first) return first; if (offs !== o) { if (was !== at && !k?.leaves) await letGo(was); return off; }
    if (was !== at || k?.other || (s === 'empty' && at === 'store')) { const no = await decide(k?.other, (c) => placed(decided(c), at)); if (no) return no; } /* nothing of this device is known to be there */ else if (toldParted || k?.heard?.some(isParted)) await keep(decided);
    // I256: ready is what took a write and gave it back. Nothing is stored here yet: tried beside the place of the backup, so that no device ever finds an empty one
    const any = (await stored()).size > 0; if (!any && at === 'store' && isThere(await read())) return null;
    const b = any ? await written(at) : null, late = new StoreError('the first backup was not written');
    const no = any ? (b ? undefined : whyNot ?? late) : await within(alone(() => f.tries(), at).then(() => undefined, (e: unknown) => e), () => late);
    // I772: this one was taken, and one of a request was not: one that is as long is tried now, or this button says "ready" and each request sends the person here again
    const size = heavy, short = any && b?.ok && b.text.length < size ? await within(alone(() => f.tries(size), at).then(() => { if (heavy === size) heavy = 0; }, (e: unknown) => e), () => late) : undefined;
    const then = await read(); if (then && !then.other && !then.place) return off;
    if (short !== undefined) { small = at === 'store'; if (was !== at) await keep((c) => without(placed(c, was), ...(at === 'window' ? ['leaves' as const] : []))); await letGo(was); if (at === 'window' && codeOfCause(short) === 'storage-full') throw short; return at === 'window' ? { code: 'backup-failed', what: 'folderSmall' } : { code: 'backup-store-unreachable', what: 'storeSmall' }; }
    if (any ? b?.ok : no === undefined) { await within(leave(), () => null, LATER_MS); return null; }
    if (was !== at) await keep((c) => without(placed(c, was), ...(at === 'window' ? ['leaves' as const] : []))); await letGo(was);
    const now = await read(); if (!now?.other && !b && !f.unfit()) throw no; // (setUp() gives it to the app beside its sentence; I335: also what the disk of this device said)
    return now?.other ? elsewhere(now) : b && !b.ok ? b.why : not();
  }
  /** What is kept, after the store was asked once more when there is a reason to (not reached: what is known has to do). */
  async function known(ms = FILE_MS): Promise<Kept | null> { const k = await read(); if (asks(k).length && (!k!.other || k!.other === 'gone')) await within(askAll(k), () => null, performance.now() - dark < 300_000 ? Math.min(ms, 1_000) : ms).catch(() => null); return read(); }

  /** I760: the files beside this device's that nobody could read, as the place is now, while no request was stopped for them yet. Nothing where this device does not go on, or the place does not answer. */
  async function oddNow(): Promise<readonly string[]> {
    const k = await read(), f = target(k); if (!f || k?.place !== 'store' || k.other || !stores.store!.apart) return [];
    await within(askStore(), () => null).catch(() => null); return f.unread() && f.unread() !== (await read())?.noted ? f.odd() : [];
  }

  let group: number | null = null, wrong = 0;
  /** I165: which part of the hidden code to ask for: one of its first six groups, another one each time. The seventh only checks the others, so who wrote down that one has nothing. */
  const codeQuestion = (): { group: number; text: string } => { let n: number; do n = 1 + globalThis.crypto.getRandomValues(new Uint32Array(1))[0] % 6; while (n === group); group = n; return { group: n, text: say({ code: 'backup-code-wrong', what: 'codeQuestion', nth: n }).text }; };
  async function confirmCode(typed: string): Promise<ConfirmResult> {
    try {
      const k = await read(), code = k?.code; if (!code) return { ok: false, advice: say({ code: 'backup-first' }) };
      const part = groupOf(typed);
      if (!k.confirmed && await readCode(typed) !== code && !(group !== null && part === code.split('-')[group - 1])) {
        if (++wrong >= 3) { wrong = 0; return { ok: false, advice: say({ code: 'backup-code-wrong', what: 'codeAgain' }), code }; }
        return { ok: false, advice: say({ code: 'backup-code-wrong', nth: group ?? 1, ...(part === await labelOf(code) ? { what: 'labelTyped' as const } : {}) }) };
      }
      const now = (await keep((c) => (c.code === code ? { ...c, confirmed: true } : undefined)))!; if (now.code !== code) return { ok: false, advice: say(MOVED) }; wrong = 0; // I880 told = '\0'; look();
      if (!now.place) return { ok: true, advice: say({ code: 'backup-first' }) }; // I256: written down, and nothing takes the backups yet
      return { ok: true, advice: say({ code: 'backup-ready', ...(now.place === 'hand' ? { what: (await stored()).size && !lacks(now.holds, await stored()) ? 'readyByHand' as const : 'readyNoFile' as const } : {}) }) };
    } catch (error) { return { ok: false, advice: failed(error) }; }
  }
  /** The way out for a person who can save nothing anywhere: written down, and the notice says so from then on. */
  async function continueWithout(): Promise<Advice> {
    try {
      const was = await known(), first = await warn(was); if (first) return say(first); // I163: another device goes on, or may: this press goes on beside it only when the person has read that
      const no = await decide(was?.other, (k) => ({ ...(k.other ? without(decided(k), 'place') : decided(k)), without: new Date().toISOString() })); if (no) return say(no);
    } catch (error) { return failed(error); }
    told = '\0'; look(); return say({ code: 'backup-without' });
  }
  /** Takes what this account put into the store away again, and the place with it: the next request asks for a backup. */
  async function forgetBackup(): Promise<Advice> {
    let k: Awaited<ReturnType<typeof read>>; try { k = await read(); } catch (error) { return unreadStore(error, ctx.lang); } const drop = stock?.drop; let there: Awaited<ReturnType<NonNullable<typeof drop>>>;
    if (!k?.code || !drop) return say({ code: stock && !drop ? 'app-config' : 'backup-not-found', ...(k?.code ? {} : { what: 'nothingStored' as const }) });
    if (k.other === 'device') return say({ code: 'changed-elsewhere', what: 'notYours' });
    let moved = false; const code = k.code; try { there = await alone(async () => {
      const s = await drop(await nameIn('store', code)); if (s === 'moved') { moved = true; return true; } if (s !== true) await verdict(s); // I880: what another tab chose meanwhile is not what this press was to delete
      // (what was in the envelope is in no backup any more, but for what a file holds)
      if (s !== 'other') await reads(() => keep((k) => (k.code !== code ? undefined : { ...(k.place === 'store' ? { ...without(k, 'auto', 'of', 'open', 'going', 'left', 'place', 'holds'), ...(k.file ? { holds: k.file } : {}) } : without(k, 'of', 'left')), ...(k.other ? {} : { there: false }) })));
      return s;
    }); } catch (error) { return stock?.unfit() ? say({ code: 'app-config' }) : error instanceof StoreError ? say({ code: 'backup-store-unreachable', what: 'notForgotten' }) : unreadStore(error, ctx.lang); } finally { stock?.again(); told = '\0'; look(); }
    if (moved) return say(MOVED); return say(there === 'other' ? { code: 'changed-elsewhere', what: 'notYours' } : there === 'gone' ? { code: 'backup-not-found', what: 'nothingStored' } : { code: 'backup-forgotten' });
  }

  /** The requests that hold these keys, deployments too. A signing key has the slots of its contract. */
  async function openOn(keys: ReadonlySet<string>, calls: readonly EntryInfo[]): Promise<EntryInfo[]> {
    const more = (await (await d.deploys.recorded())?.list())?.entries ?? [], on = (e: EntryInfo) => keys.has(e.key) || keys.has(lockKeyOf(e.key)) || keys.has(`signing-key:${e.contractAddress.toLowerCase()}`);
    return [...calls, ...more].filter((e) => e.landed === undefined && on(e));
  }
  /** What to say about keys that are not in the file: a call that settles by itself, or something that waiting does not end. */
  async function whyLeftOut(skipped: ExportResult['skipped']): Promise<Say & { forGood: boolean }> {
    const deployments = new Set(skipped.map((s) => s.deployment)); // I64
    if (deployments.has('unreadable')) return { code: 'unreadable', forGood: true };
    if (deployments.has('other-network')) return { code: 'other-network', forGood: true };
    const p = await d.guard.pending(), left = new Set(skipped.filter((s) => s.reason !== 'outside-range').map((s) => s.key));
    if (p.unreadable.some((u) => left.has(lockKeyOf(u.key)))) return { code: 'unreadable', forGood: true };
    if (!left.size || (await vault.list()).unreadable.some((k) => left.has(k))) return { code: 'backup-failed', what: 'notForBackup', forGood: true };
    const here = (await vault.network()).current?.genesis;
    if (here && p.entries.some((e) => left.has(e.key) && typeof e.network === 'string' && e.network.toLowerCase().replace(/^0x/, '') !== here)) return { code: 'other-network', forGood: true };
    const on = await openOn(left, p.entries); if (on.some(unsent)) return { code: 'previous-call-open', what: 'backupHeldUnsent', forGood: false };
    return { code: 'previous-call-open', what: 'backupHeld', forGood: false, min: await d.minutes(on) };
  }

  /**
   * What the file holds is written down only once the caller has had it (a task later): a page that dies before that keeps
   * the reminder, which asks for one file too many at worst. The other way round it would be silent, and there would be no file.
   * was: what was written down when the file was made; a restore or another tab's file that wrote since says more than this one.
   */
  function handedOut(code: string, holds: Held, was: Held | undefined): void {
    setTimeout(() => void keep((c) => (c.code === code && JSON.stringify(c.holds) === JSON.stringify(was) ? { ...c, holds, file: holds, ...(d.first && !stock && !c.place ? { place: 'hand' as const } : {}) } : undefined))
      .catch(() => { /* not written: the reminder stays */ }).then(look), 0);
  }

  /** The text of a backup file of what this device has now, sealed with its code. */
  type Built = { ok: false; advice: Advice; why: Say } | { ok: true; text: string; /** When it was made, as it says itself. */ at: Date; code: string; holds: Held; was: Held | undefined; /** As it was when this was made. */ kept: Kept; left: (Say & { forGood: boolean }) | null; held: string[]; device: string; n: number; /** Kept.last. */ last: number; open: string[]; going: Going };
  /** itself: written by itself (I90): also states whose request is being made, and the requests of hold() as they will stand in the journal. */
  const building = new Set<Promise<unknown>>();
  /** leaving: for leave(). nothing: as far as the caller knows there is nothing new in it. That is said in it only when it is so (I291). */
  async function build(itself = false, leaving?: Where, nothing = !!leaving): Promise<Built> {
      if (folder) await ownName(); const machine = await Promise.resolve().then(() => d.machine?.()).catch(() => undefined);
      const mine = locks.request(LOCK, { mode: 'shared' }, async (): Promise<Built> => {
        // (its number is this one's alone, in all tabs: a file made by hand has one as well)
        let k = await keep((c) => ({ ...c, n: (c.n ?? 0) + 1 })), code = '', device = '', writer: Writer;
        const n = k!.n!; let r: ExportResult, left: (Say & { forGood: boolean }) | null = null, used: Going, last: number, over = false;
        const shared = itself && k!.going?.length ? await vault.record<Going>('going') ?? {} : {}; // (one writes at a time: writeAuto())
        do {
          const was: Held | undefined = nothing && !over && k?.last !== undefined && stores[leaving ?? whereOf(k)]?.apart ? leaving === 'window' ? k.leaves : leaving ? undefined : k.auto : undefined; last = was ? k!.last! : n;
          code = k?.code ?? k?.restoring?.code ?? (code || (d.code ?? await drawCode())); used = {};
          const at = leaving ?? (k?.place === 'store' || k?.place === 'window' ? k.place : undefined); device = k?.device ?? (device || globalThis.crypto.randomUUID()); const deploys = await d.deploys.recorded();
          writer = { device, n, ...(itself && at && stores[at] ? { place: await placeOf(code), ...(stores[at].apart ? { sent: k?.sent ?? [], past: k?.past ?? {}, last } : {}) } : {}), ...(leaving ? { left: true } : itself && d.first && d.strict !== false && !k?.without && target(k) ? { all: true } : {}), ...(k?.gap ? { gap: k.gap } : {}) };
          r = await exportBackup({ password: code, sealKey: await sealKey(code), vault: steps(await quick()), journal: steps(itself ? ahead(d.journal, shared, used) : d.journal), ...(deploys ? { deploys: steps(itself ? ahead(deploys, shared, used) : deploys) } : {}), networkId: d.networkId, ...d.anchor, includeSigningKeys: true, includeStarting: itself, partial: true, app: d.name, writer }); step = performance.now();
          over = !!was && !(r.held.every((h) => h.hashes.every((x) => was[h.key]?.includes(x)) && (h.generation === undefined || covers(was, h.key, h.generation))) && r.open.every((id) => k!.open?.includes(id))); if (over) continue;
          if (r.skipped.some((x) => x.retry)) { const why: Say = { code: 'backup-failed' }; return { ok: false, advice: say(why), why }; } // I334: not read now: no request is being checked, and nothing is damaged
          left = r.skipped.length ? await whyLeftOut(r.skipped) : null;
          if (!r.held.some((h) => !h.key.startsWith('signing-key:'))) {
            // a file without any state would only look like a backup. No file, so no code either: a device that never handed one
            // out takes over the one it restores with
            // (I200: the envelope there held a request without private state, and its person heard of it since: one without anything takes its place)
            const why = left ?? (r.held.length || (itself && k?.open?.length) ? null : { code: 'state-missing', what: 'nothingToBackUp' } as const);
            if (why) return { ok: false, advice: say(why), why };
          }
          k = await keep((c) => ((c.code && c.code !== code) || (c.device && c.device !== device) || (c.code && c.device) ? undefined : { ...c, code, device, ...(!c.device && machine ? { machine } : {}) })); // the code is kept before a file sealed with it is handed out
        } while (over || k!.code !== code || k!.device !== device); // another tab made the first file meanwhile: once more, with its code
        return { ok: true, text: r.file, at: new Date(r.createdAt), code, holds: Object.fromEntries(r.held.map((h) => [h.key, [...h.hashes, ...(h.generation === undefined ? [] : [`#${h.generation}`])]])), was: k!.holds, kept: k!, left, held: r.held.map((h) => h.key), device, n, last, open: r.open, going: used };
      }); building.add(mine); return mine.finally(() => { building.delete(mine); });
  }
  async function makeBackup(): Promise<BackupResult> {
    if (atHand) { const { b, file } = atHand; given(b); return { ok: true, file, code: b.code, advice: say({ code: 'backup-made', what: 'fileGoes' }) }; }
    try { const f = await fileNow(); if (f.ok) handedOut(f.b.code, f.b.holds, f.b.was); return f.ok ? { ok: true, file: f.file, code: f.b.code, advice: f.advice } : { ok: false, advice: f.advice }; }
    catch (error) { return { ok: false, advice: failed(error), error }; }
    finally { look(); }
  }
  const fileOf = async (b: Extract<Built, { ok: true }>) => new File([b.text], fileName(d.name, await labelOf(b.code), b.at), { type: 'application/octet-stream' });
  async function fileNow(): Promise<{ ok: false; advice: Advice } | { ok: true; file: File; advice: Advice; notes: 'untold'[]; b: Extract<Built, { ok: true }> }> {
      const b = await build(); if (!b.ok) return b;
      const file = await fileOf(b);
      const open = (await d.guard.pending()).entries;
      const notes = open.some((e) => e.landed !== undefined && b.held.includes(lockKeyOf(e.key))) ? ['untold' as const] : [];
      return { ok: true, file, b, notes, advice: say({ code: b.left ? 'backup-partial' : 'backup-made', ...(b.left?.forGood ? { what: 'partialForGood' as const } : {}), ...(b.left?.what === 'backupHeldUnsent' ? { what: 'partialUnsent' as const } : {}), ...(b.left?.min ? { min: b.left.min } : {}), notes }) };
  }
  /** joinAsNew() is about to make this first state where nothing is stored: noted before it is there, for the page can die between the two (I358). */
  async function startingAnew(address: string, id: string, state: unknown): Promise<void> {
    try { if (!await vault.meta(address, id)) await vault.record<Fresh>('fresh', (f) => ({ v: 1, made: { ...f?.made, [keyOf(address.toLowerCase(), id, vault.scope)]: { address: address.toLowerCase(), hash: H(state) } } })); } catch { /* not noted: asked, as for any state of its own */ }
  }
  /** joinAsNew() made this first state just now. */
  async function startedAnew(address: string, id: string): Promise<void> {
    try { const m = await vault.meta(address, id); if (m) await vault.record<Fresh>('fresh', (f) => ({ v: 1, made: { ...f?.made, [m.key]: { address: address.toLowerCase(), hash: m.stateHash } } })); } catch { /* not noted: a restore then leaves it alone */ }
  }
  /**
   * "First time here" pressed by mistake, and the backup file picked after it: the state here is still the one joinAsNew() made, and no
   * request ever changed it (its first generation; one that is open makes the row 'busy'). Then the file's comes in its place, with the
   * signing key midnight-js drew while joining; the one that was here is kept in the record. null: no such row.
   */
  async function neverUsed(report: ImportReport): Promise<Record<string, ImportChoice> | null> {
    const apart = report.rows.filter((r) => r.key && r.seen && (r.verdict === 'diverged' || r.verdict === 'unknown') && r.device?.generation === 1);
    if (!apart.length) return null;
    const made = (await vault.record<Fresh>('fresh'))?.made ?? {};
    const states = apart.filter((r) => !isKey(r) && made[r.key!]?.hash === r.device!.stateHash); if (!states.length) return null;
    const at = new Set(states.map((r) => r.target!.contractAddress.toLowerCase()));
    for (const r of states) { const was = await vault.forContract(r.target!.contractAddress).get(r.target!.privateStateId!); await vault.record<Fresh>('fresh', (f) => ({ v: 1, made: { ...f?.made, [r.key!]: { ...f!.made[r.key!], was } } })); }
    return Object.fromEntries([...states, ...apart.filter((r) => isKey(r) && at.has(r.target!.contractAddress.toLowerCase()))].map((r) => [r.key!, { take: 'backup' as const, seen: r.seen! }]));
  }
  /**
   * What parted and is taken from the backup all the same: a first state nobody used, a note of this path that the other device was done with (a key on its way that is in place
   * by now, I323: nobody here changed it since, and what it was for comes with the same backup), and a record of a payment or of steps in which nothing went out here that the other device does not know of.
   */
  async function takeTheirs(report: ImportReport, sides: Map<string, Values>, /** What stays as it is here: the keys that the contract takes (I380), a record that has all of the other one (I383). */ stay: Set<string>): Promise<Record<string, ImportChoice> | null> {
    const out = { ...await neverUsed(report) };
    // I380: of two signing keys the contract takes one, and nobody has to be asked which; the other one is of no use to anybody. Not to be told now: it is a side like any other
    for (const r of report.rows) if (isKey(r) && r.key && r.seen && !Object.hasOwn(out, r.key) && (r.verdict === 'diverged' || r.verdict === 'unknown')) { const ours = await d.counts(r.target!.contractAddress).catch(() => undefined); if (ours) stay.add(r.key); else if (ours === false) out[r.key] = { take: 'backup', seen: r.seen }; }
    for (const r of report.rows) {
      if (r.needs === 'allowDelete' && r.verdict === 'newer' && r.key && r.seen && d.isNote(r.target?.privateStateId ?? '')) out[r.key] = { allowDelete: true, seen: r.seen };
      const id = r.target?.privateStateId, s = id === undefined ? undefined : sides.get(`${r.target!.contractAddress} ${id}`);
      if (s && r.key && r.seen && r.device && await d.yields({ contractAddress: r.target!.contractAddress, privateStateId: id! }, s.device, s.backup)) out[r.key] = { take: 'backup', seen: r.seen };
      else if (s && r.key && !Object.hasOwn(out, r.key) && (r.verdict === 'diverged' || r.verdict === 'unknown') && (await d.keeps(id!, s.device, s.backup) || await d.both({ contractAddress: r.target!.contractAddress, privateStateId: id! }, s.device, s.backup, report.rows.some((x) => x.verdict === 'busy')))) stay.add(r.key);
    }
    return Object.keys(out).length ? out : null;
  }
  /** Which backup has parted from which data of this device, as the person was told: only then is there an answer. who: the device that wrote it. */
  let toldParted: { who: string; what: string; rows: string; /** Something else of that backup came in then. */ more: boolean } | null = null;
  /**
   * file null: from the store, or else from the folder (the person picks it now), with the code alone (I164, I292). Whoever restored last goes on: the device puts its own envelope
   * there at once, and the one that wrote there before finds that out before its next request.
   * side: where the two are apart and the person was told so (I271): what this press means. A restore, and takeOver(): the backup's; the backup button: this device's. null: it only says how the two stand.
   */
  async function restoreBackup(file: Blob | string | null, typed: string, /** takeOver(): the code is this device's own, as it was at the press. */ own = false): Promise<RestoreResult> {
    if (file !== null || !(stock || d.auto?.able)) {
      gaveUp = false; const asked_ = toldParted, r = await restore(file as Blob, typed); if (r.ok && asked_?.what === 'store') toldParted ??= asked_; // I368: the question was about the store: the file, given once more, brings nothing new and does not take it back
      // an app with a store: this device writes there from now on, after what is there already. Not reached: its next request asks for the backup
      if (r.ok && stock && d.first) try {
        const k = await read(); // (I332: asked again when a write failed in it, or the other device of the store would be found by the next request, which stops for it)
        const newer = k?.confirmed && !k.place ? await reads(async () => (await into('store') === OTHER ? restoreFrom('store', k.code!, 'backup', 1, true) : null)) : null; if (newer && !newer.ok) return newer;
        if (newer && gaveUp && !(await pendingAll()).entries.length && !((await recordedAll())?.entries ?? []).some((e) => e.landed === undefined)) r.advice = { ...r.advice, text: r.advice.text.replace(` ${NOTE.underWay[d.ctx.lang]}`, '') }; // I425: nothing of the file is under way any more
      } catch { /* as if it was not reached */ } finally { told = '\0'; look(); }
      return r;
    }
    const code = await readCode(typed); if (code === null) return { ok: false, advice: say({ code: 'backup-code-typo' }) };
    const { code: began, other: is } = await read() ?? {}, at: Where = !stock || is === 'folder' ? 'window' : 'store';
    if (at === 'window') try { const not = await pick(); if (not) return { ok: false, advice: say(not) }; } catch (error) { return noFile(error); }
    return restoreFrom(at, code, 'backup', 1, false, own ? code : began);
  }
  /** The envelopes of a place, and which of the files there nobody could read (I293). before: of the network before (I245), and there is none of this one beside it. */
  type Lies = { all: { text: string; hash: string; writer: Writer; createdAt: string; anchor: BackupPayload['anchor']; network: BackupPayload['network'] }[]; unread: string; error?: unknown; before?: true };
  async function lies(at: Where, code: string, keys: Keys): Promise<Lies | null> {
    const x = await asked(stores[at]!, FILE_MS, by).get(await nameIn(at, code)); if (!x) return null; const out: Lies = { all: [], unread: '' }, odd: string[] = [], id = await placeOf(code);
    for (const b of [{ text: x.text, name: '' }, ...x.beside]) if (b.text || b.name) {
      const hash = await hashOf(b.text); try { const o = await inBox(b.text, hash, code, keys); if (o.writer?.place !== id) throw new StoreError('the envelope there was written for another place'); out.all.push({ text: b.text, hash, ...o, writer: o.writer }); } catch (e) { out.error = e; odd.push(await hashOf(`${b.name} ${hash}`)); }
    }
    for (const o of out.all) if (await movedFrom(code, o.network)) return await lies(at, code, keys) ?? { all: [o], unread: '', before: true };
    return { ...out, unread: odd.join(' ') };
  }
  const OLDER: Say = { code: 'backup-unreadable', what: 'olderFile' };
  /** I331: nothing with the name of this version is in the folder: is there one of 0.1.x that this very code opens? */
  const olderIn = async (at: Where, code: string, keys: Keys): Promise<boolean> => {
    const but = await nameIn(at, code), named = async (part: string) => await stores[at]!.named?.(part, but).catch(() => []) ?? [];
    for (const text of new Set([...await named(`-${await labelOf(code)}-`), ...await named(`${d.name}-auto-`)])) try { await openBox(text, code, keys); } catch (e) { if ((e as { why?: string } | null)?.why === 'older') return true; }
    return false;
  };
  /** I291: of several, the one that nobody went on from; of two that both went on, the later one first, by the clock of the chain (the other one is found as this device writes). */
  const newest = (all: Lies['all']) => all.filter((x) => !all.some((y) => y !== x && knows(y.writer, x.writer, x.hash))).sort((a, b) => Date.parse(b.anchor.chainTime) - Date.parse(a.anchor.chainTime) || Date.parse(b.createdAt) - Date.parse(a.createdAt))[0] ?? all[0];
  /** Something came in from another file of the folder, earlier in this press: what is said of the next one says so too. */
  let earlier = false;
  /** hadFile: a file was restored a moment ago: nobody has to be told to look for one (I198). */
  async function restoreFrom(at: Where, code: string, side: Side | null, turn = 1, hadFile = false, /** The code of this device when that was pressed. */ began: string | undefined = code): Promise<RestoreResult> {
    const no = (s: Say, error?: unknown): RestoreResult => ({ ok: false, advice: say(s), ...(error === undefined ? {} : { error }) }), folder_ = at === 'window'; if (turn === 1) earlier = false;
    const had = await read(), mine = had?.code === code ? had : null, its = folder_ ? 'folder' : 'device', keys = await ring(code); let there: Lies | null;
    /** A folder that gave nothing is let go again (not the one of this device's backups): the next press asks for one (I315). */ const letGo = async () => { if (folder_ && had?.place !== at) await d.auto!.off(); };
    try { there = await lies(at, code, keys); } catch (error) { if (!(error instanceof StoreError)) throw error; /* (I335: this device cannot be read, and not the place) */ return no(folder_ ? { code: 'backup-unreadable', what: 'folderUnread' } : { code: 'backup-store-unreachable', what: 'restoreUnreachable' }, error); }
    const fresh = there?.all.filter((x) => !mine || !answers(at, mine, x.writer, x.hash)) ?? [];
    // another device went on, and what is there now is not of it: nothing there makes this device the one that goes on
    if (mine?.other === its && !fresh.length && !there?.unread) { warned = its; await hearNow('lost'); return no({ code: 'changed-elsewhere', what: 'otherLost' }); }
    if (!there && await olderIn(at, code, keys)) { await letGo(); return no(OLDER); }
    if (!there) { const k = mine && isThere(mine) && !folder_ ? await known() : null; await letGo(); return no(k?.other ? elsewhere(k)! : { code: 'backup-not-found', ...(folder_ ? { what: 'notInFolder' as const } : {}) }); }
    if (!there.all.length) { await letGo(); const { why } = (there.error ?? {}) as { why?: string }; return no(why === 'older' ? OLDER : why === 'newer' ? { code: 'app-outdated', what: 'newerFile' } : { code: 'backup-unreadable', what: folder_ ? 'folderUnread' : 'storeDamaged' }, there.error); }
    if (there.unread && !itself /* (I760: nobody is there to ask. It goes on from what can be read; node.ts says so, and the first request stops for it: nearly()) */ && there.unread !== had?.noted && !toldOf.has(there.unread) && !await heardBefore(there.unread)) { toldOf.set(there.unread, performance.now()); await hearNow(there.unread); return no(UNREAD); }
    const { text, hash, writer: w } = newest(fresh.length ? fresh : there.all);
    if (w.left && w.device !== mine?.device && toldLeft !== text && !hadFile && !await heardBefore(`left ${hash}`)) if (goesOn) goesOn('left'); /* (the first request stops for that one too: `gap`) */ else { toldLeft = text; await hearNow(`left ${hash}`); return no({ code: 'backup-older', what: 'leftBehind' }); }
    const choice = toldParted, r = await restore(text, code, side, keys, { ...w, hash, at, began, was: had?.place, ...(there.unread && !itself ? { noted: there.unread } : {}) }); if (!r.ok) return r;
    await noteBeside(); fileAt(at)!.again(); await written(at); told = '\0'; look();
    // the other device wrote while this one read (as a request of it ended), or there is one more in the folder: what it wrote is taken as well, and the answer the person gave of the two stands
    const came = (x: RestoreResult) => !!x.report?.rows.some((y) => y.changed && !isKey(y));
    if ((await read())?.other === its && turn < (folder_ ? 9 : 3)) { if (choice) toldParted ??= { ...choice, more: choice.more || came(r) }; earlier ||= came(r); await settledNow(); /* a request the first one brought is looked at now: what the other device wrote since is on top of it */ const newer = await restoreFrom(at, code, side, turn + 1); if (newer.advice.code !== 'previous-call-open' && (newer.ok ? came(newer) : newer.report || newer.error === undefined || !came(r))) return newer; /* (still open, or not read (I355: "nothing was changed" would be untrue by now): this much is restored, and the next press hears of the rest) */ }
    return (await read())?.code === code ? r : { ...r, ok: false, advice: say(MOVED) }; // I880
  }
  /**
   * I425: a request came here with a backup, and what its device wrote later does not have it: that device gave it up (and may have made it anew), or it was settled there. It never went from here, so
   * it goes from here no more, and no row asks for a press of it. Only by an envelope that is whole. (One that has a private state is not looked at here: made anew there, the newer state takes its place; only given up there, the state is the same and it stays, for a press: I367.)
   */
  let gaveUp = false;
  async function overThere(p: BackupPayload, whole: boolean): Promise<void> {
    const w = p.writer; if (!w) return; const had = (await read())?.came ?? {}, inIt = new Set([...p.deployments ?? [], ...p.requests ?? []].map((e) => e.id)), came: NonNullable<Kept['came']> = {};
    for (const j of [d.journal, await d.deploys.recorded()]) for (const e of j ? (await listAll(j)).entries : []) {
      if (!e.carriedTx || otherScope(e, vault.scope) || (j === d.journal && e.privateStateId !== '')) continue;
      const x = had[e.id], later = x && (w.device === x.device ? w.n > x.n : (w.past?.[x.device] ?? -1) >= x.n);
      if (whole && later && !inIt.has(e.id)) { await j!.remove(e.key, e.id); gaveUp = true; } else if (inIt.has(e.id) && (!x || later)) came[e.id] = { device: w.device, n: w.n }; else if (x) came[e.id] = x;
    }
    if (Object.keys(came).length || Object.keys(had).length) await keep((c) => ({ ...without(c, 'came'), ...(Object.keys(came).length ? { came } : {}) }));
  }
  /**
   * I475: a restore was cut off between the request it brought and the state that request goes on from, and what is restored now was written later by the same device (or by one that took over from it):
   * whatever is still to be known of that request is in there. The entry here would be in the way of its own outcome for good (it landed, and nothing it could be saved on is here), so it goes. The mark
   * stays until the restore is through: cut off once more, the next one brings it all.
   */
  async function afresh(cut: NonNullable<Kept['restoring']>, p: BackupPayload): Promise<void> {
    const w = p.writer, was = cut.of; if (!w || !was || p.missing || !(w.device === was.device ? w.n > was.n : w.past ? (w.past[was.device] ?? -1) >= was.n : !!w.place && w.place === was.place /* (a store has one envelope: who wrote there took over what was there) */)) return;
    const there = new Set(p.contracts.flatMap((c) => c.points.map((x) => keyOf(c.contractAddress, x.privateStateId, vault.scope))));
    for (const e of (await listAll(d.journal)).entries) if (was.ids.includes(e.id) && e.landed === undefined && !e.tx /* (nothing of it was sent from here) */ && cut.keys.includes(lockKeyOf(e.key)) && there.has(lockKeyOf(e.key))) await d.journal.remove(e.key, e.id);
  }
  const settledNow = () => within(Promise.resolve(d.guard.reconcile()).catch(() => null), () => null, LATER_MS);
  async function restore(file: Blob | string, typed: string, side: Side | null = 'backup', opened?: Keys, from?: Writer & { hash: string; at: Where; noted?: string; /** I880: the code and the place of this device when that was pressed. */ began?: string; was?: Kept['place'] }, turn = 1): Promise<RestoreResult> {
    let writes = false;
    try {
      const text = await contentOf(file);
      if (text === null) return { ok: false, advice: say({ code: 'backup-unreadable' }) }; if (typeof text !== 'string') return { ok: false, advice: say({ code: 'backup-unreadable', what: 'fileUnread' }), error: text.unread };
      /** I347: a file the app made with the pieces (exportBackup) has a password of its own, which is no recovery code: tried as it was typed, before it is called a typing mistake. This device does not take it as its code. */
      const drawn = await readCode(typed), own = drawn === null && !opened && typeof typed === 'string' && typed !== '' && await openBox(text, typed).then(() => true, (e) => ((w) => w !== undefined && w !== 'password')((e as { why?: string } | null)?.why)), code = own ? typed : drawn;
      if (code === null) return { ok: false, advice: say({ code: 'backup-code-typo' }) };
      const under = own ? (await read())?.code ?? (d.code ?? await drawCode()) : code;
      // a request that is over on the chain, and that nobody here has looked at yet, holds nothing up (I271)
      if ((await pendingAll()).entries.length) await settledNow();
      return await locks.request(LOCK, { mode: 'exclusive', ifAvailable: true }, async (lock): Promise<RestoreResult> => {
        if (!lock) { writes = building.size > 0; return { ok: false, advice: say({ code: 'previous-call-open', what: 'restoreHeld' }) }; }
        const now_ = await read(), before = now_?.restoring; if (from && now_ && ((now_.code && now_.code !== from.began && now_.code !== code) || (now_.place !== from.was && now_.place !== from.at))) return { ok: false, advice: say(MOVED) }; // I880
        restoringHere = true;
        let mark: 'none' | 'stays' | 'before' = 'stays'; // thrown: a restore that had begun is marked as cut off, any other left no mark
        try {
          const { took: settledHere, stopped, device: me } = await read() ?? {}, took = new Set(settledHere);
          const sides = new Map<string, Values>(); // of what parted, for yields() and for what is put aside: nothing of it stays in the report
          const keys = opened ?? await ring(code);
          // I367: what this device stopped stays out only while nobody else has it: another device that took the envelope over may have sent it
          const writer_ = from ?? (stopped?.length ? await openBox(text, code, keys).then((o) => o.payload.writer, () => undefined) : undefined), own_ = !writer_ || writer_.device === me;
          const context: ImportContext = { password: code, keys, vault: port, guard: d.guard, deploys: { journal: d.deploys.journal, reconcile: d.deploys.reconcile, unfinished: (key) => !!before?.keys.includes(key) }, knows: (key) => took.has(key), stopped: (id) => own_ && !!stopped?.includes(id), networkId: d.networkId, ...d.anchor, ...(d.era ? { era: d.era } : {}),
            // nothing is marked for a file that does not open, or that holds nothing to write
            beforeWrite: async (keys) => { const w = box?.writer; await keep((k) => ({ ...k, restoring: { code: under, keys, ...(w ? { of: { device: w.device, n: w.n, ...(w.place ? { place: w.place } : {}), ids: box!.journal.map((e) => e.id) } } : {}) } })); },
            verify: async (state, at) => { const slot = `${at.contractAddress} ${at.privateStateId}`; if (at.privateStateId !== undefined) sides.set(slot, { ...sides.get(slot), [at.side]: state }); } };
          const box = await openBox(text, code, keys).then((o) => o.payload, () => undefined); if (before && box) await afresh(before, box);
          let report = await importBackup(text, context);
          /** What an import of this press wrote stays written, whatever the next one says of that key. */
          const again = async (choices: Record<string, ImportChoice>) => { const was = report.rows.filter((r) => r.changed); report = await importBackup(text, context, choices); report.rows = report.rows.map((r) => (r.changed ? r : was.find((x) => x.key === r.key) ?? r)); };
          const stay = new Set<string>(), anew = await takeTheirs(report, sides, stay) ?? {}; if (Object.keys(anew).length) await again(anew);
          // I356: what the app removed here comes back
          const back = await bringBack(vault, report, { byHand: !from, missing: d.missing }); if (Object.keys(back.choices).length) await again(back.choices); report.rows = report.rows.map((r) => (r.key && back.put.has(r.key) ? { ...r, changed: true } : r));
          // I272: what became of the requests in the backup that this device knows nothing of
          const settled = (hash: string) => took.has(hash), fates = new Map<string, Fate>(), missing = new Set(report.rows.flatMap((r) => [...lacksOf(report, r, settled), ...alike(report, r, settled)]));
          const inside = missing.size || report.rows.some((r) => r.needs) ? (await openBox(text, code, keys)).payload : undefined;
          for (const e of inside?.journal ?? []) if (e.nextHash && missing.has(e.nextHash)) fates.set(e.nextHash, await d.fate(e));
          const fate = (hash: string): Fate => fates.get(hash) ?? 'landed', apart = report.rows.filter((r) => r.key && !Object.hasOwn(anew, r.key) && !stay.has(r.key) && r.verdict !== 'foreign' && standOf(report, r, settled, fate) === 'apart');
          const which = { who: inside?.writer?.device ?? '', what: from ? 'store' : await hashOf(text), rows: JSON.stringify(apart.map((r) => [r.key, r.seen])) };
          // I555: a program that makes one call and ends was told in the process before this one
          const parted = `parted ${await hashOf(`${which.who} ${which.rows}`)}`; if (side !== null && apart.length && !toldParted) for (const what of (ctx.program && !itself && (await read())?.heard) || []) if (what === `${parted} ${which.what}` || (side === 'here' && what.startsWith(`${parted} `))) toldParted = { ...which, more: false };
          const chosen = side !== null && apart.length > 0 && toldParted?.rows === which.rows && toldParted.who === which.who && (side === 'here' || toldParted.what === which.what), held = chosen && report.rows.some((r) => r.verdict === 'busy'); let picked: Record<string, ImportChoice> = {};
          if (chosen && !held) { // (all of it or nothing: while a request holds another contract of the two, the answer waits, and the sentence says what for)
            const shape = (at: string, id: string) => inside!.contracts.find((c) => c.contractAddress === at)?.points.find((x) => x.privateStateId === id)?.shape;
            picked = await choicesFor(side, apart, (at, id) => ({ ...sides.get(`${at} ${id}`), ...((n) => (n === undefined ? {} : { shape: n }))(shape(at, id)) }), inside!.journal.filter((e) => fates.get(e.nextHash!) !== 'gone').map((e) => ({ address: e.contractAddress, id: e.privateStateId, value: e.nextPrivateState })),
              { counts: d.counts, aside: d.aside, read: (at, id) => vault.forContract(at).get(id) as Promise<unknown> });
            await again(picked);
          }
          for (const r of report.rows) delete r.verify;
          if (report.applied === 'all') await overThere(inside ?? (await openBox(text, code, keys)).payload, !!from && !report.missing);
          // what took the place of a first state nothing was ever done with came in as onto an empty device; and what the person chose is no question any more
          const over_ = new Set([...stay, ...Object.keys(anew), ...Object.keys(back.choices), ...back.put, ...(chosen && !held ? apart.map((r) => r.key!) : [])]);
          const s: ReturnType<typeof sayOfReport> = sayOfReport({ ...report, rows: report.rows.map((r) => (r.key && over_.has(r.key) && r.verdict !== 'busy' ? { ...r, needs: undefined, verdict: !r.changed ? 'same' as const : r.carriedEntry ? 'carried' as const : 'fresh' as const } : r)) }, settled, fate, !!from);
          const more = report.rows.some((r) => r.changed && !isKey(r) && !back.put.has(r.key!)), any = more || (!!from && (earlier || !!toldParted?.more)); if (s.ok && chosen && side === 'here') Object.assign(s, { code: 'backup-older', what: 'keptHere', notes: more || toldParted!.more || earlier ? ['restRestored', ...(s.notes ?? [])] : s.notes });
          if (from && earlier && s.code === 'backup-parted' && !s.notes?.includes('restRestored')) s.notes = ['restRestored', ...(s.notes ?? [])];
          mark = s.mark; toldParted = s.code === 'backup-parted' ? { ...which, more: any } : held ? toldParted : null; if (toldParted && !held) await hearNow(`${parted} ${which.what}`); else if (chosen && !held && ctx.program) await keep((c) => { const l = c.heard?.filter((x) => !isParted(x)); return l && l.length !== c.heard!.length ? { ...c, heard: l } : undefined; });
          // "just use this device" is true only where nothing stops its requests; else the same choice has a button (I271)
          if (!s.what && !chosen && (s.code === 'backup-parted' || s.code === 'backup-older')) { const other = from ? 'device' : (await known(LATER_MS))?.other; if (other) { if (s.code === 'backup-parted') { s.what = 'partedStopped'; warned = (await read())?.other ?? warned; } else if (!from) s.what = 'olderStopped'; } }
          if (from && s.ok && !s.what && s.code !== 'restored') s.what = from.device === (await read())?.device ? 'sameKept' : 'sameTaken'; // (nobody gave a file, and who goes on has changed: "nothing was changed" would be untrue)
          if (s.what === 'restoreWaits' && !from && before && report.rows.every((r) => r.verdict !== 'busy' || (r.why === 'open-call' && before.keys.includes(r.key!)))) { s.code = 'restore-unfinished'; delete s.what; } // I475: a file from before the one that was cut off: no row has an OK for that record, and the file of then ends it
          if (s.what === 'restoreWaits') { const when = await d.asks(report.rows.filter((r) => r.verdict === 'busy' && r.key).map((r) => r.key!)).catch(() => undefined); if (when) Object.assign(s, { what: 'restoreAsks', when }); } // I369
          if (s.what === 'olderCall') s.min = await d.minutes(inside!.journal.filter((e) => fates.get(e.nextHash!) === 'open'));
          if (s.what === 'restoreWaits') { const on = await openOn(new Set(report.rows.filter((r) => r.verdict === 'busy').flatMap((r) => [r.key!, ...(r.here ? [r.here] : [])])), (await d.guard.pending()).entries).catch(() => []); if (on.some(unsent)) s.what = 'restoreWaitsUnsent'; else s.min = await d.minutes(on); }
          if (s.what === 'refusedLandedFirst') await d.tell(report.rows.filter((r) => r.why === 'tell-first').map((r) => r.here ?? r.key!));
          const brought = report.applied === 'all' && report.rows.some((r) => r.changed);
          if (!s.ok && !brought) return { ok: false, advice: say(s), report };
          // also when only a part of the file could be brought in: that part goes on under this code
          const holds = holdsOf(report.rows), now = await stored(), came = report.rows.filter((r) => r.carriedEntry === 'written').flatMap((r) => (r.target?.request ? [r.key!] : hashesOf(r)));
          // I273: something came from a backup that need not hold all its device did (from the store: only one its device has left; every request there went after its envelope, or said that it did not)
          const brings = s.ok && s.code === 'restored' && more, writer = brings && !from ? (await openBox(text, code, keys)).payload.writer : undefined, gap = brings ? (from ?? writer)?.gap ?? ((from ? from.left : !writer?.all) ? madeAt(report) : undefined) : undefined,
            /** What the store holds now is here already: nothing is unknown any more. */ known_ = !!from && !from.left && !from.gap && s.ok && s.code === 'backup-same';
          // from the store: the code typed is the account's from now on, for it names the place. Else a device that has one of its own keeps it
          // I380, for the store, the folder and a file alike: `over`, or `whole` with the number of its writer, is this device's word that it has everything of that other device up to there, and the one thing that
          // lets it write over what that one put anywhere. A file that lacks something of its device (a request under way, a value it could not read), or has a key this device did not take, gives no such word
          const whole = s.ok && (!!from || (!report.missing && !s.notes?.includes('otherKey')));
          const over = from && whole ? from : undefined,
            /** By hand, from a file of the other device: with `whole` this one has what that one had. */ theirs = !from && s.ok && !report.ownFile && (s.code === 'restored' || s.code === 'backup-same'), by = theirs && whole ? await openBox(text, code, keys).then((o) => o.payload.writer, () => undefined) : undefined, k = (await keep((c) => { const its = over ? code : c.code ?? (own ? undefined : code); return { ...(s.ok ? without(gap ? unheard(c, gap) : c, 'restoring', ...(over && !(over.at === 'window' && c.code === code && knows(c, over, over.hash)) /* (else its own file is what it was, and nothing new: I291) */ ? ['auto' as const] : []), ...(over ? ['without' as const] : []), ...(over || (theirs && whole) ? ['other' as const] : []), ...(brings || known_ ? ['gap' as const] : [])) : c), ...(gap ? { gap } : {}), ...(its === undefined ? {} : { code: its }),
            ...(theirs && (c.other || (stock && d.first)) ? { there: isThere(c) && (!c.other || c.other === 'folder') ? true : !!stock && !!d.first && 'maybe' } : {}), ...(by && by.device !== c.device ? { past: after(c.past, by) } : {}),
            ...(over ? { place: over.at, ...(over.at === 'store' ? { there: true, ...(c.place === 'window' ? { leaves: c.auto ?? {} } : {}) } : {}), ...(over.noted ? { noted: over.noted } : {}), sent: [`${over.hash} 0`, ...(c.code === code ? c.sent ?? [] : []).filter((x) => hashIn(x) !== over.hash)].slice(0, SENT), past: over.device === c.device ? c.past ?? {} : after(c.code === code ? c.past : {}, over) } : d.first && !stock && !c.place && its === code ? { place: 'hand' as const } : {}), ...(its === code ? { confirmed: true as const } : {}), ...(own ? {} : { holds: !c.holds || holdsAll(holds, now) ? holds : c.holds }), ...(own || over || (c.file && !holdsAll(holds, now)) ? {} : { file: holds }), ...(came.length ? { took: [...came, ...(c.took ?? [])].slice(0, 64) } : {}) }; }))!;
          if (k.code === code) { const { salt } = JSON.parse(text) as { salt: string }; await setKey(code, { salt, key: await keys(code, salt) }).catch(() => {}); } // I160: what it writes next needs no key drawn
          if (!s.ok) return { ok: false, advice: say(s), report };
          // the file of another app or another contract: brought in, but what this page needs is still not here
          if (s.code === 'restored' && d.missing.size && !report.rows.some((r) => !isKey(r) && d.missing.has(r.target!.contractAddress.toLowerCase()))) s.what = 'restoredOther';
          if (s.code === 'restored' && back.put.size && !more) s.what = 'broughtBack'; else if ((s.code === 'restored' || s.code === 'backup-same' || s.code === 'backup-older') && !back.put.size && onlyEnded(report, d.missing)) s.what = 'requestEnded'; else if ((s.code === 'restored' || s.code === 'backup-same' || s.code === 'backup-older') && !back.put.size && onlyRemoved(report, d.missing)) s.what = 'removedThere';
          if (gap) { toldOf.delete(gap); answered.delete(gap); }
          return { ok: true, advice: say({ ...s, ...(gap ? { when: gap } : {}), notes: [...(gap ? ['madeAt' as const] : []), ...s.notes!, ...(s.code === 'restored' && k.code !== undefined && k.code !== code ? ['ownCode' as const] : [])] }), report };
        } finally {
          restoringHere = false;
          if (mark !== 'stays') await keep((k) => (k.restoring ? { ...without(k, 'restoring'), ...(mark === 'before' && before ? { restoring: before } : {}) } : undefined));
        }
      }).then(async (r) => { // only this page's own backup is being written: that is over in a moment, and nobody's request
        if (!writes || turn > 5) return r;
        await within(Promise.all([...Object.values(lines).map((l) => l.writing), ...building].map((w) => w.catch(() => null))), () => null, FILE_MS, 'store', 'window'); return restore(file, typed, side, opened, from, turn + 1);
      });
    } catch (error) { return { ok: false, advice: failed(error, 'restore-unfinished'), error }; }
    finally { look(); }
  }

  // the network is back, or the page is looked at again: another device may have written meanwhile
  const page = globalThis as any, again_ = () => { stock?.again(); wait = 0; look(); }, seen = () => { if (page.document?.visibilityState === 'visible') { if (stock || folder) again_(); } else if (due) { due = 1; look(); } }; // left, perhaps for another device: written now
  if (stock) page.addEventListener?.('online', again_);
  if (stock || folder) page.document?.addEventListener?.('visibilitychange', seen);

  return {
    letGo, /** I205: what to say of a request that waits for its file and takes long. */ waitsAtHand: () => (atHand ? say({ code: 'backup-first', what: 'fileNow' }) : undefined),
    makeBackup, restoreBackup, startingAnew, startedAnew, look, cut, beforeHandOver, notGone, stopKeeping,
    setUpBackup, oddNow, codeQuestion, confirmCode, continueWithout, forgetBackup, gate, sure, nearly, hold, beside,
/** For takeOver(): '' when there is none. */
    /** null: this device has no code. Thrown (I335): it cannot be read now. */
    code: async (): Promise<string | null> => (await read())?.code ?? null,
    autoState: async (): Promise<AutoState | 'unavailable'> => { let k: Awaited<ReturnType<typeof read>>; try { k = await read(); } catch { return 'paused'; } const f = target(k); return f ? stateOf(f).catch(() => 'paused' as const) : d.auto?.able ? 'off' : 'unavailable'; },
    /** A call of this path: while it runs no restore starts, and it waits for one that is running. */
    /** I436: the person said OK to a request that landed and is not in the data here: a backup from before that still has it, and is no other side for that. */
    decided: (hash: string) => keep((c) => (c.code === undefined || c.took?.includes(hash) ? undefined : { ...c, took: [hash, ...(c.took ?? [])].slice(0, 64) })),
    during: <T>(fn: () => Promise<T>): Promise<T> => locks.request(LOCK, { mode: 'shared' }, fn),
    /** The person goes on without the cut-off restore (joinAsNew). */
    goOn: async () => { if (cutNow) { await keep((k) => (k.restoring ? { ...without(k, 'restoring'), code: k.code ?? k.restoring.code } : undefined)); cutNow = null; } },
    /** For a key a cut-off restore was about to write: the conflict of the call it brought there is only that. Any other conflict is not. */
    unfinished: (key: string) => cutNow !== null && cutNow.keys.includes(key),
    /** I66: a cut-off restore was to bring the signing key of this contract, and none is here. */
    keyToCome: async (address: string): Promise<boolean> => {
      const a = address.toLowerCase(); if (!await cut() || !cutNow!.keys.includes(`signing-key:${a}`)) return false;
      const m = await vault.signingKeyMeta(a); return !m || m.stateHash === ABSENT;
    },
    get restoringHere() { return restoringHere; },
    /**
     * A process ends: a told request is taken out of the envelope now and not in a second (I169), or the next start hears of it again. A slow device gets the time it needs for one write (I296); but
     * no round begins later than FILE_MS after the first one, else a place that answers each time and takes nothing would keep the process for ever. While another device goes on, or may, nothing is written.
     */
    finish: async (): Promise<void> => {
      const end = performance.now() + FILE_MS, left = patience(FILE_MS, whereOf(await read().catch(() => null)));
      for (let last = false, looked = false; !last && left() > 0 && !stopped; looked = true) {
        const k = await read().catch(() => null); if (!target(k) || (k?.other && (looked || k.other !== 'gone'))) return; last = performance.now() >= end;
        due = 1; look(); while (looking && left() > 0) await new Promise((r) => setTimeout(r, 5));
        if (unmade || (!failing && !(await leftover(await read().catch(() => null)).catch(() => false)))) return; await new Promise((r) => setTimeout(r, 200));
      }
    },
    stop: () => { stopped = true; clearTimeout(later); page.removeEventListener?.('online', again_); page.document?.removeEventListener?.('visibilitychange', seen); },
  };
}
