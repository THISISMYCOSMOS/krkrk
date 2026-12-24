// call-guard/start: the device's backup (INVARIANTS I51-I53). ./portable makes and reads the file (a sealed envelope around
// the official exports, points, open calls); this file only decides what the start path does with it, so that an app has two
// buttons and one sentence each:
//   makeBackup()              everything this device holds of the connected wallet account, sealed with its recovery code here
//   restoreBackup(file, code) portable's verdicts as they are: it never overwrites a newer or parted state, and asks nothing
//   onBackup(advice | null)   whether the last file made or restored here still holds everything stored here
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
import { exportBackup, importBackup, fromVault, type AnchorReader, type ExportResult, type GuardLike, type ImportChoice, type ImportContext, type ImportReport, type ImportRow } from '../portable/index.ts';
import { lockKeyOf, type EntryInfo, type JournalStore } from '../src/browser.ts';
import { OPAQUE, ABSENT, type LockManagerLike, type Vault } from '../vault/index.ts';
import { backupAdvice, codeOfCause, NOTE, SAY, type Advice, type AdviceCode, type AdviceContext } from './advice.ts';
import type { AutoFile, AutoState } from './autofile.ts';
import { drawCode, labelOf, readCode } from './code.ts';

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
  /** The same, of the file that is written by itself (I90). */
  auto?: Record<string, string[]>;
  /** State hashes the calls lead to that a restore brought along and journaled here: this device settled them itself. */
  took?: string[];
  /** Set right before a restore writes; still there when no restore runs: it was cut off. The code goes with it, so that the device does not draw another one after such a cut; keys: what it was about to write. */
  restoring?: { code: string; keys: string[] };
}
type Held = Record<string, string[]>;
/** ok: show `code` as after makeBackup(); from now on the file is written whenever what is stored changes. */
export type KeepResult = { ok: true; code: string; advice: Advice } | { ok: false; advice: Advice; error?: unknown };
type Say = { code: AdviceCode; what?: keyof typeof SAY; notes?: (keyof typeof NOTE)[] };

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
  /** Contracts (lower-case addresses) this page asked for and found no state of. */
  missing: ReadonlySet<string>;
  onBackup?: (advice: Advice | null) => void;
  /** I90-I93: the file that is written by itself, once the person switched it on. */
  auto?: AutoFile; fileMs?: number;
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
const isKey = (r: ImportRow) => r.target?.signingKey === true;
/** The next-state hash of every call the backup carries on this key, in the slot and beside it. */
const hashesOf = (r: ImportRow) => [...(r.carriedHash ? [r.carriedHash] : []), ...(r.asideHashes ?? [])];
const holdsOf = (rows: ImportRow[]): Held => ({ ...Object.fromEntries(rows.flatMap((r) => r.leadsTo ?? []).map((h) => [h.key, h.hashes])), ...Object.fromEntries(rows.filter((r) => r.key && r.backup).map((r) => [r.key!, [r.backup!.stateHash, ...(r.carriedHash ? [r.carriedHash] : [])]])) });

/**
 * One recommendation for a whole import, the worst row first. The states decide; a signing key that was not replaced is
 * told beside it. took: whether this device settled a call itself that an earlier restore brought here (its next-state hash).
 * mark: what becomes of the "restore is running" mark (Kept.restoring): 'none' the restore came to its end;
 * 'stays' a part of the backup is on the device and the rest is not; 'before' this file did nothing, so an earlier restore
 * that was cut off is still cut off.
 */
export function sayOfReport(report: ImportReport, took: (hash: string) => boolean = () => false): Say & { ok: boolean; mark: 'none' | 'stays' | 'before' } {
  let notes: (keyof typeof NOTE)[] = [];
  const no = (code: AdviceCode, what?: keyof typeof SAY, mark: 'none' | 'stays' | 'before' = 'before') => ({ ok: false, mark, code, ...(what ? { what } : {}), ...(notes.length ? { notes } : {}) });
  const whole = report.rows.find((r) => r.key === undefined);
  if (whole) {
    switch (whole.why) {
      case 'password': return no('backup-code-other');
      case 'account': return no('backup-other-account');
      case 'network': return no('backup-other-network');
      case 'restarted': return no('backup-other-network', 'networkRestarted');
      default: return no('backup-unreadable');
    }
  }
  const rows = report.rows, states = rows.filter((r) => !isKey(r)), judged = states.length ? states : rows;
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
  if (busy.length) return no('previous-call-open', 'restoreHeld');
  if (judged.some((r) => r.verdict === 'diverged' || r.verdict === 'unknown' || r.verdict === 'foreign' || r.needs === 'allowDelete')) return no('backup-parted', undefined, 'none');
  // the device went on from the state in the file, but the file also carries a call that was open then. This device knows what became
  // of it when it is that file's own device, holds just that result, or journaled the call at an earlier restore; else it may
  // have landed without this device ever holding its result: "newer, just go on" would be a guess
  if (!report.ownFile && judged.some((r) => r.verdict === 'older' && hashesOf(r).some((h) => h !== r.device?.stateHash && !took(h)))) return no('backup-older', 'olderCall', 'none');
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
  const keep = (fn: (k: Kept) => Kept | undefined) => vault.record<Kept>('backup', (k) => fn(k ?? { v: 1 }));
  const without = ({ restoring: _r, ...k }: Kept): Kept => k;
  const say = (s: Say) => backupAdvice(s.code, ctx, s.what, s.notes);

  let cutNow: NonNullable<Kept['restoring']> | null = null, restoringHere = false;
  /** A restore was cut off before its end (a mark, and nobody is restoring). */
  async function cut(): Promise<boolean> {
    try { const mark = (await read())?.restoring; cutNow = mark && await locks.request(LOCK, { mode: 'shared', ifAvailable: true }, async (lock) => !!lock) ? mark : null; } catch { cutNow = null; }
    return cutNow !== null;
  }

  /** Every private state and signing key stored here, by key, with its hash. Removed ones are not there. */
  async function stored(): Promise<Map<string, string>> {
    const out = new Map<string, string>(); gens = new Map();
    for (const e of (await vault.list()).entries) { const m = await vault.meta(e.contractAddress, e.privateStateId); if (m && m.stateHash !== ABSENT) { out.set(e.key, m.stateHash); gens.set(e.key, m.generation); } }
    for (const a of await vault.listSigningKeys()) { const m = await vault.signingKeyMeta(a).catch(() => null); /* damaged: no file can hold it, makeBackup() says so */ if (m && m.stateHash !== ABSENT) { out.set(`signing-key:${a}`, m.stateHash); gens.set(`signing-key:${a}`, m.generation); } }
    return out;
  }
  /** The generations of what stored() found last. */
  let gens = new Map<string, number>();
  /** The file covers generation n of this key. Not written down for a file that was restored here, or by an older version: the hash has to do. */
  const covers = (holds: Held, k: string, n: number) => { const g = holds[k]?.find((x) => x.startsWith('#')); return g === undefined || n <= Number(g.slice(1)); };
  const holdsAll = (holds: Held, now: Map<string, string>) => [...now].every(([k, h]) => h === OPAQUE || (Object.hasOwn(holds, k) && holds[k].includes(h) && covers(holds, k, gens.get(k) ?? 0)));

  // ---- the notice. Beside the calls, never in their way: started, not awaited; one look at a time; told again only when
  // what is stored or what to say changed.
  let told = '', looking = false, again = false, stopped = false, wrote = false, later: ReturnType<typeof setTimeout> | undefined, wait = d.fileMs ?? 10_000;
  function look(): void {
    if ((!d.onBackup && !d.auto) || stopped) return;
    wrote = false;
    if (looking) { again = true; return; }
    looking = true;
    void (async () => {
      do {
        again = false;
        try {
          const now = await stored();
          const k = await read(), isCut = await cut(), auto: AutoState | 'stuck' = isCut || !d.auto ? 'off' : await within(d.auto.state(), () => 'stuck' as const).catch(() => 'stuck' as const).then((s) => (s === 'stuck' && !k?.auto ? 'off' : s));
          // switched on: that file is the one that counts, also when another one was made by hand since
          const holds = auto === 'off' ? k?.holds : auto === 'empty' ? undefined : k?.auto;
          let code: AdviceCode | null = isCut ? 'restore-unfinished' : !now.size ? null : !holds ? 'backup-missing' : holdsAll(holds, now) && (auto === 'off' || await holdsCalls(holds)) ? null : 'backup-stale';
          if ((auto === 'on' || auto === 'empty') && code !== null && !wrote) {
            wrote = true; const w = writeAuto();
            const r = await within(w, () => 'stuck' as const); // a folder that went away may never answer: then it is said, and looked at again when it does
            if (r === 'stuck') void w.then((b) => { if (b?.ok) look(); }); else if (r?.ok) { again = true; continue; } // looked at once more
          }
          if (auto === 'paused' || auto === 'other') code = auto === 'paused' ? 'auto-backup-paused' : 'auto-backup-other';
          // a write that failed, or one of another tab that is still on its way: looked at again by itself, less and less often
          clearTimeout(later); if ((auto === 'on' || auto === 'empty' || auto === 'stuck') && code !== null && !stopped) { later = setTimeout(look, wait); (later as any).unref?.(); wait = Math.min(wait * 2, 300_000); } else wait = d.fileMs ?? 10_000;
          const mayGo = code === 'backup-missing' || code === 'backup-stale' ? await cleared() : false;
          const sig = code === null ? '' : `${code} ${[...now].flat().join(' ')}`;
          if (sig !== told && !stopped) { told = sig; try { d.onBackup?.(code === null ? null : say({ code, ...(mayGo ? { notes: ['mayBeCleared'] } : {}) })); } catch { /* an app handler must not stop this */ } }
        } catch { /* the store cannot be read now: looked at again after the next call */ }
      } while (again && !stopped);
      looking = false;
    })();
  }

  /** A promise of the file system, for FILE_MS at most. */
  const within = <T, E>(p: Promise<T>, late: () => E): Promise<T | E> => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<E>((r) => { t = setTimeout(() => r(late()), d.fileMs ?? 10_000); })]).finally(() => clearTimeout(t)); };
  /** I91: every request that is with the wallet or the chain now is in the file too (its state after it is among the hashes). */
  const holdsCalls = async (holds: Held): Promise<boolean> => (await d.journal.list()).entries.every((e) => e.scope !== vault.scope || e.privateStateId === '' || e.landed !== undefined || (e.phase !== 'submitting' && e.phase !== 'submitted')
    || !e.nextHash || (!!holds[lockKeyOf(e.key)]?.includes(e.nextHash) && covers(holds, lockKeyOf(e.key), (gens.get(lockKeyOf(e.key)) ?? -1) + 1)))
    && ((await (await d.deploys.recorded())?.list())?.entries ?? []).every((e) => e.scope !== vault.scope || e.landed !== undefined || (e.phase !== 'submitting' && e.phase !== 'submitted') || Object.hasOwn(holds, `signing-key:${e.contractAddress.toLowerCase()}`));
  /** The browser said it did not promise to keep this site's data (navigator.storage.persisted()). Unknown: not said. */
  const cleared = async (): Promise<boolean> => { try { return await (globalThis as any).navigator?.storage?.persisted?.() === false; } catch { return false; } };

  // ---- I90-I93: the file that is written by itself. One write at a time in all tabs; whoever asks during one gets the next one.
  let writing: Promise<unknown> = Promise.resolve(), next: Promise<Built | null> | null = null;
  /** null: could not be written now; the notice stays, and it is tried again at the next change. */
  function writeAuto(): Promise<Built | null> {
    if (next) return next;
    const run = async (): Promise<Built | null> => {
      next = null;
      try {
        return await locks.request(`${LOCK}:auto`, { mode: 'exclusive' }, async () => {
          const b = await build(true); if (!b.ok) return b;
          // never less than the file holds now
          if (b.left && Object.keys((await read())?.auto ?? {}).some((k) => !Object.hasOwn(b.holds, k))) return null;
          if (!await d.auto!.write(b.text)) return null;
          await keep((c) => (c.code === b.code ? { ...c, holds: b.holds, auto: b.holds } : undefined));
          return b;
        });
      } catch { return null; }
    };
    const mine = writing.then(run); next = mine; writing = mine;
    return mine;
  }
  /**
   * I91: a request is about to go to the wallet, and its journal entry is written: a file made now lets another device go on
   * with it. Waited for `ms` at most; then the request goes, and the notice says so if the file stays behind.
   */
  async function beforeHandOver(ms: number): Promise<void> {
    if (!d.auto || cutNow) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const write = async () => { const s = await d.auto!.state(); if (s === 'on' || s === 'empty') await writeAuto(); };
    await Promise.race([write().catch(() => {}), new Promise((r) => { t = setTimeout(r, ms); })]);
    clearTimeout(t);
  }
  /** From a press only: the browser opens the file window and asks for the permission in the seconds after one. */
  async function keepBackup(): Promise<KeepResult> {
    const no = (code: AdviceCode, what?: keyof typeof SAY): KeepResult => ({ ok: false, advice: say({ code, ...(what ? { what } : {}) }) });
    try {
      if (!d.auto?.able) return no('auto-backup-unavailable');
      if (!(await stored()).size) return no('state-missing', 'nothingToBackUp');
      // its four characters go with the code, as in every file name; a code not kept yet is made now, and build() takes it over
      const k = await read(), code = k?.code ?? k?.restoring?.code;
      const s = await d.auto.choose(fileName(d.name, code ? `auto-${await labelOf(code)}` : 'auto', new Date()));
      if (s === null || s === 'off') return no('auto-backup-off');
      if (s === 'paused' || s === 'other') return no(s === 'other' ? 'auto-backup-other' : 'auto-backup-paused');
      if (s === 'empty') await keep((k) => (k.auto ? (({ auto: _a, ...rest }) => rest)(k) : undefined)); // another file: nothing is known to be in it
      const b = await within(writeAuto(), () => null);
      return !b ? no('backup-failed') : b.ok ? { ok: true, code: b.code, advice: say({ code: 'auto-backup-on' }) } : b;
    } catch (error) { return { ok: false, advice: (error as Error)?.name === 'SecurityError' ? say({ code: 'auto-backup-off', what: 'pressAgain' }) : say({ code: codeOfCause(error) ?? 'backup-failed' }), error }; }
    finally { told = '\0'; look(); }
  }
  async function stopKeeping(): Promise<Advice> {
    try { await d.auto?.off(); await keep(({ auto: _a, ...k }) => k); } catch { return say({ code: 'backup-failed', what: 'stillOn' }); } finally { told = '\0'; look(); }
    return say({ code: 'auto-backup-off' });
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
    setTimeout(() => void keep((c) => (c.code === code && JSON.stringify(c.holds) === JSON.stringify(was) ? { ...c, holds } : undefined))
      .catch(() => { /* not written: the reminder stays */ }).then(look), 0);
  }

  /** The text of a backup file of what this device has now, sealed with its code. */
  type Built = { ok: false; advice: Advice } | { ok: true; text: string; code: string; holds: Held; was: Held | undefined; left: (Say & { forGood: boolean }) | null; held: string[] };
  async function build(includeStarting = false): Promise<Built> {
      return locks.request(LOCK, { mode: 'shared' }, async (): Promise<Built> => {
        let k = await read(), code = '', r: ExportResult, left: (Say & { forGood: boolean }) | null;
        do {
          code = k?.code ?? k?.restoring?.code ?? (code || await drawCode());
          const deploys = await d.deploys.recorded();
          r = await exportBackup({ password: code, vault: port, journal: d.journal, ...(deploys ? { deploys } : {}), networkId: d.networkId, ...d.anchor, includeSigningKeys: true, includeStarting, partial: true, app: d.name });
          left = r.skipped.length ? await whyLeftOut(r.skipped) : null;
          if (!r.held.some((h) => !h.key.startsWith('signing-key:'))) {
            // a file without any state would only look like a backup. No file, so no code either: a device that never handed one
            // out takes over the one it restores with
            if (left) return { ok: false, advice: say(left) };
            if (!r.held.length) return { ok: false, advice: say({ code: 'state-missing', what: 'nothingToBackUp' }) };
          }
          k = await keep((c) => (c.code && c.code !== code ? undefined : { ...c, code })); // the code is kept before a file sealed with it is handed out
        } while (k!.code !== code); // another tab made the first file meanwhile: once more, with its code
        return { ok: true, text: r.file, code, holds: Object.fromEntries(r.held.map((h) => [h.key, [...h.hashes, ...(h.generation === undefined ? [] : [`#${h.generation}`])]])), was: k!.holds, left, held: r.held.map((h) => h.key) };
      });
  }
  async function makeBackup(): Promise<BackupResult> {
    try {
      const b = await build(); if (!b.ok) return b;
      const file = new File([b.text], fileName(d.name, await labelOf(b.code), new Date()), { type: 'application/octet-stream' });
      handedOut(b.code, b.holds, b.was);
      const open = (await d.guard.pending()).entries;
      const untold = open.some((e) => e.landed !== undefined && b.held.includes(lockKeyOf(e.key)));
      return { ok: true, file, code: b.code, advice: say({ code: b.left ? 'backup-partial' : 'backup-made', ...(b.left?.forGood ? { what: 'partialForGood' as const } : {}), notes: [...(untold ? ['untold' as const] : []), ...(open.some((e) => e.privateStateId === '' && e.scope === vault.scope) ? ['requestsStay' as const] : [])] }) };
    } catch (error) { return { ok: false, advice: say({ code: codeOfCause(error) ?? 'backup-failed' }), error }; }
    finally { look(); }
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
  async function restoreBackup(file: Blob | string, typed: string): Promise<RestoreResult> {
    try {
      const text = await contentOf(file);
      if (text === null) return { ok: false, advice: say({ code: 'backup-unreadable' }) };
      const code = await readCode(typed);
      if (code === null) return { ok: false, advice: say({ code: 'backup-code-typo' }) };
      return await locks.request(LOCK, { mode: 'exclusive', ifAvailable: true }, async (lock): Promise<RestoreResult> => {
        if (!lock) return { ok: false, advice: say({ code: 'previous-call-open', what: 'restoreHeld' }) };
        const before = (await read())?.restoring;
        restoringHere = true;
        let mark: 'none' | 'stays' | 'before' = 'stays'; // thrown: a restore that had begun is marked as cut off, any other left no mark
        try {
          const context: ImportContext = { password: code, vault: port, guard: d.guard, deploys: { journal: d.deploys.journal, reconcile: d.deploys.reconcile, unfinished: (key) => !!before?.keys.includes(key) }, networkId: d.networkId, ...d.anchor, ...(d.era ? { era: d.era } : {}),
            // nothing is marked for a file that does not open, or that holds nothing to write
            beforeWrite: async (keys) => { await keep((k) => ({ ...k, restoring: { code, keys } })); } };
          let report = await importBackup(text, context);
          const over = await neverUsed(report);
          if (over) report = await importBackup(text, context, over);
          const had = new Set((await read())?.took);
          // what took the place of a first state nothing was ever done with came in as onto an empty device
          const s = sayOfReport(over ? { ...report, rows: report.rows.map((r) => (r.key && Object.hasOwn(over, r.key) && r.changed ? { ...r, verdict: r.carriedEntry ? 'carried' as const : 'fresh' as const } : r)) } : report, (hash) => had.has(hash));
          mark = s.mark;
          if (s.what === 'refusedLandedFirst') await d.tell(report.rows.filter((r) => r.why === 'tell-first').map((r) => r.key!));
          const brought = report.applied === 'all' && report.rows.some((r) => r.changed);
          if (!s.ok && !brought) return { ok: false, advice: say(s), report };
          // also when only a part of the file could be brought in: that part goes on under this code
          const holds = holdsOf(report.rows), now = await stored(), took = report.rows.filter((r) => r.carriedEntry === 'written').flatMap(hashesOf);
          const k = (await keep((c) => ({ ...(s.ok ? without(c) : c), code: c.code ?? code, holds: !c.holds || holdsAll(holds, now) ? holds : c.holds, ...(took.length ? { took: [...took, ...(c.took ?? [])].slice(0, 64) } : {}) })))!;
          if (!s.ok) return { ok: false, advice: say(s), report };
          // the file of another app or another contract: brought in, but what this page needs is still not here
          if (s.code === 'restored' && d.missing.size && !report.rows.some((r) => !isKey(r) && d.missing.has(r.target!.contractAddress.toLowerCase()))) s.what = 'restoredOther';
          return { ok: true, advice: say({ ...s, notes: [...s.notes!, ...(s.code === 'restored' && k.code !== code ? ['ownCode' as const] : [])] }), report };
        } finally {
          restoringHere = false;
          if (mark !== 'stays') await keep((k) => (k.restoring ? { ...without(k), ...(mark === 'before' && before ? { restoring: before } : {}) } : undefined));
        }
      });
    } catch (error) { return { ok: false, advice: say({ code: codeOfCause(error) ?? 'restore-unfinished' }), error }; }
    finally { look(); }
  }

  return {
    makeBackup, restoreBackup, startedAnew, look, cut, beforeHandOver, keepBackup, stopKeeping,
    autoState: async (): Promise<AutoState | 'unavailable'> => (d.auto?.able ? d.auto.state().catch(() => 'paused' as const) : 'unavailable'),
    /** A call of this path: while it runs no restore starts, and it waits for one that is running. */
    during: <T>(fn: () => Promise<T>): Promise<T> => locks.request(LOCK, { mode: 'shared' }, fn),
    /** The person goes on without the cut-off restore (joinAsNew). */
    goOn: async () => { if (cutNow) { await keep((k) => (k.restoring ? { ...without(k), code: k.code ?? k.restoring.code } : undefined)); cutNow = null; } },
    /** For a key a cut-off restore was about to write: the conflict of the call it brought there is only that. Any other conflict is not. */
    unfinished: (key: string) => cutNow !== null && cutNow.keys.includes(key),
    /** I66: a cut-off restore was to bring the signing key of this contract, and none is here. */
    keyToCome: async (address: string): Promise<boolean> => {
      const a = address.toLowerCase(); if (!await cut() || !cutNow!.keys.includes(`signing-key:${a}`)) return false;
      const m = await vault.signingKeyMeta(a); return !m || m.stateHash === ABSENT;
    },
    get restoringHere() { return restoringHere; },
    stop: () => { stopped = true; clearTimeout(later); },
  };
}
