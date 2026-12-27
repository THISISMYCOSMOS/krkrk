// call-guard/start: the device's backup (INVARIANTS I51-I53). ./portable makes and reads the file (a sealed envelope around
// the official exports, points, open calls); this file only decides what the start path does with it, so that an app has two
// buttons and one sentence each:
//   makeBackup()              everything this device holds of the connected wallet account, sealed with its recovery code here
//   restoreBackup(file, code) portable's verdicts as they are: it never overwrites a newer or parted state, and asks nothing
//   onBackup(advice | null)   whether the last file made or restored here still holds everything stored here
// and, with backup: 'first' (I161-I166), setUpBackup(): a request on a contract with private state goes to the wallet only once a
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
import { exportBackup, importBackup, requestKey, fromVault, keyring, newBackupKey, openBox, type BackupKey, type Keys, type Writer, type AnchorReader, type ExportResult, type GuardLike, type ImportChoice, type ImportContext, type ImportReport, type ImportRow } from '../portable/index.ts';
import { lockKeyOf, wasNotSent, type EntryInfo, type JournalEntry, type JournalStore } from '../src/browser.ts';
import { encode } from '../src/core/codec.ts';
import { otherScope } from '../src/core/decide.ts';
import { sameRequest, type Request } from '../src/core/request.ts';
import { OPAQUE, ABSENT, type LockManagerLike, type Vault } from '../vault/index.ts';
import { adviceForFailure, backupAdvice, BackupFirstError, codeOfCause, NOTE, SAY, type Advice, type AdviceCode, type AdviceContext } from './advice.ts';
import type { AutoFile, AutoState } from './autofile.ts';
import { drawCode, groupOf, labelOf, readCode } from './code.ts';
import { choicesFor, hashesOf, isKey, lacks as lacksOf, standOf, type Fate, type Side, type SidesDeps, type Values } from './sides.ts';
import { asked, hashOf, StoreError, storeFile, storeId, tryText, type BackupStore, type KeptKey, type KeyStore, type StoreFile, type StoreState } from './place.ts';

/** ok: save `file` and show `code` to the person; `advice` says so. ok: false: no file, `advice` is what to do. */
export type BackupResult =
  | { ok: true; file: File; /** The recovery code of the files this device makes for this wallet account. For the screen only: do not log it or send it anywhere. */ code: string; advice: Advice }
  | { ok: false; advice: Advice; error?: unknown };
/** ok: this device now holds everything the file holds, or something later of the same history. `report`: portable's rows, for a log (state hashes, no states, no code). */
export interface RestoreResult { ok: boolean; advice: Advice; report?: ImportReport; error?: unknown }

/** What the vault keeps for this file (Vault.record 'backup'): one record per wallet account, as everything in the vault. */
interface Kept {
  /** 2: backup: 'first' has looked at what a version before it left here (I166). */
  v: 1 | 2;
  /** The recovery code of this device's files for this account. */
  code?: string;
  /** The last file handed out or restored here: per key the state hashes it holds or leads to, and `#<the last generation it covers>`. */
  holds?: Record<string, string[]>;
  /** The same, of a file only (the envelope in the store counts for `holds` too, until it is deleted). */
  file?: Record<string, string[]>;
  /** The same, of the file that is written by itself (I90). */
  auto?: Record<string, string[]>;
  /** State hashes the calls lead to that a restore brought along and journaled here: this device settled them itself. Of one without private state (I200) the key of its row. */
  took?: string[];
  /** I271: ids of requests that hold() stopped, although a file that has them may be out (the store took it, and its answer was lost): a restore of that file here does not bring them back. */
  stopped?: string[];
  /** Set right before a restore writes; still there when no restore runs: it was cut off. The code goes with it, so that the device does not draw another one after such a cut; keys: what it was about to write. */
  restoring?: { code: string; keys: string[] };
  /** I161: where the backups go. window, store: written by themselves; hand: files the person saves. */
  place?: 'store' | 'window' | 'hand';
  /** The person gave a part of the code back, or came with it. 'later': this device had its backup before anybody asked (I166). */
  confirmed?: true | 'later';
  /** continueWithout(): since when (ISO). */
  without?: string;
  /** I245: in the place of this code was an envelope of the network before (the same name, made anew): it stays there, and the envelopes of this network are beside it. */
  beside?: { code: string; net: string };
  /** I163: this device's name inside the envelopes, the number of the last one it made, and what it put into the store or took over from there, the last one first: "<hash> <its own number, 0 for one it took over>". */
  device?: string; n?: number; sent?: string[]; /** Which of them `auto` tells about. */ of?: string;
  /** Something of this device is in the store: another device could go on from it. Not said of a first write whose answer never came (docs/LIMITS.md). (Not written down by a version before this: isThere().) */
  there?: boolean;
  /** This device's backups go somewhere else since, and what is in the store says so (Writer.left). */
  left?: true;
  /** The devices this one took over from, each with the number of its last envelope then. Numbers of one device only are compared. */
  past?: Record<string, number>;
  /**
   * I163: another device goes on with this data (its envelope was in the store: 'device', or in the file of this device: 'file'), or what this device had in the
   * store is not there any more, and nobody can say whether another one went on with it ('gone'). Kept here, not in the page: the envelope that showed it can be gone at the next look. Only a press ends it: takeOver(), a restore, setUpBackup(), continueWithout().
   */
  other?: 'device' | 'file' | 'gone';
  /** I273: what is here came from a backup that need not hold everything its device did: when that one was made. The first new request is held once with that sentence; the press after it is the person's word. */
  gap?: string;
  /** I169: the ids of the requests that are open in the envelope there. */
  open?: string[];
  /** Requests that are in the envelope there as they will stand in the journal in a moment (hold()), by entry id: another tab's envelope has them as well. How they will stand is in a record of its own (Going): the bytes of a transaction are in it, and this one is read all the time. */
  going?: string[];
}
/** vault.record('going'): of the requests in Kept.going, by entry id, what differs from the journal. */
type Going = Record<string, Partial<JournalEntry>>;
/** How many entries `sent` has. */
const SENT = 16;
const hashIn = (x: string) => x.split(' ')[0], numberIn = (x: string) => Number(x.split(' ')[1] ?? 0);
/** What is stored here: by key, the hash, the generation and the contract (lower case). */
type Now = Map<string, { hash: string; n: number; at: string }>;
type Held = Record<string, string[]>;
/** ok: show `code` as after makeBackup(); from now on the file is written whenever what is stored changes. */
export type KeepResult = { ok: true; code: string; advice: Advice } | { ok: false; advice: Advice; error?: unknown };
type Say = { code: AdviceCode; what?: keyof typeof SAY; notes?: (keyof typeof NOTE)[]; /** {n}, {nth} and {when} (ISO) of a text. */ n?: number; nth?: number; when?: string };

/** What setUpBackup() used. store: the app's own; window: a file the browser writes again by itself; share: the phone's share sheet; file: `file` is to be saved by the app. */
export type BackupPlace = 'store' | 'window' | 'share' | 'file';
/**
 * ok: show `code` until the person says it is written down, then hide it and ask codeQuestion(); confirmed: it was asked before.
 * file: to be saved (how: 'file'), or a copy of what was shared. None: nothing is stored on this device yet.
 */
export type SetUpResult = { ok: true; how: BackupPlace; code: string; confirmed: boolean; file?: File; advice: Advice } | { ok: false; advice: Advice; error?: unknown };
/** What the app's backup screen can do. With showCode and ask, setUpBackup() goes through to the end by itself. */
export interface BackupScreen {
  /** Show the code with this sentence until the person presses "I wrote it down", hide it, and only then resolve. */
  showCode?: (code: string, text: string) => Promise<unknown>;
  /** Ask this question; what the person typed, or null when they closed it. */
  ask?: (question: string) => Promise<string | null>;
  /** Download this file. */
  saveFile?: (file: File) => unknown;
}
/** code: only after three wrong answers: show it once more. */
export type ConfirmResult = { ok: true; advice: Advice } | { ok: false; advice: Advice; code?: string };
/**
 * A request waits for the backup: `advice` says why. Open the app's backup screen; its button calls setUpBackup(), which does what is missing.
 * cancel: only while a request waits for the file that holds it to be saved (I205): the person does not want it after all. Saving the file sends it.
 */
export interface BackupNeed { advice: Advice; cancel?: () => void }
/** For the app's own numbers, sent nowhere: held: a request was stopped for the backup (the how-manieth in this page); opened: the code was confirmed; without: the person went on without one. */
export interface BackupGateEvent { kind: 'backup-gate'; step: 'held' | 'opened' | 'without'; held: number }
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
  vault: Vault; journal: JournalStore; locks: LockManagerLike;
  guard: Omit<GuardLike, 'pending'> & { pending(): Promise<{ entries: ReadonlyArray<EntryInfo>; unreadable: ReadonlyArray<{ key: string }> }> };
  /** The journal of deployments (start/deploy.ts, I64): recorded(), null when this device has none; journal(), made if it has to be. */
  deploys: { recorded(): Promise<JournalStore | null>; journal(): JournalStore | null; reconcile(): Promise<ReadonlyArray<{ entry?: { id: string }; outcome: string }>> };
  /** Where the network is read (portable's anchor). */
  anchor: { indexerUri: string } | { anchor: AnchorReader };
  ctx: AdviceContext;
  /** Acknowledges the refused calls that landed on these slots (I35): the result of this restore tells the person. */
  tell: (slots: string[]) => Promise<void>;
  /** This device and the backup each went on with a record the start path keeps (a payment, steps). true: the one here has nothing the other lacks but what never went out: that one is taken. */
  yields: (at: { contractAddress: string; privateStateId: string }, here: unknown, there: unknown) => Promise<boolean>;
  /** I244, I271 (start/sides.ts). */
  aside: SidesDeps['aside']; counts: SidesDeps['counts']; /** What became of a request that was under way when a backup was made. Throws when the chain cannot be read. */ fate: (e: JournalEntry) => Promise<Fate>;
  /** Contracts (lower-case addresses) this page asked for and found no state of. */
  missing: ReadonlySet<string>;
  onBackup?: (advice: Advice | null) => void;
  /** I90-I93: the file that is written by itself, once the person switched it on. */
  auto?: AutoFile; fileMs?: number;
  /** backup: 'first'. Without it nothing here holds up a request. */
  first?: boolean;
  /** I248: every request waits for its envelope where the page writes it by itself (a store, a chosen file). true: also where its person saves a file by hand. false: only the first ones of a contract, as before 0.2.0. */
  strict?: boolean; /** ./node: nobody presses a button here. */ program?: boolean;
  store?: BackupStore; keys: KeyStore; share?: ShareSheet; /** Instead of one drawn here (StartEnvironment.code). */ code?: string;
  onNeeded?: (need: BackupNeed) => void; onGate?: (e: BackupGateEvent) => void;
  /** How long a request waits for an envelope that is not the first one of its contract, and when a store that failed is tried again. */
  laterMs?: number; retryMs?: number; /** How long nothing happens before the envelope is written once more only to leave a told request out (I169). */ tidyMs?: number; /** How long a request waits for its person to save the file that holds it (I205). */ handMs?: number; /** How long a request waits for its person to allow the backup file (I255). */ askMs?: number;
}

/** vault.record('fresh'): the first states joinAsNew() made here, by key, and (was) the one a restore put aside for the backup's. */
type Fresh = { v: 1; made: Record<string, { address: string; hash: string; was?: unknown }> };

const HEAD = '"call-guard-backup"';
const MAX_BYTES = 256 * 1024 * 1024;
/** The file as text; null: not a backup file (told from its first bytes, so a film picked by mistake is not read), or it cannot be read. */
async function contentOf(file: unknown): Promise<string | null> {
  try {
    if (typeof file === 'string') return file.slice(0, 300).includes(HEAD) ? file.replace(/^\uFEFF/, '') : null;
    const f = file as Blob;
    if (typeof f?.text !== 'function' || f.size > MAX_BYTES || !(await f.slice(0, 300).text()).includes(HEAD)) return null;
    return await f.text();
  } catch { return null; }
}
const fileName = (name: string, label: string, d: Date) => { const p = (n: number) => String(n).padStart(2, '0'); return `${name}-${label}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.cgbackup`; };
const holdsOf = (rows: ImportRow[]): Held => ({ ...Object.fromEntries(rows.flatMap((r) => r.leadsTo ?? []).map((h) => [h.key, h.hashes])), ...Object.fromEntries(rows.filter((r) => r.key && r.backup).map((r) => [r.key!, [r.backup!.stateHash, ...(r.carriedHash ? [r.carriedHash] : [])]])) });

/**
 * One recommendation for a whole import, the worst row first. The states decide; a signing key that was not replaced is
 * told beside it. took: whether this device settled a call itself that an earlier restore brought here (its next-state hash).
 * fate: what the chain says of one that was under way when the backup was made (start/sides.ts).
 * mark: what becomes of the "restore is running" mark (Kept.restoring): 'none' the restore came to its end;
 * 'stays' a part of the backup is on the device and the rest is not; 'before' this file did nothing, so an earlier restore
 * that was cut off is still cut off.
 */
export function sayOfReport(report: ImportReport, took: (hash: string) => boolean = () => false, fate: (hash: string) => Fate = () => 'open'): Say & { ok: boolean; mark: 'none' | 'stays' | 'before' } {
  let notes: (keyof typeof NOTE)[] = [];
  const no = (code: AdviceCode, what?: keyof typeof SAY, mark: 'none' | 'stays' | 'before' = 'before') => ({ ok: false, mark, code, ...(what ? { what } : {}), ...(notes.length ? { notes } : {}) });
  const whole = report.rows.find((r) => r.key === undefined);
  if (whole) {
    switch (whole.why) {
      case 'password': return no('backup-code-other'); case 'newer': return no('app-outdated', 'newerFile');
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
    ...(rows.some((r) => isKey(r) && (r.verdict === 'diverged' || r.verdict === 'unknown')) ? ['otherKey' as const] : []),
  ];
  if (brought) notes = ['restRestored', ...about.filter((n) => n !== 'otherKey')];
  const busy = judged.filter((r) => r.verdict === 'busy').map((r) => r.why);
  if (busy.includes('other-network')) return no('store-other-network');
  if (busy.includes('entry-unreadable')) return no('unreadable');
  if (busy.includes('era') || busy.includes('no-point') || busy.includes('no-deploys')) return no('app-config');
  if (busy.includes('tell-first')) return no('refused-landed', 'refusedLandedFirst');
  if (busy.length) return no('previous-call-open', 'restoreWaits');
  const stands = judged.map((r) => standOf(report, r, took, fate));
  if (stands.includes('apart')) return no('backup-parted', undefined, 'none');
  if (stands.includes('waits')) return no('backup-older', 'olderCall', 'none'); // nobody can say yet which of the two is newer
  const code = judged.some((r) => r.verdict === 'fresh' || r.verdict === 'newer' || r.verdict === 'carried') ? 'restored' : judged.some((r) => r.verdict === 'older') ? 'backup-older' : 'backup-same';
  return { ok: true, mark: 'none', code, notes: about };
}

export function createBackups(d: BackupDeps) {
  const { vault, locks, ctx } = d;
  const port = fromVault(vault);
  // Calls hold it shared for as long as they run; a restore takes it alone, or not at all. So no call is built on a state
  // that is being replaced, in any tab. (Outside it, portable still compares before it writes.)
  const LOCK = `call-guard-start:${d.name}:backup`;
  const read = () => vault.record<Kept>('backup');
  const keep = (fn: (k: Kept) => Kept | undefined) => vault.record<Kept>('backup', (k) => fn(k ?? { v: d.first ? 2 : 1 }));
  const without = <K extends keyof Kept>(k: Kept, ...names: K[]): Kept => { const x = { ...k }; for (const n of names) delete x[n]; return x; };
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

  // ---- I163, I164: the store, as the file that is written by itself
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
  const SAYS = { device: { code: 'changed-elsewhere', what: 'otherDevice' }, file: { code: 'changed-elsewhere', what: 'otherDeviceFile' }, gone: { code: 'backup-first', what: 'storeLost' } } as const;
  /** Why nothing is sent from here since another device goes on, or may. */
  const elsewhere = (k: Kept): Say | null => (k.other ? SAYS[k.other] : null);
  const isThere = (k: Kept | null | undefined) => k?.there ?? (k?.place === 'store' && !!k.sent?.some((x) => !x.includes(' '))); // (a version before this one wrote no numbers)
  const stock: StoreFile | undefined = d.store && storeFile({
    store: d.store, ms: FILE_MS,
    id: async () => { const code = (await read())?.code; return code ? placeOf(code) : null; },
    sent: async () => ((await read())?.sent ?? []).map(hashIn), known: async () => (await read())?.of,
    there: async (now) => isThere(now === undefined ? await read() : await keep((k) => ({ ...k, there: now }))),
    sending: async (h, n) => { await keep((k) => ({ ...k, sent: [`${h} ${n}`, ...(k.sent ?? []).filter((x) => hashIn(x) !== h)].slice(0, SENT) })); },
    late: () => void recheck(),
    async whose(text) {
      const k = await read(); if (!k?.code) return 'other';
      try {
        const { payload } = await openBox(text, k.code, await ring(k.code)), w = payload.writer; if (await movedFrom(k.code, payload.network)) return 'moved';
        if (!w || w.place !== await placeOf(k.code)) return 'old';
        // the same name and not among what was sent from here: so old that it dropped out of that list, or a copy of this browser profile (or a later state of it) wrote it
        if (w.device === k.device) { const own = (k.sent ?? []).map(numberIn).filter((n) => n > 0); return (k.sent ?? []).length >= SENT && own.length > 0 && w.n < Math.min(...own) ? 'old' : 'other'; }
        return w.n <= (k.past?.[w.device] ?? 0) ? 'old' : 'other';
      } catch (e) {
        if ((e as Error)?.name !== 'Unreadable') throw e;
        try { const o = JSON.parse(text) as { format?: unknown; v?: unknown }; if (o?.format === 'call-guard-backup' && o.v !== 2) return 'other'; } catch { /* no JSON */ } // a later version's
        return 'old';
      }
    },
  });
  type Target = AutoFile | StoreFile;
  const target = (k: Kept | null | undefined): Target | undefined => (k?.place === 'store' && stock ? stock : k?.place === 'hand' && d.first ? undefined : d.auto);
  /** Kept when it is said for the first time, and void when a press decided it while the store was asked. */
  const verdict = (s: StoreState) => keep((k) => {
    if (s === 'other') return k.other === 'device' || (k.sent ?? []).some((x) => hashIn(x) === stock!.found()) ? undefined : { ...k, other: 'device' };
    if (s === 'gone') return k.other || !isThere(k) ? undefined : { ...k, other: 'gone' };
    return k.other === 'gone' && isThere(k) ? without(k, 'other') : undefined; // its own envelope is there after all
  });
  /**
   * One at a time in all tabs, at each place by itself: a store that says nothing is waited for by whatever asks it, never by a request whose envelope goes into a file (I270).
   */
  type Where = 'store' | 'file';
  const alone = <T>(fn: () => Promise<T>, at: Where = 'store'): Promise<T> => locks.request(`${LOCK}:${at === 'store' ? 'store' : 'auto'}`, { mode: 'exclusive' }, fn);
  /** What the store has now. "Nothing there" is believed only while nobody here writes: a first envelope may be on its way. */
  async function askStore(): Promise<StoreState> {
    const ask = async () => { stock!.again(); return stock!.state(); }, s = await ask();
    if (s === 'gone') return alone(async () => { const now = await ask(); await verdict(now); return now; });
    await verdict(s); return s;
  }
  /** Is there a reason to ask it: another device can have gone on with what this one put there, also when its backups go somewhere else since. */
  const asks = (k: Kept | null | undefined) => !!stock && !!k?.code && (k.place === 'store' || isThere(k));
  const stateOf = async (f: Target): Promise<AutoState> => {
    const k = await read(); if (k?.other === 'device' || k?.other === 'file') return 'other';
    if (f === stock) {
      let s = k?.other ? 'gone' as const : await stock.state(); if (s === 'gone') s = await askStore(); else await verdict(s);
      if ((s === 'gone' || s === 'other') && !(await read())?.other) s = await askStore(); // a press decided it meanwhile
      return s === 'gone' ? 'other' : s;
    }
    const s = await (f as AutoFile).state(); if (s !== 'other' || !d.first || k?.place !== 'window' || !k.code) return s;
    // whose is it? With this account's code: another device that goes on with this very data. Else it is only a file that is not this device's
    const text = await d.auto?.text?.().catch(() => null); if (!text) return s;
    const w = await openBox(text, k.code, await ring(k.code)).then((o) => o.payload.writer, () => undefined);
    if (w && w.device !== k.device) await keep((c) => (c.place === 'window' && !c.other ? { ...c, other: 'file' } : undefined));
    return s;
  };
  /** An answer came for a write that was given up, or may come: it can stand in the place of a later envelope, or of one that was deleted. */
  async function recheck(): Promise<void> {
    if (stopped) return;
    const over = (k: Kept | null) => k?.place !== 'store' && !isThere(k); // deleted, or the person went on without the store
    if (stock!.drop && over(await read().catch(() => null))) { await alone(async () => { if (over(await read()) && await stock!.drop!() === true) await keep((k) => ({ ...k, there: false })); }).catch(() => {}); return; }
    stock!.again(); look();
  }
  /**
   * I198: this device's backups go somewhere else from now on, and it goes on: what is in the store says that it stays behind, or another device would take it for the newest.
   * Not reached: tried again at the next look.
   */
  const leave = (): Promise<void> => alone(async () => {
    const k = await read(); if (!asks(k) || k!.place === 'store' || k!.left || k!.other) return;
    const b = await build(true, true); if (!b.ok) return;
    const put = await stock!.write(b.text, b.n); if (put === true) await keep((c) => (c.place === 'store' || !isThere(c) ? undefined : { ...c, left: true })); else if (put) await verdict(put);
  }).catch(() => {});
  /** Which envelope in the store this page has told of that its device does not write it any more. */
  let toldLeft = '';
  /** What this page has told: only after it does a press go on from this device's data although another device may have gone on with it. */
  let warned: Kept['other'];
  /** I273: the gap this page has told of, and the one a press answered: it began after the person was told, so it was not one of two at once. */
  let toldGap: string | undefined, answered: string | undefined;
  /** For such a press: the first one only says what it means. null: go on. lost: the backup of the other device is not in the store any more. */
  const warn = (k: Kept | null | undefined, lost = false): Say | null => {
    const is = k?.other; if (!is || warned === is) return null;
    warned = is; return is === 'gone' ? SAYS.gone : { code: 'changed-elsewhere', what: lost ? 'otherLost' : 'apart' };
  };
  /** The person knows, and goes on from what this device has. */
  const decided = (k: Kept): Kept => { if (!k.other) return k; warned = undefined; return { ...without(k, 'other', 'auto'), there: false }; };

  let cutNow: NonNullable<Kept['restoring']> | null = null, restoringHere = false;
  /** A restore was cut off before its end (a mark, and nobody is restoring). */
  async function cut(): Promise<boolean> {
    try { const mark = (await read())?.restoring; cutNow = mark && await locks.request(LOCK, { mode: 'shared', ifAvailable: true }, async (lock) => !!lock) ? mark : null; } catch { cutNow = null; }
    return cutNow !== null;
  }

  /** Every private state and signing key stored here, by key, with its hash. Removed ones are not there. */
  async function stored(halt = () => false): Promise<Now> {
    const out: Now = new Map();
    const go = () => { if (halt()) throw new Error('call-guard: stopped'); };
    for (const e of (await vault.list()).entries) { go(); const m = await vault.meta(e.contractAddress, e.privateStateId); if (m && m.stateHash !== ABSENT) out.set(e.key, { hash: m.stateHash, n: m.generation, at: e.contractAddress.toLowerCase() }); }
    for (const a of await vault.listSigningKeys()) { go(); const m = await vault.signingKeyMeta(a).catch(() => null); /* damaged: no file can hold it, makeBackup() says so */ if (m && m.stateHash !== ABSENT) out.set(`signing-key:${a}`, { hash: m.stateHash, n: m.generation, at: a.toLowerCase() }); }
    return out;
  }
  /** The file covers generation n of this key. Not written down for a file that was restored here, or by an older version: the hash has to do. */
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
    const deploys = await d.deploys.recorded(), going: Going = Object.fromEntries((k.going ?? []).map((id) => [id, { phase: 'submitting' }])), now = new Set((await Promise.all([ahead(d.journal, going).list(), ...(deploys ? [ahead(deploys, going).list()] : [])])).flatMap((l) => l.entries).filter((e) => e.phase === 'submitting' || e.phase === 'submitted').map((e) => e.id));
    return k.open.some((id) => !now.has(id));
  };
  function look(): void {
    if ((!d.onBackup && !d.auto && !stock) || stopped) return;
    wrote = false;
    if (looking) { again = true; return; }
    looking = true;
    void (async () => {
      do {
        again = false;
        try {
          const now = await stored(() => stopped); // a page that was stopped reads no more: Level has one key cache for all, and would draw its keys over and over beside the next session
          let k = await read(); const isCut = await cut(), f = target(k), store = f !== undefined && f === stock, first = store ? RETRY_MS : FILE_MS;
          const auto: AutoState | 'stuck' = isCut ? 'off' : k?.other && (k.other !== 'gone' || !store) ? 'other' : !f ? 'off' : await within(stateOf(f), () => 'stuck' as const).catch(() => 'stuck' as const).then((s) => (s !== 'stuck' ? s : k?.other ? 'other' : !k?.auto && !store ? 'off' : s));
          k = await read(); // (with what the store has just said)
          // switched on: that file is the one that counts, also when another one was made by hand since
          if (!isCut && asks(k) && k!.place !== 'store' && !k!.left && !k!.other) void leave();
          const holds = auto === 'off' ? k?.holds : auto === 'empty' ? undefined : k?.auto;
          const any = now.size > 0 || (auto !== 'off' && await waiting()); // (a request without private state is all there may be: I200)
          let code: AdviceCode | null = isCut ? 'restore-unfinished' : !any ? null : !holds ? 'backup-missing' : holdsAll(holds, now) && (auto === 'off' || await holdsCalls(holds, now)) ? null : 'backup-stale';
          const tidy = code === null && (auto === 'on' || auto === 'stuck') && await leftover(k); due = tidy ? due || Date.now() + (d.tidyMs ?? 1_000) : 0;
          if ((auto === 'on' || auto === 'empty') && (code !== null || (tidy && Date.now() >= due)) && !wrote) {
            wrote = true; const w = writeAuto();
            const r = await within(w, () => 'stuck' as const); // a folder that went away may never answer: then it is said, and looked at again when it does
            if (r === 'stuck') void w.then((b) => { if (b?.ok) look(); }); else if (r?.ok) { again = true; continue; } // looked at once more
          }
          if (auto === 'paused' || auto === 'other') code = k?.other || store ? 'changed-elsewhere' : auto === 'paused' ? 'auto-backup-paused' : 'auto-backup-other';
          // a write that failed, or one of another tab that is still on its way: looked at again by itself, less and less often
          const soon = due - Date.now(); clearTimeout(later); if (tidy && !wrote && soon > 0) later = setTimeout(look, soon); // not in the way of a press that comes at once: its envelope is without it anyway
          else if ((auto === 'on' || auto === 'empty' || auto === 'stuck') && (code !== null || tidy) && !stopped) { later = setTimeout(() => { stock?.again(); look(); }, wait = Math.max(wait, first)); wait = Math.min(wait * 2, 300_000); } else wait = 0;
          (later as any)?.unref?.();
          const mayGo = code === 'backup-missing' || code === 'backup-stale' ? await cleared() : false, bare = await vault.uncopied(), s = notice(code, k, holds, now, auto !== 'off', bare?.error);
          if (bare && !wait && !(tidy && soon > 0) && !stopped) { clearTimeout(later); later = setTimeout(look, first); (later as any)?.unref?.(); } // I208: until every value has its second copy
          const sig = s === null ? '' : `${s.code} ${s.what ?? ''} ${[...now].map(([key, x]) => `${key} ${x.hash}`).join(' ')}`;
          if (sig !== told && !stopped) { told = sig; try { if (d.onBackup && s?.what === 'storeLost') warned = 'gone'; d.onBackup?.(s === null ? null : say(mayGo ? { ...s, notes: [...(s.notes ?? []), 'mayBeCleared'] } : s)); } catch { /* an app handler must not stop this */ } }
        } catch { /* the store cannot be read now: looked at again after the next call */ }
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
    if (code === null) return d.first && k?.confirmed === 'later' && now.size ? { code: 'backup-code-unconfirmed' } : null;
    if ((code === 'backup-stale' || code === 'backup-missing') && itself && (d.first || k?.place === 'store')) return { code: k?.place === 'store' && stock?.unfit() ? 'app-config' : 'backup-behind' };
    if (code === 'backup-stale' && d.first && holds) { const n = since(holds, now); return { code, ...(n === undefined ? {} : { notes: ['changedSince' as const], n }) }; }
    return { code };
  }
  /** A promise of the file system or a store, for FILE_MS at most. */
  const within = <T, E>(p: Promise<T>, late: () => E, ms = FILE_MS): Promise<T | E> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<E>((r) => { t = setTimeout(() => r(late()), ms); })]).finally(() => clearTimeout(t)); };
  /** I200: a request without private state that is with the wallet or the chain, or landed and nobody was told of it. */
  const waits = (e: JournalEntry) => !otherScope(e, vault.scope) && e.privateStateId === '' && (e.phase === 'submitting' || e.phase === 'submitted');
  const waiting = async () => (await d.journal.list()).entries.some(waits);
  /** I91: every request that is with the wallet or the chain now is in the file too (its state after it is among the hashes; I200: one without private state by its own name). */
  const holdsCalls = async (holds: Held, now: Now): Promise<boolean> => (await d.journal.list()).entries.every((e) => (waits(e) ? Object.hasOwn(holds, requestKey(e.id)) : otherScope(e, vault.scope) || e.privateStateId === '' || e.landed !== undefined || (e.phase !== 'submitting' && e.phase !== 'submitted')
    || !e.nextHash || (!!holds[lockKeyOf(e.key)]?.includes(e.nextHash) && covers(holds, lockKeyOf(e.key), (now.get(lockKeyOf(e.key))?.n ?? -1) + 1))))
    && ((await (await d.deploys.recorded())?.list())?.entries ?? []).every((e) => otherScope(e, vault.scope) || e.landed !== undefined || (e.phase !== 'submitting' && e.phase !== 'submitted') || Object.hasOwn(holds, `signing-key:${e.contractAddress.toLowerCase()}`));
  /** The browser said it did not promise to keep this site's data (navigator.storage.persisted()). Unknown: not said. */
  const cleared = async (): Promise<boolean> => { try { return await (globalThis as any).navigator?.storage?.persisted?.() === false; } catch { return false; } };

  // ---- I90-I93: the file that is written by itself. One write at a time in all tabs; whoever asks during one gets the next one.
  const lines: Record<Where, { writing: Promise<unknown>; next: Promise<Built | null> | null }> = { store: { writing: Promise.resolve(), next: null }, file: { writing: Promise.resolve(), next: null } };
  const whereOf = (k: Kept | null | undefined): Where => (stock && target(k) === stock ? 'store' : 'file');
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
          const b = await build(true); if (!b.ok) return b;
          // never less than the file holds now
          const k = await read(), f = target(k); if (!f || (b.left && Object.keys(k?.auto ?? {}).some((x) => !x.startsWith(requestKey('')) && !Object.hasOwn(b.holds, x)))) return null;
          const hash = await hashOf(b.text), put = f === stock ? await stock.write(b.text, b.n) : await (f as AutoFile).write(b.text);
          if (put !== true) { if (put) await verdict(put); else if (f !== stock) await stateOf(f); return null; } // (what was found, noted now: the store may not answer the next time)
          const ids = Object.keys(b.going); if (ids.length || k?.going?.length) await vault.record<Going>('going', () => b.going);
          await keep((c) => (c.code === b.code && c.place === k?.place ? { ...without(c, ...(f === stock ? ['left' as const] : []), ...(c.other === 'gone' ? ['other' as const] : []), ...(c.confirmed && c.place ? ['without' as const] : [])), holds: b.holds, auto: b.holds, open: b.open, going: ids, of: hash } : undefined));
          behind.clear(); plainBehind.clear(); // (I248: and "without" was for as long as the place took nothing; with no place chosen it stays, or the next request asks the wallet and is stopped)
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
    if ((!d.auto && !stock) || cutNow) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    /** true: it is in there, or nothing has to be. */
    const write = async (): Promise<boolean> => {
      const k = await read(), f = target(k), now = await stored(); if (!f || (d.first && (behind.size || plainBehind.size || k?.without))) return true; // hold() waited for it already
      if (d.first && k?.auto && holdsAll(k.auto, now) && await holdsCalls(k.auto, now) && !(await d.journal.list()).entries.some((e) => e.phase === 'submitting' && e.passedRefused?.length)) return true; // hold() wrote it a moment ago
      const s = await stateOf(f); return (s === 'on' || s === 'empty') && !!(await writeAuto())?.ok;
    };
    const there = await Promise.race([write().catch(() => false), new Promise<false>((r) => { t = setTimeout(() => r(false), ms); })]);
    clearTimeout(t); if (there || !d.first) return;
    // it goes now, and its envelope is not there: the result of its press says so, whatever took it out again since hold()
    const k = await read().catch(() => null), now = await stored().catch(() => null);
    if (k?.place && now) for (const e of (await d.journal.list().catch(() => null))?.entries ?? []) if (!otherScope(e, vault.scope) && e.phase === 'submitting') { if (e.privateStateId === '') { if (!Object.hasOwn(k.auto ?? {}, requestKey(e.id))) plainBehind.set(e.id, e); } else if (!k.auto?.[lockKeyOf(e.key)]?.includes(e.nextHash!)) behind.add(lockKeyOf(e.key)); }
  }
  const noFile = (error: unknown): Extract<KeepResult, { ok: false }> => ({ ok: false, advice: (error as Error)?.name === 'SecurityError' ? say({ code: 'auto-backup-off', what: 'pressAgain' }) : failed(error), error });
  /** From a press only: the browser opens the file window and asks for the permission in the seconds after one. first: from setUpBackup(), also before anything is stored. */
  async function intoWindow(first: boolean): Promise<KeepResult> {
    const no = (code: AdviceCode, what?: keyof typeof SAY): KeepResult => ({ ok: false, advice: say({ code, ...(what ? { what } : {}) }) });
    if (!d.auto?.able) return no('auto-backup-unavailable');
    const twice = warn(await known(1_000)); if (twice) return { ok: false, advice: say(twice) }; // (not longer: the browser opens the file window only right after the press)
    const any = (await stored()).size > 0; if (!any && !first) return no('state-missing', 'nothingToBackUp');
    // its four characters go with the code, as in every file name; a code not kept yet is made now, and build() takes it over
    const k = await read(), code = first ? await ownCode() : k?.code ?? k?.restoring?.code;
    const s = await d.auto.choose(fileName(d.name, code ? `auto-${await labelOf(code)}` : 'auto', new Date()));
    if (s === null || s === 'off') return first ? no('backup-first', 'noFileChosen') : no('auto-backup-off');
    if (s === 'paused' || s === 'other') return no(s === 'other' ? 'auto-backup-other' : 'auto-backup-paused');
    const from = await keep((c) => { const k = decided(c); return { ...(s === 'empty' || k.place === 'store' ? without(k, 'auto', 'without') : without(k, 'without')), place: 'window' }; }); // another file: nothing is known to be in it
    /** I256: it took nothing of this device: let go, so that the next press asks for another one. In one step with the look: a write that is only late may come in, and then the file is good. A file that holds an earlier envelope of this device stays chosen. lost: it was written, and is not there. */
    const broken = async (error: unknown, lost = false): Promise<KeepResult> => {
      let gone = false, came = false; await keep((c) => { gone = c.place !== 'window' || lost || !c.auto; came = !gone && (!from?.auto || c.of !== from.of); return gone && c.place === 'window' ? { ...without(c, 'place', 'auto'), ...(k?.place && k.place !== 'window' ? { place: k.place } : {}) } : undefined; });
      if (came) return { ok: true, code: code!, advice: say({ code: 'auto-backup-on' }) };
      if (gone) await d.auto!.off(); return { ok: false, advice: say({ code: 'backup-failed' }), error };
    };
    const late = new Error('the file was not written');
    if (!any) { // nothing to write yet: tried with a text that is no backup
      const e = s === 'empty' && d.auto.tries ? await within(alone(() => d.auto!.tries!(tryText()), 'file').then(() => undefined, (x: unknown) => x), () => late) : undefined;
      return e === undefined ? { ok: true, code: code!, advice: say({ code: 'auto-backup-on' }) } : broken(e);
    }
    const b = await within(writeAuto(), () => null); if (stock) await within(leave(), () => null, LATER_MS);
    if (b && !b.ok) return b; const is = b ? await within(d.auto.state(), () => 'on' as const) : undefined; // read back
    return b && is === 'on' ? { ok: true, code: b.code, advice: say({ code: 'auto-backup-on' }) } : b ? broken(new Error(`the file does not hold what was written to it (${is})`), true) : broken(whyNot ?? late);
  }
  async function keepBackup(): Promise<KeepResult> { try { return await intoWindow(false); } catch (error) { return noFile(error); } finally { told = '\0'; look(); } }
  async function stopKeeping(): Promise<Advice> {
    const stored = target(await read().catch(() => null)) === stock && stock !== undefined;
    try { if (!stored) await d.auto?.off(); await keep((k) => without(k, 'auto', 'place')); if (stored) await within(leave(), () => null, LATER_MS); } catch { return say({ code: 'backup-failed', what: 'stillOn' }); } finally { told = '\0'; look(); }
    return say({ code: 'auto-backup-off', ...(stored ? { what: 'storeOff' as const } : {}) });
  }

  // ---- I161, I162: the backup first
  /** The code of this account: drawn here when there is none, also before anything is stored. */
  async function ownCode(): Promise<string> {
    const k = await read(), had = k?.code ?? k?.restoring?.code, drawn = had ?? (d.code ?? await drawCode()), code = (await keep((c) => (c.code ? undefined : { ...c, code: drawn })))!.code!;
    void sealKey(code).catch(() => {}); // its key now, not in the first request's way
    return code;
  }
  /** What an older version left counts (I166): a file kept by itself, or one that holds something of everything here. Its person is asked for the code by the notice, and not stopped. */
  let adopted: Promise<void> | null = null;
  const adopt = () => (adopted ??= (async () => {
    const k = await read(); if (!d.first || !k || k.v !== 1) return;
    // (a file that does not answer is not "no file": looked at again at the next press)
    const auto = k.place || !d.auto ? 'off' : await within(d.auto.state(), () => null), now = await stored();
    if (auto === null) throw new Error('call-guard/start: the backup file does not answer');
    const had = k.place ?? (auto !== 'off' ? 'window' : k.holds && !lacks(k.holds, now) ? 'hand' : undefined);
    await keep((c) => (c.v === 1 ? { ...c, v: 2, ...(had && c.code ? { place: had, confirmed: c.confirmed ?? 'later' } : {}) } : undefined));
  })().catch(() => { adopted = null; }));
  /** Why no request may go now; null: nothing. deploy: its state is made in the press (or it has none), so a file by hand cannot hold it before: hold() waits for one (I205). */
  async function notReady(address: string | undefined, deploy: boolean): Promise<Say | null> {
    let k = await read(); if (k?.other === 'gone') k = await known(Math.min(LATER_MS, 500)); // (another device's may be there by now, or its own again)
    if (k?.other) { if (k.other === 'gone') warned = 'gone'; return elsewhere(k); } // before all else: nothing the person said about this device makes the other one stop
    if (k?.without) return null;
    if (d.first && k?.v === 1 && adopted === null && k.code) return { code: 'backup-first', what: 'notWritten' }; // adopt() could not look
    if (!k?.code || !k.place || (k.place === 'store' && !stock) || (k.place === 'window' && (!d.auto || await within(d.auto.state(), () => 'paused' as const).catch(() => 'paused' as const) === 'off'))) return { code: 'backup-first', ...(k?.place || k?.confirmed || k?.holds ? {} : { notes: ['usedElsewhere' as const] }) };
    if (!k.confirmed) return { code: 'backup-first', what: 'confirmFirst' };
    if (k.place !== 'hand' || deploy) return null;
    const now = await stored(); return lacks(k.holds, now, address) || (d.strict && k.holds && !holdsAll(k.holds, now)) ? { code: 'backup-first', what: 'fileFirst' } : null;
  }
  let held = 0;
  const tellGate = (step: BackupGateEvent['step']) => { if (step === 'held' || held || step === 'without') try { d.onGate?.({ kind: 'backup-gate', step, held }); } catch { /* an app handler must not stop this */ } if (step !== 'held') held = 0; };
  const stop = (s: Say, needs = true, cause?: unknown) => new BackupFirstError(say(s), needs, cause);
  /**
   * I161: at a press, before anything is built or the wallet asked. A request that is open there is never stopped here: this press may be
   * the one that settles it or sends it on, or hears that it landed (what it would send anew, hold() stops). Throws BackupFirstError.
   */
  async function gate(at: { address?: string; slot?: string; circuit?: string; deploy?: true; /** As for sure(). */ plain?: true; /** Whether it is open, for what is in neither journal (a payment). */ open?: () => Promise<boolean>; /** The same press came by before: it is not asked for the permission twice. */ again?: true }): Promise<void> {
    if (!d.first) return;
    await adopt();
    const why = await notReady(at.address, !!at.deploy || !!at.plain);
    // the permission of the file ends with the last tab of the site: this press may ask for it (a "no" does not stop the request here)
    if (!why && asks(await read())) askNow();
    if (!at.again && toldGap !== undefined) answered = toldGap; // I273
    if (!why) { if (!at.again && d.auto?.ask && (await read())?.place === 'window' && await within(d.auto.state(), () => 'off' as const).catch(() => 'off') === 'paused') await within(d.auto.ask().catch(() => {}), () => {}, d.askMs ?? 60_000); return; }
    const open = at.open ? await at.open() : at.deploy ? ((await (await d.deploys.recorded())?.list())?.entries ?? []).some((e) => !otherScope(e, vault.scope)) : (await d.guard.pending()).entries.some((e) => lockKeyOf(e.key) === at.slot && (e.landed === undefined || e.circuitId === at.circuit));
    if (!open) throw stop(why, why.what !== 'notWritten');
  }
  /** Why nothing could be written, for a request that does not go without it. */
  const notThere = async (k: Kept): Promise<BackupFirstError> => {
    if (k.place === 'store' && stock?.unfit()) return stop({ code: 'app-config' }, false, stock.unfit());
    const s = k.place === 'window' && d.auto ? await within(d.auto.state(), () => 'off' as const).catch(() => 'off' as const) : 'off';
    return s === 'paused' ? stop({ code: 'backup-first', what: 'fileFirstAllow' }) : s === 'other' ? stop({ code: 'backup-first', what: 'fileTaken' }) : stop({ code: 'backup-first', what: 'notWritten', notes: [d.program ? 'otherWayProgram' : 'otherWay'] }); // (I248: with the button that leads on when waiting does not help)
  };
  /** The store is asked whether another device went on, for ms at most; false: it did not answer. Throws when one did. asking: it was asked already, for this press. */
  async function askWhose(ms: number, asking = askStore()): Promise<boolean> {
    const s = await within(asking, () => null, ms).catch(() => null), k = await read(), why = k && elsewhere(k); if (why) { if (k.other === 'gone') warned = 'gone'; throw stop(why); }
    return s !== null;
  }
  /** What gate() asked the store for the press it let through: sure() waits for that answer, so that a slow store costs a press as little as it can. */
  let asking: { s: Promise<StoreState>; at: number } | undefined;
  const askNow = () => { asking = { s: askStore(), at: Date.now() }; asking.s.catch(() => {}); };
  /** A write that failed, and none that worked since. */
  let failing = false, /** What it threw. */ whyNot: unknown;
  /**
   * I161: right before something new is made and the person is asked for it (a state change, a deployment, a payment, a signing key): what would stop it for certain at its
   * hand-over stops it here, so that nobody proves and confirms for nothing. Throws BackupFirstError.
   */
  async function sure(at: { address?: string; deploy?: true; /** A request without private state (I200). */ plain?: true }): Promise<void> {
    if (!d.first) return;
    const why = await notReady(at.address, !!at.deploy || !!at.plain); if (why) throw stop(why, why.what !== 'notWritten');
    // I273: this device knows nothing of what was done after the backup it goes on from: the same request may have landed. The chain cannot tell: it does not say whose request changed
    // a contract, and one that was sent a minute before the device was lost is not on it yet. So the person is asked, once
    const gap = (await read())?.gap; if (gap !== undefined) { if (answered !== gap) { toldGap = gap; throw stop({ code: 'backup-gap', when: gap }, false); } await keep((k) => (k.gap === gap ? without(k, 'gap') : undefined)); }
    if (asks(await read()) && !(asking && Math.abs(Date.now() - asking.at) < LATER_MS)) askNow(); const asked = asking?.s; asking = undefined; // (an older answer is another press's)
    const k = (await read())!, now = await stored(), itself = !k.without && k.place !== 'hand', none = at.plain ? !k.auto : lacks(k.auto, now, at.address), must = itself && (d.strict !== false || !!at.deploy || none);
    if (asks(k) && !await askWhose(must && k.place === 'store' ? FILE_MS : Math.min(LATER_MS, 500), asked) && must && k.place === 'store') throw await notThere(k);
    if (!must) return;
    const shut = k.place === 'window' && ['paused', 'other'].includes(await within(d.auto!.state(), () => 'off' as const).catch(() => 'off' as const));
    // (nothing is stored yet: there is nothing to write before this request makes it)
    if (!shut && (!now.size || (!failing && !none) || await within(writeAuto(), () => null))) return;
    const said = await read(); throw said?.other ? stop(elsewhere(said)!) : await notThere(k);
  }
  /** Requests as they are journaled next, by entry id: the envelope that is written for one holds it (I161). */
  const going = new Map<string, JournalEntry>();
  /** The journal as it will be: exportBackup() reads get() and list(), nothing else. shared: what the envelope there has of other tabs' requests; used: what this one will have. */
  const ahead = (j: JournalStore, shared: Going = {}, used: Going = {}): JournalStore => {
    const as = <E extends JournalEntry | null>(e: E): E => {
      if (!e || (!going.has(e.id) && !shared[e.id])) return e;
      if (e.phase !== 'reserved' && e.phase !== 'built') { going.delete(e.id); return e; }
      const g = going.get(e.id) ?? { ...e, ...shared[e.id] };
      used[e.id] = Object.fromEntries(Object.entries(g).filter(([k, v]) => { const was = (e as any)[k]; return v !== was && encode(v) !== encode(was); })); // (what a journal holds has bigints and bytes in it)
      return g as E;
    };
    return { get: async (key: string) => as(await j.get(key)), list: async () => { const l = await j.list(); return { ...l, entries: l.entries.map(as) }; } } as unknown as JournalStore;
  };
  /**
   * I162: a request is about to be journaled as sent (GuardOptions.beforeHandOver), or a new signing key to be handed over: the envelope that
   * holds it is written first, and must be there: else nothing goes (I248). With strict: false only the first envelope of a contract, or with a new signing key, must; a later one is
   * waited for LATER at most; then the request goes, its result says 'behind', and the write is tried again. Throws BackupFirstError.
   * I200: a request without private state too. Nothing but its journal entry says that it went, so that is in the envelope; the first envelope of this device must be there.
   */
  async function hold(entry: JournalEntry | null, at: { address: string; deploy?: true; /** Of a contract without private state: address is where the record of these steps is. */ steps?: true }): Promise<void> {
    if (!d.first) return;
    const plain = entry?.privateStateId === '' && !at.steps && !at.deploy, slot = at.steps ? '' : entry ? lockKeyOf(entry.key) : undefined; if (slot !== undefined) behind.delete(slot);
    const fresh = !entry || !!at.deploy, why = await notReady(at.address, fresh || !!at.steps || plain); if (why) throw stop(why, why.what !== 'notWritten');
    const k = (await read())!; if (asks(k) && (k.without || k.place !== 'store')) await askWhose(Math.min(LATER_MS, 500)); // (the write below asks it itself)
    if (k.without) return;
    const byItself = k.place !== 'hand', must = (byItself ? d.strict !== false : !!d.strict) || fresh || !!at.steps || (plain ? !(byItself ? k.auto : k.holds) : byItself && lacks(k.auto, await stored(), at.address)), leads = at.steps || plain ? undefined : at.deploy ? `signing-key:${at.address.toLowerCase()}` : entry?.key;
    if (!byItself && !must) return;
    if (entry) going.set(entry.id, entry);
    const off = async () => { if (!entry) return; going.delete(entry.id); await keep((c) => ({ ...c, stopped: [entry.id, ...(c.stopped ?? [])].slice(0, 16) })); };
    const inIt = async (b: Extract<Built, { ok: true }>) => !lacks(b.holds, await stored(), at.address) && (!plain || b.open.includes(entry!.id)) && (leads === undefined || (Object.hasOwn(b.holds, leads) && (!!at.deploy || b.holds[leads].includes(entry!.nextHash!))));
    if (!byItself) for (;;) {
      let how: Given; try { how = await byHand(); } catch (error) { await off(); throw error; }
      if (how === 'moved') return hold(entry, at);
      if (how === 'no') { await off(); throw stop({ code: 'backup-first', what: 'fileNotSaved' }, false); }
      if (await inIt(how)) return; // (else one that was made before this request came)
    }
    let w: Promise<Built | null>, b: Built | null, said: Kept | null; const till = performance.now() + (must ? FILE_MS : LATER_MS);
    for (let round = 0; ; round++) {
      w = writeAuto(); b = await within(w, () => null, Math.max(0, till - performance.now())); said = await read();
      if (!said?.other && b?.ok && await inIt(b)) return;
      if (said?.other || !b?.ok || round === 4 || performance.now() >= till) break; // (it was written, and lacks what came in the meantime, say the new key of a key change pressed at the same moment: once more, I249)
    }
    if (!b) void w.then(() => look()); // it may be there after all, with a request that did not go or as the one that is waited for
    if (said?.other || must) { await off(); if (said?.other === 'gone') warned = 'gone'; throw said?.other ? stop(elsewhere(said)!) : await notThere(k); }
    if (plain) plainBehind.set(entry!.id, entry!); else behind.add(slot!);
  }
  /**
   * I205: a place that the page cannot write to by itself. What nothing else could bring back (a new contract and its key, a payment, how far steps are) goes only once its person has
   * the file that holds it: made here, after the wallet and before the hand-over, given by setUpBackup() or makeBackup(). One press; two requests at once are both in it.
   */
  type Given = 'moved' | 'no' | Extract<Built, { ok: true }>;
  let atHand: { b: Extract<Built, { ok: true }>; file: File; ends: Set<(how: Given) => void> } | undefined;
  const byHand = async (): Promise<Given> => {
    const b = await build(true); if (!b.ok) throw stop({ code: 'backup-first', what: 'notWritten' }, false);
    const file = await fileOf(b), ends = atHand?.ends ?? new Set<(how: Given) => void>(); atHand = { b, file, ends };
    return new Promise<Given>((r) => {
      const t = setTimeout(() => end('no'), d.handMs ?? 300_000), end = (how: Given) => { clearTimeout(t); ends.delete(end); if (!ends.size && atHand?.ends === ends) atHand = undefined; r(how); }; ends.add(end);
      setTimeout(() => { try { d.onNeeded?.({ advice: say({ code: 'backup-first', what: 'fileNow' }), cancel: () => end('no') }); } catch { /* an app handler must not stop this */ } }, 0);
    });
  };
  /** The person has it, or chose a place that the page writes to. A task later: the caller has had the file by then. */
  const given = (how: Given) => { const ends = atHand?.ends; if (ends) setTimeout(() => { if (typeof how === 'object') handedOut(how.code, how.holds, how.was); for (const f of [...ends]) f(how); }, 0); };
  /** What a result carries beside its advice: for a request that was stopped here, what opens the app's backup screen; for one that went without its envelope, that it did. */
  function beside(error: unknown, slot = '', of?: { contractAddress: string; request: Request }): { setUp?: () => void; backup?: 'behind' } {
    if (error instanceof BackupFirstError) {
      if (!error.needs) return {};
      const need = { advice: error.advice }, setUp = () => { try { d.onNeeded?.(need); } catch { /* an app handler must not stop this */ } };
      held++; tellGate('held'); setTimeout(setUp, 0); // after the press has said how it ended: the last word is the one with the button
      return { setUp };
    }
    const late = behind.has(slot) || (of !== undefined && [...plainBehind.values()].some((e) => e.contractAddress.toLowerCase() === of.contractAddress.toLowerCase() && sameRequest(e, of.request) !== false));
    return !wasNotSent(error) && late ? { backup: 'behind' } : {};
  }

  let setting: Promise<SetUpResult> | null = null;
  /** One at a time: a button that is pressed twice opens one file window. */
  const setUpBackup = (o: { with?: BackupPlace } & BackupScreen = {}): Promise<SetUpResult> => setting ??= through(o).finally(() => { setting = null; told = '\0'; look(); });
  /** I165: with a screen: the code is shown, hidden, and one part of it asked back; the same part again after a wrong answer, and the code once more after three. */
  async function through(o: { with?: BackupPlace } & BackupScreen): Promise<SetUpResult> {
    const w = atHand; let b = await setUp(o, o.ask ? null : 'here');
    // I271: this device and the backup are apart: the person says which one goes on. Asked again when either of them changed meanwhile
    while (!b.ok && b.advice.code === 'backup-parted' && o.ask) { const typed = numberOf(await o.ask(say({ code: 'backup-parted', what: 'whichSide' }).text) ?? ''); if (typed !== '1' && typed !== '2') return b; b = await setUp(o, typed === '1' ? 'here' : 'backup'); }
    if (!b.ok) return b.advice.code === 'backup-store-unreachable' && !o.with && o.ask ? wayOn(b, o) : b;
    if (b.how === 'file' && b.file) await o.saveFile?.(b.file);
    if (w) given(b.how === 'store' || b.how === 'window' ? 'moved' : w.b); // I205
    if (b.confirmed || !o.showCode || !o.ask) return b;
    for (let code: string | undefined = b.code, text = b.advice.text; ;) {
      if (code) { await o.showCode(code, text); text = codeQuestion().text; }
      const typed = await o.ask(text); if (typed === null) return { ...b, advice: say({ code: 'backup-code-unconfirmed' }) };
      const c = await confirmCode(typed); if (c.ok) return { ...b, confirmed: true, advice: c.advice };
      code = c.code; text = c.advice.text;
    }
  }
  /** When the store last gave no answer to a press: the next look at it is a short one, or one button would wait three times. */
  let dark = -Infinity;
  const numberOf = (typed: string) => typed.normalize('NFKC').replace(/\D/g, '');
  /** I248: the store does not answer, and no request goes without it: the same screen offers what else there is. Anything but the two numbers changes nothing. */
  async function wayOn(b: Extract<SetUpResult, { ok: false }>, o: BackupScreen): Promise<SetUpResult> {
    dark = performance.now(); const typed = numberOf(await o.ask!(say({ code: 'backup-store-unreachable', what: o.saveFile ? 'storeWays' : 'storeWait' }).text) ?? '');
    if (typed === '1' && o.saveFile) return through({ ...o, with: 'file' });
    return typed === '2' ? { ok: false, advice: await continueWithout() } : b;
  }
  /** I255: a sheet that never says how it ended does not keep the button for ever: the app is given the file then. */
  const shared = async (file: File) => (d.share ? within(d.share.send(file), () => 'no' as const, d.handMs ?? 300_000) : 'no' as const);
  async function setUp(o: { with?: BackupPlace }, /** Where this device and the store are apart (restoreBackup()): the backup button, pressed again, keeps this device's data; null: a question comes first. */ side: Side | null): Promise<SetUpResult> {
    const no = (s: Say): SetUpResult => ({ ok: false, advice: say(s), ...(s.code === 'app-config' && stock?.unfit() ? { error: stock.unfit() } : {}) });
    const yes = async (how: BackupPlace, advice?: Advice, file?: File): Promise<SetUpResult> => {
      const k = (await keep((c) => without(c, 'without')))!, confirmed = !!k.confirmed && k.confirmed !== 'later'; if (confirmed) tellGate('opened');
      return { ok: true, how, code: k.code!, confirmed, ...(file ? { file } : {}), advice: advice ?? say({ code: 'backup-ready', ...(confirmed ? {} : { what: how === 'store' ? 'writeDownStore' as const : how === 'window' ? 'writeDownWindow' as const : file ? 'writeDown' as const : 'writeDownNoFile' as const }) }) };
    };
    try {
      await adopt();
      const how = o.with ?? (stock ? 'store' : d.auto?.able ? 'window' : d.share?.phone ? 'share' : 'file');
      if (how === 'store') {
        if (!stock) return no({ code: 'app-config' });
        const code = await ownCode(), why = await intoStore(); if (!why) return yes('store');
        if (why !== SAYS.device) return no(why);
        const r = await restoreBackup(null, code, side); // another device wrote there last: this press makes this one the device that goes on
        return r.ok ? yes('store', r.advice) : { ok: false, advice: r.advice, ...(r.error === undefined ? {} : { error: r.error }) };
      }
      if (how === 'window') { const r = await intoWindow(true); return r.ok ? yes('window') : r; }
      if (atHand) { // I205: the file that the request waits for
        const { file, b: { code } } = atHand, sent = how === 'share' ? await shared(file) : 'no'; if (sent === 'closed') return no({ code: 'backup-first', what: 'notShared' });
        return { ok: true, how: sent === 'shared' ? 'share' : 'file', code, confirmed: true, file, advice: say({ code: 'backup-made', what: 'fileGoes' }) };
      }
      const first = warn(await known()); if (first) return no(first); // another place for this device's backups does not make another device stop
      await ownCode();
      if (!(await stored()).size) { await keep((k) => ({ ...without(decided(k), 'auto'), place: 'hand' })); return yes('file'); }
      const f = await fileNow(); if (!f.ok) return f;
      const sent = how === 'share' ? await shared(f.file) : 'no'; if (sent === 'closed') return no({ code: 'backup-first', what: 'notShared' });
      await keep((k) => ({ ...without(decided(k), 'auto'), place: 'hand' })); handedOut(f.b.code, f.b.holds, f.b.was);
      if (stock) await within(leave(), () => null, LATER_MS);
      return yes(sent === 'shared' ? 'share' : 'file', (await read())?.confirmed === true ? f.advice : undefined, f.file);
    } catch (error) { return error instanceof StoreError ? { ok: false, advice: say({ code: 'backup-store-unreachable' }), error } : noFile(error); }
  }
  /** The store takes this device's envelopes from now on; null. Else why not, and the place is what it was. */
  async function intoStore(): Promise<Say | null> {
    let s: StoreState; try { s = await askStore(); } catch { return stock?.unfit() ? { code: 'app-config' } : { code: 'backup-store-unreachable' }; }
    if (s === 'other') return SAYS.device;
    const k = await read(), was = k?.place, first = warn(k, k?.other === 'device'); if (first) return first;
    if (was !== 'store' || k?.other) await keep((c) => ({ ...without(decided(c), 'auto'), place: 'store' })); // nothing of this device is known to be there
    // I256: ready is what took a write and gave it back. Nothing is stored here yet: tried beside the place of the backup, so that no device ever finds an empty one
    const any = (await stored()).size > 0; if (!any && isThere(await read())) return null;
    const b = any ? await within(writeAuto(), () => null) : null, late = new StoreError('the first backup was not written');
    const no = any ? (b ? undefined : whyNot ?? late) : await within(alone(() => stock!.tries()).then(() => undefined, (e: unknown) => e), () => late); if (any ? b?.ok : no === undefined) return null;
    if (was !== 'store') await keep((c) => ({ ...without(c, 'auto', 'place'), ...(was ? { place: was } : {}) }));
    const now = await read(); if (!now?.other && !b && !stock?.unfit() && no instanceof StoreError) throw no; // (setUp() gives it to the app beside its sentence)
    return now?.other ? elsewhere(now) : b && !b.ok ? b.why : { code: stock?.unfit() ? 'app-config' : 'backup-store-unreachable' };
  }
  /** What is kept, after the store was asked once more when there is a reason to (not reached: what is known has to do). */
  async function known(ms = FILE_MS): Promise<Kept | null> { const k = await read(); if (asks(k) && (!k!.other || k!.other === 'gone')) await within(askStore(), () => null, performance.now() - dark < 300_000 ? Math.min(ms, 1_000) : ms).catch(() => null); return read(); }

  let group: number | null = null, wrong = 0;
  /** I165: which part of the hidden code to ask for: one of its first six groups, another one each time. The seventh only checks the others, so who wrote down that one has nothing. */
  const codeQuestion = (): { group: number; text: string } => { let n: number; do n = 1 + globalThis.crypto.getRandomValues(new Uint32Array(1))[0] % 6; while (n === group); group = n; return { group: n, text: say({ code: 'backup-code-wrong', what: 'codeQuestion', nth: n }).text }; };
  async function confirmCode(typed: string): Promise<ConfirmResult> {
    try {
      const k = await read(), code = k?.code; if (!code) return { ok: false, advice: say({ code: 'backup-first' }) };
      const part = groupOf(typed);
      if (k.confirmed !== true && await readCode(typed) !== code && !(group !== null && part === code.split('-')[group - 1])) {
        if (++wrong >= 3) { wrong = 0; return { ok: false, advice: say({ code: 'backup-code-wrong', what: 'codeAgain' }), code }; }
        return { ok: false, advice: say({ code: 'backup-code-wrong', nth: group ?? 1, ...(part === await labelOf(code) ? { what: 'labelTyped' as const } : {}) }) };
      }
      const now = (await keep((c) => ({ ...c, v: d.first ? 2 : c.v, confirmed: true })))!; wrong = 0; tellGate('opened'); told = '\0'; look();
      if (!now.place) return { ok: true, advice: say({ code: 'backup-first' }) }; // I256: written down, and nothing takes the backups yet
      return { ok: true, advice: say({ code: 'backup-ready', ...(now.place === 'hand' ? { what: (await stored()).size && !lacks(now.holds, await stored()) ? 'readyByHand' as const : 'readyNoFile' as const } : {}) }) };
    } catch (error) { return { ok: false, advice: failed(error) }; }
  }
  /** The way out for a person who can save nothing anywhere: written down, and the notice says so from then on. */
  async function continueWithout(): Promise<Advice> {
    try {
      const first = warn(await known()); if (first) return say(first); // I163: another device goes on, or may: this press goes on beside it only when the person has read that
      await keep((k) => ({ ...(k.other ? without(decided(k), 'place') : k), v: d.first ? 2 : k.v, without: new Date().toISOString() }));
    } catch (error) { return failed(error); }
    tellGate('without'); told = '\0'; look(); return say({ code: 'backup-without' });
  }
  /** Takes what this account put into the store away again, and the place with it: the next request asks for a backup. */
  async function forgetBackup(): Promise<Advice> {
    const k = await read().catch(() => null), drop = stock?.drop; let there: Awaited<ReturnType<NonNullable<typeof drop>>>;
    if (!k?.code || !drop) return say({ code: stock && !drop ? 'app-config' : 'backup-not-found', ...(k?.code ? {} : { what: 'nothingStored' as const }) });
    if (k.other === 'device') return say({ code: 'changed-elsewhere', what: 'notYours' });
    try { there = await alone(async () => {
      const s = await drop(); if (s !== true) await verdict(s);
      // (what was in the envelope is in no backup any more, but for what a file holds)
      if (s !== 'other') await keep((k) => ({ ...(k.place === 'store' ? { ...without(k, 'auto', 'of', 'open', 'going', 'left', 'place', 'holds'), ...(k.file ? { holds: k.file } : {}) } : without(k, 'of', 'left')), ...(k.other ? {} : { there: false }) }));
      return s;
    }); } catch { return say(stock?.unfit() ? { code: 'app-config' } : { code: 'backup-store-unreachable', what: 'notForgotten' }); } finally { stock?.again(); told = '\0'; look(); }
    return say(there === 'other' ? { code: 'changed-elsewhere', what: 'notYours' } : there === 'gone' ? { code: 'backup-not-found', what: 'nothingStored' } : { code: 'backup-forgotten' });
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
    return { code: 'previous-call-open', what: 'backupHeld', forGood: false };
  }

  /**
   * What the file holds is written down only once the caller has had it (a task later): a page that dies before that keeps
   * the reminder, which asks for one file too many at worst. The other way round it would be silent, and there would be no file.
   * was: what was written down when the file was made; a restore or another tab's file that wrote since says more than this one.
   */
  function handedOut(code: string, holds: Held, was: Held | undefined): void {
    setTimeout(() => void keep((c) => (c.code === code && JSON.stringify(c.holds) === JSON.stringify(was) ? { ...c, holds, file: holds, ...(d.first && !c.place ? { place: 'hand' as const } : {}) } : undefined))
      .catch(() => { /* not written: the reminder stays */ }).then(look), 0);
  }

  /** The text of a backup file of what this device has now, sealed with its code. */
  type Built = { ok: false; advice: Advice; why: Say } | { ok: true; text: string; code: string; holds: Held; was: Held | undefined; left: (Say & { forGood: boolean }) | null; held: string[]; n: number; open: string[]; going: Going };
  /** itself: written by itself (I90): also states whose request is being made, and the requests of hold() as they will stand in the journal. */
  let building = 0;
  /** leaving: for leave(). */
  async function build(itself = false, leaving = false): Promise<Built> {
      building++;
      return locks.request(LOCK, { mode: 'shared' }, async (): Promise<Built> => {
        // (its number is this one's alone, in all tabs: a file made by hand has one as well)
        let k = await keep((c) => ({ ...c, n: (c.n ?? 0) + 1 })), code = '', device = '', writer: Writer;
        const n = k!.n!; let r: ExportResult, left: (Say & { forGood: boolean }) | null, used: Going;
        const shared = itself && k!.going?.length ? await vault.record<Going>('going') ?? {} : {}; // (one writes at a time: writeAuto())
        do {
          code = k?.code ?? k?.restoring?.code ?? (code || (d.code ?? await drawCode())); used = {};
          device = k?.device ?? (device || globalThis.crypto.randomUUID()); const deploys = await d.deploys.recorded();
          writer = { device, n, ...(itself && (leaving || k?.place === 'store') ? { place: await placeOf(code) } : {}), ...(leaving ? { left: true } : itself && d.first && d.strict !== false && !k?.without && target(k) ? { all: true } : {}), ...(k?.gap ? { gap: k.gap } : {}) };
          r = await exportBackup({ password: code, sealKey: await sealKey(code), vault: port, journal: itself ? ahead(d.journal, shared, used) : d.journal, ...(deploys ? { deploys: itself ? ahead(deploys, shared, used) : deploys } : {}), networkId: d.networkId, ...d.anchor, includeSigningKeys: true, includeStarting: itself, partial: true, app: d.name, writer });
          left = r.skipped.length ? await whyLeftOut(r.skipped) : null;
          if (!r.held.some((h) => !h.key.startsWith('signing-key:'))) {
            // a file without any state would only look like a backup. No file, so no code either: a device that never handed one
            // out takes over the one it restores with
            // (I200: the envelope there held a request without private state, and its person heard of it since: one without anything takes its place)
            const why = left ?? (r.held.length || (itself && k?.open?.length) ? null : { code: 'state-missing', what: 'nothingToBackUp' } as const);
            if (why) return { ok: false, advice: say(why), why };
          }
          k = await keep((c) => ((c.code && c.code !== code) || (c.device && c.device !== device) || (c.code && c.device) ? undefined : { ...c, code, device })); // the code is kept before a file sealed with it is handed out
        } while (k!.code !== code || k!.device !== device); // another tab made the first file meanwhile: once more, with its code
        return { ok: true, text: r.file, code, holds: Object.fromEntries(r.held.map((h) => [h.key, [...h.hashes, ...(h.generation === undefined ? [] : [`#${h.generation}`])]])), was: k!.holds, left, held: r.held.map((h) => h.key), n: writer.n, open: r.open, going: used };
      }).finally(() => { building--; });
  }
  async function makeBackup(): Promise<BackupResult> {
    if (atHand) { const { b, file } = atHand; given(b); return { ok: true, file, code: b.code, advice: say({ code: 'backup-made', what: 'fileGoes' }) }; }
    try { const f = await fileNow(); if (f.ok) handedOut(f.b.code, f.b.holds, f.b.was); return f.ok ? { ok: true, file: f.file, code: f.b.code, advice: f.advice } : { ok: false, advice: f.advice }; }
    catch (error) { return { ok: false, advice: failed(error), error }; }
    finally { look(); }
  }
  const fileOf = async (b: Extract<Built, { ok: true }>) => new File([b.text], fileName(d.name, await labelOf(b.code), new Date()), { type: 'application/octet-stream' });
  async function fileNow(): Promise<{ ok: false; advice: Advice } | { ok: true; file: File; advice: Advice; b: Extract<Built, { ok: true }> }> {
      const b = await build(); if (!b.ok) return b;
      const file = await fileOf(b);
      const open = (await d.guard.pending()).entries;
      const untold = open.some((e) => e.landed !== undefined && b.held.includes(lockKeyOf(e.key)));
      return { ok: true, file, b, advice: say({ code: b.left ? 'backup-partial' : 'backup-made', ...(b.left?.forGood ? { what: 'partialForGood' as const } : {}), notes: [...(untold ? ['untold' as const] : [])] }) };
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
  /** What parted and is taken from the backup all the same: a first state nobody used, and a record of a payment or of steps in which nothing went out here that the other device does not know of. */
  async function takeTheirs(report: ImportReport, sides: Map<string, Values>): Promise<Record<string, ImportChoice> | null> {
    const out = { ...await neverUsed(report) };
    for (const r of report.rows) {
      const id = r.target?.privateStateId, s = id === undefined ? undefined : sides.get(`${r.target!.contractAddress} ${id}`);
      if (s && r.key && r.seen && r.device && await d.yields({ contractAddress: r.target!.contractAddress, privateStateId: id! }, s.device, s.backup)) out[r.key] = { take: 'backup', seen: r.seen };
    }
    return Object.keys(out).length ? out : null;
  }
  /** Which backup has parted from which data of this device, as the person was told: only then is there an answer. who: the device that wrote it. */
  let toldParted: { who: string; what: string; rows: string; /** Something else of that backup came in then. */ more: boolean } | null = null;
  /**
   * file null: from the store, with the code alone (I164). Whoever restored last goes on: the device puts its own envelope there at once,
   * and the one that wrote there before finds that out before its next request.
   * side: where the two are apart and the person was told so (I271): what this press means. A restore, and takeOver(): the backup's; the backup button: this device's. null: it only says how the two stand.
   */
  async function restoreBackup(file: Blob | string | null, typed: string, side: Side | null = 'backup', turn = 1, /** A file was restored a moment ago: nobody has to be told to look for one (I198). */ hadFile = false): Promise<RestoreResult> {
    if (file !== null || !d.store) {
      const r = await restore(file as Blob, typed);
      // an app with a store: this device writes there from now on, after what is there already. Not reached: its next request asks for the backup
      if (r.ok && stock && d.first) try {
        const k = await read(), why = k?.confirmed === true && !k.place ? await intoStore() : null;
        if (why === SAYS.device) { const newer = await restoreBackup(null, k!.code!, side, 1, true); if (!newer.ok) return newer; }
      } catch { /* as if it was not reached */ } finally { told = '\0'; look(); }
      return r;
    }
    const no = (s: Say, error?: unknown): RestoreResult => ({ ok: false, advice: say(s), ...(error === undefined ? {} : { error }) });
    const code = await readCode(typed); if (code === null) return no({ code: 'backup-code-typo' });
    let id = await placeOf(code); const had = await read(), mine = had?.code === code ? had : null; let there: { text: string } | null, w: Writer | undefined;
    try { there = await asked(d.store, FILE_MS).get(id); } catch (error) { return no({ code: 'backup-store-unreachable', what: 'restoreUnreachable' }, error); }
    // another device went on, and what is there now is not of it: nothing there makes this device the one that goes on
    if (mine?.other === 'device' && (!there || (mine.sent ?? []).map(hashIn).includes(await hashOf(there.text)))) { warned = 'device'; return no({ code: 'changed-elsewhere', what: 'otherLost' }); }
    if (!there) { const k = mine && isThere(mine) ? await known() : null; return no(k?.other ? elsewhere(k)! : { code: 'backup-not-found' }); }
    const keys = await ring(code);
    try {
      const { payload } = await openBox(there.text, code, keys); w = payload.writer;
      // I245: of the network before: is there one of this network beside it? Else the sentence about the one there
      if (await movedFrom(code, payload.network)) { const newer = await asked(d.store, FILE_MS).get(await placeOf(code)).catch((e) => { throw new StoreError('get() failed', e); }); if (newer) { there = newer; id = await placeOf(code); w = (await openBox(newer.text, code, keys)).payload.writer; } }
    } catch (error) { if (error instanceof StoreError) return no({ code: 'backup-store-unreachable', what: 'restoreUnreachable' }, error); return no({ code: 'backup-unreadable', what: 'storeDamaged' }, error); }
    if (w?.place !== id) return no({ code: 'backup-unreadable', what: 'storeDamaged' }, new StoreError('the envelope there was written for another place'));
    if (w.left && w.device !== mine?.device && toldLeft !== there.text && !hadFile) { toldLeft = there.text; return no({ code: 'backup-older', what: 'leftBehind' }); }
    const choice = toldParted, r = await restore(there.text, code, side, keys, { n: w.n, device: w.device, hash: await hashOf(there.text), ...(w.left ? { left: true } : {}), ...(w.gap ? { gap: w.gap } : {}) }); if (!r.ok) return r;
    await noteBeside(); stock!.again(); await within(writeAuto(), () => null); told = '\0'; look();
    // the other device wrote while this one read (as a request of it ended): what it wrote is taken as well, and the answer the person gave of the two stands
    const came = (x: RestoreResult) => !!x.report?.rows.some((y) => y.changed && !isKey(y));
    if ((await read())?.other === 'device' && turn < 3) { if (choice) toldParted ??= { ...choice, more: choice.more || came(r) }; await settledNow(); /* a request the first one brought is looked at now: what the other device wrote since is on top of it */ const newer = await restoreBackup(null, typed, side, turn + 1); if (newer.advice.code !== 'previous-call-open' && (!newer.ok || came(newer))) return newer; /* (still open: this much is restored, and the next press hears of the rest) */ }
    return r;
  }
  const settledNow = () => within(Promise.resolve(d.guard.reconcile()).catch(() => null), () => null, LATER_MS);
  async function restore(file: Blob | string, typed: string, side: Side | null = 'backup', opened?: Keys, from?: Pick<Writer, 'n' | 'device' | 'left' | 'gap'> & { hash: string }, turn = 1): Promise<RestoreResult> {
    let writes = false;
    try {
      const text = await contentOf(file);
      if (text === null) return { ok: false, advice: say({ code: 'backup-unreadable' }) };
      const code = await readCode(typed);
      if (code === null) return { ok: false, advice: say({ code: 'backup-code-typo' }) };
      // a request that is over on the chain, and that nobody here has looked at yet, holds nothing up (I271)
      if ((await d.guard.pending()).entries.length) await settledNow();
      return await locks.request(LOCK, { mode: 'exclusive', ifAvailable: true }, async (lock): Promise<RestoreResult> => {
        if (!lock) { writes = building > 0; return { ok: false, advice: say({ code: 'previous-call-open', what: 'restoreHeld' }) }; }
        const before = (await read())?.restoring;
        restoringHere = true;
        let mark: 'none' | 'stays' | 'before' = 'stays'; // thrown: a restore that had begun is marked as cut off, any other left no mark
        try {
          const { took: settledHere, stopped } = await read() ?? {}, took = new Set(settledHere);
          const sides = new Map<string, Values>(); // of what parted, for yields() and for what is put aside: nothing of it stays in the report
          const keys = opened ?? await ring(code), context: ImportContext = { password: code, keys, vault: port, guard: d.guard, deploys: { journal: d.deploys.journal, reconcile: d.deploys.reconcile, unfinished: (key) => !!before?.keys.includes(key) }, knows: (key) => took.has(key), stopped: (id) => !!stopped?.includes(id), networkId: d.networkId, ...d.anchor, ...(d.era ? { era: d.era } : {}),
            // nothing is marked for a file that does not open, or that holds nothing to write
            beforeWrite: async (keys) => { await keep((k) => ({ ...k, restoring: { code, keys } })); },
            verify: async (state, at) => { const slot = `${at.contractAddress} ${at.privateStateId}`; if (at.privateStateId !== undefined) sides.set(slot, { ...sides.get(slot), [at.side]: state }); } };
          let report = await importBackup(text, context);
          /** What an import of this press wrote stays written, whatever the next one says of that key. */
          const again = async (choices: Record<string, ImportChoice>) => { const was = report.rows.filter((r) => r.changed); report = await importBackup(text, context, choices); report.rows = report.rows.map((r) => (r.changed ? r : was.find((x) => x.key === r.key) ?? r)); };
          const anew = await takeTheirs(report, sides) ?? {}; if (Object.keys(anew).length) await again(anew);
          // I272: what became of the requests in the backup that this device knows nothing of
          const settled = (hash: string) => took.has(hash), fates = new Map<string, Fate>(), missing = new Set(report.rows.flatMap((r) => lacksOf(report, r, settled)));
          const inside = missing.size || report.rows.some((r) => r.needs) ? (await openBox(text, code, keys)).payload : undefined;
          for (const e of inside?.journal ?? []) if (e.nextHash && missing.has(e.nextHash)) fates.set(e.nextHash, await d.fate(e));
          const fate = (hash: string): Fate => fates.get(hash) ?? 'landed', apart = report.rows.filter((r) => r.key && !Object.hasOwn(anew, r.key) && r.verdict !== 'foreign' && standOf(report, r, settled, fate) === 'apart');
          const which = { who: inside?.writer?.device ?? '', what: from ? 'store' : await hashOf(text), rows: JSON.stringify(apart.map((r) => [r.key, r.seen])) };
          const chosen = side !== null && apart.length > 0 && toldParted?.rows === which.rows && toldParted.who === which.who && (side === 'here' || toldParted.what === which.what), held = chosen && report.rows.some((r) => r.verdict === 'busy'); let picked: Record<string, ImportChoice> = {};
          if (chosen && !held) { // (all of it or nothing: while a request holds another contract of the two, the answer waits, and the sentence says what for)
            const shape = (at: string, id: string) => inside!.contracts.find((c) => c.contractAddress === at)?.points.find((x) => x.privateStateId === id)?.shape;
            picked = await choicesFor(side, apart, (at, id) => ({ ...sides.get(`${at} ${id}`), ...((n) => (n === undefined ? {} : { shape: n }))(shape(at, id)) }), inside!.journal.filter((e) => fates.get(e.nextHash!) !== 'gone').map((e) => ({ address: e.contractAddress, id: e.privateStateId, value: e.nextPrivateState })),
              { counts: d.counts, aside: d.aside, read: (at, id) => vault.forContract(at).get(id) as Promise<unknown> });
            await again(picked);
          }
          for (const r of report.rows) delete r.verify;
          // what took the place of a first state nothing was ever done with came in as onto an empty device; and what the person chose is no question any more
          const over_ = new Set([...Object.keys(anew), ...(chosen && !held ? apart.map((r) => r.key!) : [])]);
          const s: ReturnType<typeof sayOfReport> = sayOfReport({ ...report, rows: report.rows.map((r) => (r.key && over_.has(r.key) && r.verdict !== 'busy' ? { ...r, needs: undefined, verdict: !r.changed ? 'same' as const : r.carriedEntry ? 'carried' as const : 'fresh' as const } : r)) }, settled, fate);
          const more = report.rows.some((r) => r.changed && !isKey(r)); if (s.ok && chosen && side === 'here') Object.assign(s, { code: 'backup-older', what: 'keptHere', notes: more || toldParted!.more ? ['restRestored', ...(s.notes ?? [])] : s.notes });
          mark = s.mark; toldParted = s.code === 'backup-parted' ? { ...which, more } : held ? toldParted : null;
          // "just use this device" is true only where nothing stops its requests; else the same choice has a button (I271)
          if (!s.what && !chosen && (s.code === 'backup-parted' || s.code === 'backup-older')) { const other = from ? 'device' : (await known(LATER_MS))?.other; if (other) { if (s.code === 'backup-parted') { s.what = 'partedStopped'; warned = (await read())?.other ?? warned; } else if (!from) s.what = 'olderStopped'; } }
          if (s.what === 'refusedLandedFirst') await d.tell(report.rows.filter((r) => r.why === 'tell-first').map((r) => r.key!));
          const brought = report.applied === 'all' && report.rows.some((r) => r.changed);
          if (!s.ok && !brought) return { ok: false, advice: say(s), report };
          // also when only a part of the file could be brought in: that part goes on under this code
          const holds = holdsOf(report.rows), now = await stored(), came = report.rows.filter((r) => r.carriedEntry === 'written').flatMap((r) => (r.target?.request ? [r.key!] : hashesOf(r)));
          // I273: something came from a backup that need not hold all its device did (from the store: only one its device has left; every request there went after its envelope, or said that it did not)
          const brings = s.ok && s.code === 'restored' && more, writer = brings && !from ? (await openBox(text, code, keys)).payload.writer : undefined, gap = brings ? (from ?? writer)?.gap ?? ((from ? from.left : !writer?.all) ? report.createdAt : undefined) : undefined,
            /** What the store holds now is here already: nothing is unknown any more. */ known_ = !!from && !from.left && !from.gap && s.ok && s.code === 'backup-same';
          // from the store: the code typed is the account's from now on, for it names the place. Else a device that has one of its own keeps it
          const over = from && s.ok ? from : undefined,
            /** By hand, from a file of the other device: this one has what that one had. */ theirs = !from && s.ok && !report.ownFile && (s.code === 'restored' || s.code === 'backup-same'), by = theirs ? await openBox(text, code, keys).then((o) => o.payload.writer, () => undefined) : undefined, k = (await keep((c) => { const its = over ? code : c.code ?? code; return { ...(s.ok ? without(c, 'restoring', ...(over ? ['auto' as const, 'without' as const] : []), ...(over || theirs ? ['other' as const] : []), ...(theirs && c.other === 'file' ? ['place' as const, 'auto' as const] : []), ...(brings || known_ ? ['gap' as const] : [])) : c), ...(gap ? { gap } : {}), code: its, v: d.first ? 2 : c.v,
            ...(theirs && c.other ? { there: false } : {}), ...(by && by.device !== c.device ? { past: { ...c.past, [by.device]: Math.max(by.n, c.past?.[by.device] ?? 0) } } : {}),
            ...(over ? { place: 'store' as const, there: true, sent: [`${over.hash} 0`, ...(c.code === code ? c.sent ?? [] : []).filter((x) => hashIn(x) !== over.hash)].slice(0, SENT), past: { ...(c.code === code ? c.past : {}), ...(over.device === c.device ? {} : { [over.device]: over.n }) } } : d.first && !stock && !c.place && its === code ? { place: 'hand' as const } : {}), ...(its === code ? { confirmed: true as const } : {}), holds: !c.holds || holdsAll(holds, now) ? holds : c.holds, ...(over || (c.file && !holdsAll(holds, now)) ? {} : { file: holds }), ...(came.length ? { took: [...came, ...(c.took ?? [])].slice(0, 64) } : {}) }; }))!;
          if (k.code === code) { const { salt } = JSON.parse(text) as { salt: string }; await setKey(code, { salt, key: await keys(code, salt) }).catch(() => {}); } // I160: what it writes next needs no key drawn
          if (!s.ok) return { ok: false, advice: say(s), report };
          // the file of another app or another contract: brought in, but what this page needs is still not here
          if (s.code === 'restored' && d.missing.size && !report.rows.some((r) => !isKey(r) && d.missing.has(r.target!.contractAddress.toLowerCase()))) s.what = 'restoredOther';
          if (gap) toldGap = answered = undefined;
          return { ok: true, advice: say({ ...s, ...(gap ? { when: gap } : {}), notes: [...(gap ? ['madeAt' as const] : []), ...s.notes!, ...(s.code === 'restored' && k.code !== code ? ['ownCode' as const] : [])] }), report };
        } finally {
          restoringHere = false;
          if (mark !== 'stays') await keep((k) => (k.restoring ? { ...without(k, 'restoring'), ...(mark === 'before' && before ? { restoring: before } : {}) } : undefined));
        }
      }).then(async (r) => { // only this page's own backup is being written: that is over in a moment, and nobody's request
        if (!writes || turn > 5) return r;
        await within(Promise.all(Object.values(lines).map((l) => l.writing.catch(() => null))), () => null); return restore(file, typed, side, opened, from, turn + 1);
      });
    } catch (error) { return { ok: false, advice: failed(error, 'restore-unfinished'), error }; }
    finally { look(); }
  }

  // the network is back, or the page is looked at again: another device may have written meanwhile
  const page = globalThis as any, again_ = () => { stock?.again(); wait = 0; look(); }, seen = () => { if (page.document?.visibilityState === 'visible') { if (stock) again_(); } else if (due) { due = 1; look(); } }; // left, perhaps for another device: written now
  if (stock) page.addEventListener?.('online', again_);
  if (stock || d.auto) page.document?.addEventListener?.('visibilitychange', seen);

  return {
    /** I205: what to say of a request that waits for its file and takes long. */ waitsAtHand: () => (atHand ? say({ code: 'backup-first', what: 'fileNow' }) : undefined),
    makeBackup, restoreBackup: (file: Blob | string | null, typed: string) => restoreBackup(file, typed), startedAnew, look, cut, beforeHandOver, keepBackup, stopKeeping,
    setUpBackup, codeQuestion, confirmCode, continueWithout, forgetBackup, gate, sure, hold, beside,
/** For takeOver(): '' when there is none. */
    code: async (): Promise<string> => (await read().catch(() => null))?.code ?? '',
    /** I166: before the first notice, so that it speaks of what an older version left as this one sees it. */
    adopt,
    autoState: async (): Promise<AutoState | 'unavailable'> => { const f = target(await read().catch(() => null)) ?? d.auto; return f?.able ? stateOf(f).catch(() => 'paused' as const) : 'unavailable'; },
    /** A call of this path: while it runs no restore starts, and it waits for one that is running. */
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
    /** A process ends: a told request is taken out of the envelope now and not in a second (I169), or the next start hears of it again. */
    finish: async (): Promise<void> => { for (const end = Date.now() + FILE_MS; Date.now() < end && !stopped && target(await read().catch(() => null));) { due = 1; look(); while (looking && Date.now() < end) await new Promise((r) => setTimeout(r, 5)); if (!failing && !(await leftover(await read().catch(() => null)).catch(() => false))) return; await new Promise((r) => setTimeout(r, 200)); } },
    stop: () => { stopped = true; clearTimeout(later); page.removeEventListener?.('online', again_); page.document?.removeEventListener?.('visibilitychange', seen); },
  };
}
