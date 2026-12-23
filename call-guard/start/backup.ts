// call-guard/start: the device's backup (INVARIANTS I51-I53). ./portable makes and reads the file (a sealed envelope around
// the official exports, points, open calls); this file only decides what the start path does with it, so that an app has two
// buttons and one sentence each:
//   makeBackup()              everything this device holds, sealed with this device's recovery code
//   restoreBackup(file, code) portable's verdicts as they are: it never overwrites a newer or parted state, and asks nothing
//   onBackup(advice | null)   whether the last file made or restored here still holds everything stored here
// "Holds everything" is all that can be known: a file was made. Whether the person saved it, and wrote the code down, is not
// known here, and no text says "you are backed up" (advice.ts).
//
// The recovery code: drawn once per install, on the first backup, and kept in the vault (Vault.record: encrypted with the
// store's password, which on this path is the device secret kept beside it: whoever can run code on this origin or read this
// browser profile can read the code, as they can read the states themselves). Every makeBackup() gives the same code. A device
// without one takes over the code it restores with, so one person has one code across devices; a device that has handed out
// its own keeps it. It is never derived from the device secret (a file must open without this device), and never in an error,
// an event, an advice text, the journal or a file.
import { exportBackup, importBackup, fromVault, ImportOfflineError, PortableConfigError, type AnchorReader, type ExportResult, type GuardLike, type ImportReport, type ImportRow } from '../portable/index.ts';
import { lockKeyOf, type EntryInfo, type JournalStore } from '../src/browser.ts';
import { OPAQUE, ABSENT, type LockManagerLike, type Vault } from '../vault/index.ts';
import { backupAdvice, codeOfCause, NOTE, SAY, type Advice, type AdviceCode, type AdviceContext } from './advice.ts';
import { drawCode, readCode } from './code.ts';

/** ok: save `file` and show `code` to the person; `advice` says so. ok: false: no file, `advice` is what to do. */
export type BackupResult =
  | { ok: true; file: File; /** The recovery code of this device's files. For the screen only: do not log it or send it anywhere. */ code: string; advice: Advice }
  | { ok: false; advice: Advice; error?: unknown };
/** ok: this device now holds everything the file holds, or something later of the same history. `report`: portable's rows, for a log (state hashes, no states, no code). */
export interface RestoreResult { ok: boolean; advice: Advice; report?: ImportReport; error?: unknown }

/** What the vault keeps for this file (Vault.record 'backup'). */
interface Kept {
  v: 1;
  /** This device's recovery code. */
  code?: string;
  /** The last file made or restored here: per key the state hashes it holds or leads to. */
  holds?: Record<string, string[]>;
  /** Set while a restore writes; still there when no restore runs: it was cut off. The code goes with it, so that the device does not draw another one after such a cut. */
  restoring?: { code: string };
}
type Held = Record<string, string[]>;
type Say = { code: AdviceCode; what?: keyof typeof SAY; notes?: (keyof typeof NOTE)[] };

export interface BackupDeps {
  name: string; networkId: string; era?: string;
  vault: Vault; journal: JournalStore; locks: LockManagerLike;
  guard: Omit<GuardLike, 'pending'> & { pending(): Promise<{ entries: ReadonlyArray<EntryInfo>; unreadable: ReadonlyArray<{ key: string }> }> };
  /** Where the network is read (portable's anchor). */
  anchor: { indexerUri: string } | { anchor: AnchorReader };
  ctx: AdviceContext;
  /** Acknowledges the refused calls that landed on these slots (I35): the result of this restore tells the person. */
  tell: (slots: string[]) => Promise<void>;
  /** Contracts (lower-case addresses) this page asked for and found no state of. */
  missing: ReadonlySet<string>;
  onBackup?: (advice: Advice | null) => void;
}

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
const fileName = (name: string, d: Date) => { const p = (n: number) => String(n).padStart(2, '0'); return `${name}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.cgbackup`; };
const isKey = (r: ImportRow) => r.target?.signingKey === true;
const holdsOf = (rows: ImportRow[]): Held => Object.fromEntries(rows.filter((r) => r.key && r.backup).map((r) => [r.key!, [r.backup!.stateHash, ...(r.carriedHash ? [r.carriedHash] : [])]]));

/**
 * One recommendation for a whole import, the worst row first. The states decide; a signing key that was not replaced is
 * told beside it. mark: what becomes of the "restore is running" mark (Kept.restoring): 'none' the restore came to its end;
 * 'stays' a part of the backup is on the device and the rest is not; 'before' this file did nothing, so an earlier restore
 * that was cut off is still cut off.
 */
export function sayOfReport(report: ImportReport): Say & { ok: boolean; mark: 'none' | 'stays' | 'before' } {
  const no = (code: AdviceCode, what?: keyof typeof SAY, mark: 'none' | 'stays' | 'before' = 'before') => ({ ok: false, mark, code, ...(what ? { what } : {}) });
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
  const busy = judged.filter((r) => r.verdict === 'busy').map((r) => r.why);
  if (busy.includes('other-network')) return no('store-other-network');
  if (busy.includes('entry-unreadable')) return no('unreadable');
  if (busy.includes('era') || busy.includes('no-point')) return no('app-config');
  if (busy.includes('tell-first')) return no('refused-landed', 'refusedLandedFirst');
  if (busy.length) return no('previous-call-open', 'restoreHeld');
  if (judged.some((r) => r.verdict === 'diverged' || r.verdict === 'unknown' || r.verdict === 'foreign' || r.needs === 'allowDelete')) return no('backup-parted', undefined, 'none');
  const notes: (keyof typeof NOTE)[] = [
    ...(states.some((r) => r.verdict === 'carried' && r.outcome !== 'stored' && r.outcome !== 'dropped') ? ['underWay' as const] : []),
    ...(rows.some((r) => isKey(r) && (r.verdict === 'diverged' || r.verdict === 'unknown')) ? ['otherKey' as const] : []),
  ];
  const code = judged.some((r) => r.verdict === 'fresh' || r.verdict === 'newer' || r.verdict === 'carried') ? 'restored' : judged.some((r) => r.verdict === 'older') ? 'backup-older' : 'backup-same';
  return { ok: true, mark: 'none', code, notes };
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

  let cutNow = false, restoringHere = false;
  /** A restore was cut off before its end (a mark, and nobody is restoring). */
  async function cut(): Promise<boolean> {
    try { cutNow = !!(await read())?.restoring && await locks.request(LOCK, { mode: 'shared', ifAvailable: true }, async (lock) => !!lock); } catch { cutNow = false; }
    return cutNow;
  }

  /** Every private state and signing key stored here, by key, with its hash. Removed ones are not there. */
  async function stored(): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    for (const e of (await vault.list()).entries) { const m = await vault.meta(e.contractAddress, e.privateStateId); if (m && m.stateHash !== ABSENT) out.set(e.key, m.stateHash); }
    for (const a of await vault.listSigningKeys()) { const m = await vault.signingKeyMeta(a); if (m && m.stateHash !== ABSENT) out.set(`signing-key:${a}`, m.stateHash); }
    return out;
  }
  const holdsAll = (holds: Held, now: Map<string, string>) => [...now].every(([k, h]) => h === OPAQUE || (Object.hasOwn(holds, k) && holds[k].includes(h)));

  // ---- the notice. Beside the calls, never in their way: started, not awaited; one look at a time; told again only when
  // what is stored or what to say changed.
  let told = '', looking = false, again = false, stopped = false;
  function look(): void {
    if (!d.onBackup || stopped) return;
    if (looking) { again = true; return; }
    looking = true;
    void (async () => {
      do {
        again = false;
        try {
          const now = await stored();
          const holds = (await read())?.holds;
          const code: AdviceCode | null = await cut() ? 'restore-unfinished' : !now.size ? null : !holds ? 'backup-missing' : holdsAll(holds, now) ? null : 'backup-stale';
          const sig = code === null ? '' : `${code} ${[...now].flat().join(' ')}`;
          if (sig !== told && !stopped) { told = sig; try { d.onBackup!(code === null ? null : say({ code })); } catch { /* an app handler must not stop this */ } }
        } catch { /* the store cannot be read now: looked at again after the next call */ }
      } while (again && !stopped);
      looking = false;
    })();
  }

  /** What to say about keys that are not in the file: a call that settles by itself, or something that waiting does not end. */
  async function whyLeftOut(skipped: ExportResult['skipped']): Promise<Say & { forGood: boolean }> {
    const p = await d.guard.pending(), left = new Set(skipped.filter((s) => s.reason === 'busy').map((s) => s.key));
    if (p.unreadable.some((u) => left.has(lockKeyOf(u.key)))) return { code: 'unreadable', forGood: true };
    if (!left.size || (await vault.list()).unreadable.some((k) => left.has(k))) return { code: 'backup-failed', what: 'notForBackup', forGood: true };
    const here = (await vault.network()).current?.genesis;
    if (here && p.entries.some((e) => left.has(e.key) && typeof e.network === 'string' && e.network.toLowerCase().replace(/^0x/, '') !== here)) return { code: 'other-network', forGood: true };
    return { code: 'previous-call-open', what: 'backupHeld', forGood: false };
  }

  async function makeBackup(): Promise<BackupResult> {
    try {
      return await locks.request(LOCK, { mode: 'shared' }, async (): Promise<BackupResult> => {
        let k = await read(), code = '', r: ExportResult, left: (Say & { forGood: boolean }) | null;
        do {
          code = k?.code ?? k?.restoring?.code ?? (code || await drawCode());
          r = await exportBackup({ password: code, vault: port, journal: d.journal, networkId: d.networkId, ...d.anchor, includeSigningKeys: true, app: d.name });
          left = r.skipped.length ? await whyLeftOut(r.skipped) : null;
          if (!r.held.some((h) => !h.key.startsWith('signing-key:'))) {
            // a file without any state would only look like a backup. No file, so no code either: a device that never handed one
            // out takes over the one it restores with
            if (left) return { ok: false, advice: say(left) };
            if (!r.held.length) return { ok: false, advice: say({ code: 'state-missing', what: 'nothingToBackUp' }) };
          }
          const holds = Object.fromEntries(r.held.map((h) => [h.key, h.hashes]));
          k = await keep((c) => (c.code && c.code !== code ? undefined : { ...c, code, holds })); // kept before the file is handed out; a cut-off restore stays cut off
        } while (k!.code !== code); // another tab made the first file meanwhile: once more, with its code
        const file = new File([r.file], fileName(d.name, new Date()), { type: 'application/octet-stream' });
        const untold = (await d.guard.pending()).entries.some((e) => e.landed !== undefined && r.held.some((h) => h.key === lockKeyOf(e.key)));
        return { ok: true, file, code, advice: say({ code: left ? 'backup-partial' : 'backup-made', ...(left?.forGood ? { what: 'partialForGood' as const } : {}), notes: untold ? ['untold'] : [] }) };
      });
    } catch (error) { return { ok: false, advice: say({ code: codeOfCause(error) ?? 'backup-failed' }), error }; }
    finally { look(); }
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
        await keep((k) => ({ ...k, restoring: { code } }));
        restoringHere = true;
        let mark: 'none' | 'stays' | 'before' = 'stays';
        try {
          const report = await importBackup(text, { password: code, vault: port, guard: d.guard, networkId: d.networkId, ...d.anchor, ...(d.era ? { era: d.era } : {}) });
          const s = sayOfReport(report);
          mark = s.mark;
          if (s.what === 'refusedLandedFirst') await d.tell(report.rows.filter((r) => r.why === 'tell-first').map((r) => r.key!));
          if (!s.ok) return { ok: false, advice: say(s), report };
          const holds = holdsOf(report.rows), now = await stored();
          const k = (await keep((c) => ({ ...without(c), code: c.code ?? code, holds: !c.holds || holdsAll(holds, now) ? holds : c.holds })))!;
          // the file of another app or another contract: brought in, but what this page needs is still not here
          if (s.code === 'restored' && d.missing.size && !report.rows.some((r) => !isKey(r) && d.missing.has(r.target!.contractAddress.toLowerCase()))) s.what = 'restoredOther';
          return { ok: true, advice: say({ ...s, notes: [...s.notes!, ...(s.code === 'restored' && k.code !== code ? ['ownCode' as const] : [])] }), report };
        } catch (error) {
          if (error instanceof ImportOfflineError || error instanceof PortableConfigError) mark = 'before'; // thrown before anything is written
          throw error;
        } finally {
          restoringHere = false;
          if (mark !== 'stays') await keep((k) => (k.restoring ? { ...without(k), ...(mark === 'before' && before ? { restoring: before } : {}) } : undefined));
        }
      });
    } catch (error) { return { ok: false, advice: say({ code: codeOfCause(error) ?? 'restore-unfinished' }), error }; }
    finally { look(); }
  }

  return {
    makeBackup, restoreBackup, look, cut,
    /** A call of this path: while it runs no restore starts, and it waits for one that is running. */
    during: <T>(fn: () => Promise<T>): Promise<T> => locks.request(LOCK, { mode: 'shared' }, fn),
    /** The person goes on without the cut-off restore (joinAsNew). */
    goOn: async () => { if (cutNow) { await keep((k) => (k.restoring ? { ...without(k), code: k.code ?? k.restoring.code } : undefined)); cutNow = false; } },
    /** For the entries of a restore that is not finished: their conflict is only that. */
    get unfinished() { return cutNow; },
    get restoringHere() { return restoringHere; },
    stop: () => { stopped = true; },
  };
}
