// call-guard/start: a place for the backups: the app's own store (StartOptions.backupStore; INVARIANTS I163, I164) or a folder (autofile.ts, I290-I293). The
// same sealed file as everywhere else, put where the recovery code alone finds it. What this device did not write last is not written over. An app's store
// is not trusted with anything but keeping: it sees sealed text and an id made from the code, never the code, the wallet account or the device.
import type { Writer } from '../portable/index.ts';
import { UNREAD, type AutoState } from './autofile.ts';

/**
 * What an app gives: two functions over its own server (docs/BACKUP-STORE.md has one). version: anything that changes with every write (an ETag). With it a write that comes
 * too late is refused by the store (put: ifVersion; null: nothing may be there yet). I209: a store whose get() gives none, or whose put() writes all the same, is refused at the first
 * backup ('app-config', the error says which): two devices that write in the same moment would lose one of the two, and nobody would know. put() may leave it out: get() is asked then.
 */
export interface BackupStore {
  get(id: string, opts?: By): Promise<{ text: string; version?: string; /** apart: what lies beside the file of this device (text: '' when that one is not there). */ beside?: { name: string; text: string }[] } | null>;
  put(id: string, text: string, opts?: { ifVersion?: string | null } & By): Promise<{ ok: true; version?: string } | { ok: false; conflict: true }>;
  /** ifVersion: only while that version is there; a store that finds another one answers { ok: false, conflict: true } and deletes nothing. */
  delete?(id: string, opts?: { ifVersion?: string } & By): Promise<void | { ok: true } | { ok: false; conflict: true }>;
  /** Only folderStore(): the other .cgbackup files whose name has `part` in it (I331: 0.1.x called its files after the four characters of the code alone). */
  named?(part: string, but: string): Promise<string[]>;
  /** Only folderStore(): each device has a file of its own there. An app's store has one place for an id, and is never told which device asks. */
  apart?: true;
}
export interface By { by?: string }

/** I902: what a page sees of its machine and keeps seeing. Coarse: two machines of one kind are not told apart (docs/LIMITS.md). The version of the browser and the screen change by themselves, so they are not in it. */
export const browserMachine = (): string | undefined => {
  const n = (globalThis as { navigator?: { userAgentData?: { platform?: unknown }; platform?: unknown; hardwareConcurrency?: unknown; deviceMemory?: unknown } }).navigator; if (!n) return undefined;
  const sees = [n.userAgentData?.platform ?? n.platform, n.hardwareConcurrency, n.deviceMemory]; return sees.every((x) => x === undefined) ? undefined : sees.map((x) => String(x ?? '')).join(' ');
};

/** How many entries `sent` has: "<hash> <its own number, 0 for one it took over>", the last one first. */
export const SENT = 16;
export const hashIn = (x: string) => x.split(' ')[0], numberIn = (x: string) => Number(x.split(' ')[1] ?? 0);
/**
 * I291: whoever has this name, sent these and took over from these has everything that the envelope w holds. Numbers of one device only are compared. The same name and not among
 * what was sent: so old that it dropped out of that list, or a copy of this browser profile (or a later state of it) wrote it.
 */
export function knows(me: { device?: string; sent?: readonly string[]; past?: Record<string, number> }, w: Pick<Writer, 'device' | 'n' | 'last'>, hash: string): boolean {
  const sent = me.sent ?? []; if (sent.some((x) => hashIn(x) === hash)) return true; if (w.device !== me.device) return (w.last ?? w.n) <= (me.past?.[w.device] ?? 0);
  const own = sent.map(numberIn).filter((n) => n > 0); return sent.length >= SENT && own.length > 0 && w.n < Math.min(...own);
}
/** past after one more was taken over: what that one had taken over is taken over with it. */
export const after = (past: Record<string, number> | undefined, w: Pick<Writer, 'device' | 'n' | 'past'>): Record<string, number> => {
  const out = { ...past }; for (const [d, n] of [...Object.entries(w.past ?? {}), [w.device, w.n] as const]) out[d] = Math.max(n, out[d] ?? 0); return out;
};

const ABC = '0123456789abcdefghjkmnpqrstvwxyz'; // the letters of the code (code.ts), in lower case for a URL
const sha = async (s: string) => new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const hashOf = async (s: string) => Array.from(await sha(s), (b) => b.toString(16).padStart(2, '0')).join('');
/** Where the envelopes of a code are, 52 letters: 120 random bits behind a hash, so nobody guesses it and nobody gets the code from it. Its own prefix: not the label in a file name, not the key. */
export async function storeId(app: string, networkId: string, code: string): Promise<string> {
  return letters(await sha(`call-guard store id 1:${app}:${networkId}:${code}`));
}
const letters = (h: Uint8Array) => { let bits = ''; for (const b of h) bits += b.toString(2).padStart(8, '0'); return bits.padEnd(260, '0').match(/.{5}/g)!.map((x) => ABC[parseInt(x, 2)]).join(''); };
/** What is written to see whether a place takes it (I256). It says of itself that it is no backup: nothing opens it, and no code is asked for it. */
export const tryText = (/** I772: how long it is to be, at least. */ size = 0) => { const t = { format: 'call-guard-backup', v: 2, try: globalThis.crypto.randomUUID() }, n = size - JSON.stringify({ ...t, pad: '' }).length; return JSON.stringify(n > 0 ? { ...t, pad: '0'.repeat(n) } : t); };

/** The store did not answer in time, or answered something that is no answer. */
export class StoreError extends Error { constructor(why: string, cause?: unknown) { super(`call-guard/start: backupStore: ${why}`, { cause }); this.name = 'StoreError'; } }
/** I209: the store does not keep two devices apart. For the app's developer, not for later. */
export class StoreUnfitError extends StoreError { constructor(why: string, so = 'two devices that write at the same moment would lose one backup, unseen') { super(`${why}: ${so} (docs/BACKUP-STORE.md)`); this.name = 'StoreUnfitError'; } }
/** Its answers, each within ms: nothing waits for a server that says nothing. */
export function asked(store: BackupStore, ms: number, by: () => Promise<string | undefined> = async () => undefined) {
  /** (I335: asked before: when this device cannot be read, that is no word about the store) */
  const own = async <T>(run: (me: By) => Promise<T>): Promise<T> => { const b = store.apart ? await by() : undefined; return run(b === undefined ? {} : { by: b }); };
  /** after: an answer came all the same, after it was given up. */
  const inTime = async <T>(what: string, run: () => Promise<T>, after?: () => void): Promise<T> => {
    let t: ReturnType<typeof setTimeout> | undefined; const p = Promise.resolve().then(run);
    try { return await Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => { no(new StoreError(`${what} did not answer in ${ms} ms`)); if (after) p.then(after, after); }, ms); })]); }
    catch (e) { throw e instanceof StoreError ? e : new StoreError(`${what} failed`, e); } finally { clearTimeout(t); }
  };
  const versionOf = (x: { version?: unknown }) => (typeof x.version === 'string' ? x.version : undefined);
  return {
    get: (id: string) => own((me) => inTime('get()', async () => {
      const x = await (store.apart ? store.get(id, me) : store.get(id)) as unknown; if (x === null || x === undefined) return null;
      if (typeof (x as { text?: unknown }).text !== 'string') throw new StoreError('get() gave neither null nor { text }');
      return { text: (x as { text: string }).text, version: versionOf(x as object), beside: store.apart ? (x as { beside: { name: string; text: string }[] }).beside : [] };
    })),
    put: (id: string, text: string, ifVersion: string | null | undefined, after?: () => void) => own((me) => inTime('put()', async () => {
      const r = await store.put(id, text, { ...(ifVersion === undefined ? {} : { ifVersion }), ...me }) as { ok?: unknown; conflict?: unknown; version?: unknown } | undefined;
      if (r?.ok === true) return { ok: true as const, version: versionOf(r) };
      if (r?.ok === false && r.conflict === true) return { ok: false as const };
      throw new StoreError('put() gave neither { ok: true } nor { ok: false, conflict: true }'); // taken for "not written": never for a write
    }, after)),
    /** false: something else is there than that version. */
    delete: store.delete ? (id: string, ifVersion: string | undefined) => own((me) => inTime('delete()', async () => { const r = await store.delete!(id, { ...(ifVersion === undefined ? {} : { ifVersion }), ...me }) as { ok?: unknown } | undefined; return r?.ok !== false; })) : undefined,
  };
}

/** gone: nothing is there, and something of this device was: another device can have gone on from it. */
export type StoreState = AutoState | 'gone';
export interface StoreFileDeps {
  store: BackupStore; ms: number;
  /**
   * What this device has noted, read once. id: the place. there: something of this device was seen there, or the store said that it has it. sent: the hashes of what this device put
   * there or took over from there, the last one first. known: the hash of the one it knows the contents of.
   */
  noted: () => Promise<{ id: string | null; there: boolean; sent: readonly string[]; known?: string }>;
  /** I290: whose file it is, where each device has its own. */ by?: () => Promise<string | undefined>;
  /** One more that was sent, with its number, written down before it is put; and that something of this device is there. */
  sending: (hash: string, n: number) => Promise<void>; there: () => Promise<unknown>;
  /**
   * Text this device has no hash of. 'old': its own, one from before it took over, or, in an app's store, nothing this account's code opens: it may be written over. 'moved': id() or by()
   * name another place now. 'unread': beside this device's file, and nobody can say what is in it (I293). name: only of what lies beside it.
   */
  whose: (text: string, hash: string, name?: string) => Promise<'old' | 'other' | 'moved' | 'unread'>;
  /** A write that was given up came in all the same: look again. */
  late: () => void;
}
export type StoreFile = {
  state(): Promise<StoreState>;
  /** The same, and the store is asked whatever this page knows. A write that goes meanwhile goes by what was known (the store compares), and what it learns is the later word. */
  ask(): Promise<StoreState>;
  /** true: it is there now. other, gone: what was found in its place; nothing was written. n: the number of this envelope. */
  write(text: string, n: number): Promise<boolean | 'other' | 'gone'>;
  /** Forget what this page knows of it: the next look asks the store. */
  again(): void;
  /** The hash of what the last 'other' was said of. */
  found(): string | undefined;
  /** I293: which files beside this device's the last look could not read ('': none). */
  unread(): string;
  /** I760: their names. */
  odd(): readonly string[];
  /** I209: why this store cannot be used at all. */
  unfit(): StoreUnfitError | undefined;
  /** I256: one write at a place of its own, read back and taken away again. Throws when this store does not keep what it is given. size: a text of that length (I772). */
  tries(size?: number): Promise<void>;
  /** Takes away what is there when it is not another device's. undefined: the app gave no delete(). */
  drop?(/** I880: only what is under this id; 'moved': the device has another one by now, and nothing was taken away. */ of?: string): Promise<true | 'other' | 'gone' | 'moved'>;
};
/**
 * One place, for this device. state() asks the store once per page and then goes by the answers to its own writes; again() makes
 * it ask once more. 'empty' is also a text of this device that it does not know the contents of any more: an older one came back, or it died before it noted them.
 */
export function storeFile(d: StoreFileDeps): StoreFile {
  const at = asked(d.store, d.ms, d.by);
  /** The store was asked whether it compares versions. */
  let heeds = false;
  type Seen = { version: string | null | undefined; state: 'on' | 'empty' };
  let seen: Seen | null = null, other: string | undefined, unread = '', names: string[] = [], unfit: StoreUnfitError | undefined, /** Counts the writes, as they begin and end. */ turn = 0;
  const refuse = (why: string, so?: string) => (unfit = new StoreUnfitError(why, so)), NO_VERSION = 'get() gave a text without its version (a server on another address has to send Access-Control-Expose-Headers: ETag)';
  /** I209, I256: right after the first write at a place, with what is not true any more: a store that compares says no, and what it has is what it was given. is: the version it said. */
  const holds = async (id: string, text: string, is: string | undefined, more = 2): Promise<string> => {
    const [again, x] = await Promise.all([at.put(id, text, null).catch(() => null), at.get(id)]);
    if (again?.ok && more) return holds(id, text, again.version, more - 1); // I701: another device can have taken it away between the two. It is there again now, so a store that compares says no to the next one; one that does not says yes each time
    const version = x?.version; if (x && version === undefined) throw refuse(NO_VERSION); if (again?.ok) throw refuse('put() wrote although ifVersion was null and something was there');
    if (!x) throw new StoreError('get() found nothing where put() had just written'); if ((is === undefined || version === is) && x.text !== text) throw refuse('get() gives back another text than put() was given', 'nothing could be restored from it');
    return version!;
  };
  const look = async (): Promise<Seen | 'off' | 'other' | 'gone'> => {
    if (unfit) throw unfit; // (for as long as the page is open)
    const began = turn, learn = <T extends Seen | null>(x: T): T => { if (began === turn) seen = x; return x; };
    const { id, there } = await d.noted(); if (id === null) return 'off'; // (there: before the store is asked: what another tab puts there meanwhile was not lost)
    const x = await at.get(id).catch((e) => { learn(null); throw e; }); if (!x) { unread = ''; names = []; if (there && !d.store.apart) { learn(null); return 'gone'; } return learn({ version: null, state: 'empty' }); } // (nobody else takes away a file of this device's own)
    if (x.version === undefined) throw refuse(NO_VERSION);
    const { sent, known } = await d.noted(), odd: string[] = [], of: string[] = []; let mine = '';
    if (d.store.apart && x.text === UNREAD) throw new StoreError('the file of this device cannot be read now'); // (I316: not taken for another's, or each try would leave one more file)
    for (const b of [{ text: x.text, name: undefined }, ...x.beside]) {
      const h = await hashOf(b.text); if (b.name === undefined) { if (!b.text && d.store.apart) continue; mine = h; } if (sent.includes(h)) continue;
      const w = await d.whose(b.text, h, b.name); if (w === 'moved') return look(); if (w === 'unread') { odd.push(await hashOf(`${b.name} ${h}`)); of.push(b.name!); } if (w === 'other') { learn(null); other = h; return 'other'; }
    }
    unread = odd.join(' '); names = of; if (!there && sent.includes(mine)) await d.there();
    return learn({ version: x.version, state: mine && known === mine ? 'on' : 'empty' });
  };
  const del = at.delete, ask = async () => { const s = await look(); return typeof s === 'string' ? s : s.state; };
  return {
    ask,
    again: () => { seen = null; }, found: () => other, unread: () => unread, odd: () => names, unfit: () => unfit,
    async state() { return !seen ? ask() : (await d.noted()).id === null ? 'off' : seen?.state ?? ask(); },
    async write(text, n) {
      const { id } = await d.noted(); if (id === null) return false; if (unfit) throw unfit;
      const h = await hashOf(text);
      for (let i = 0; i < 3; i++) {
        const now = seen && seen.version !== undefined ? seen : await look(); if (typeof now === 'string') return now === 'off' ? false : now;
        const { version } = now; seen = null; turn++; // whatever happens now, only an answer says what is there
        await d.sending(h, n);
        try {
          const r = await at.put(id, text, version, () => d.late());
          if (!r.ok) continue;
          let is = r.version; if (is === undefined) { const x = await look(); if (typeof x === 'string') return x === 'off' ? false : x; is = x.version ?? undefined; }
          // I209: the same text once more, with what is not true any more. Once here for "nothing is there", and once in each page for the version just replaced (nobody waits for that one)
          if (version === null) await holds(id, text, is);
          else if (!heeds && version !== is) { heeds = true; void at.put(id, text, version).then((x) => { if (x.ok) refuse('put() wrote although ifVersion was an older one'); }, () => { heeds = false; }); }
          seen = { version: is, state: 'on' }; turn++; await d.there(); return true;
        } catch (e) { seen = null; throw e; }
      }
      return false;
    },
    async tries(size) {
      const { id: of } = await d.noted(); if (of === null) return; if (unfit) throw unfit; const text = tryText(size), id = letters(await sha(`call-guard store try 1:${of}${d.store.apart ? '' : ` ${text}`}`)); /* I701: in an app's store a place for this one try: two devices with one code would take away what the other one looks for */
      for (let i = 0, over: string | null = null; i < 3; i++) {
        const r = await at.put(id, text, over); if (r.ok) { const is = await holds(id, text, r.version); if (del) await del(id, is).catch(() => {}); return; }
        const was = await at.get(id); if (was && was.version === undefined) throw refuse(NO_VERSION); over = was?.version ?? null; // (one from an earlier try, in a store that deletes nothing)
      }
      throw new StoreError('put() said three times that something else is there');
    },
    ...(del ? { async drop(of) {
      const id = of ?? (await d.noted()).id!;
      for (let i = 0; i < 3; i++) {
        const now = await look(); if (of !== undefined && (await d.noted()).id !== of) return 'moved'; if (typeof now === 'string') return now === 'off' ? true : now;
        seen = null; if (now.version === null || await del(id, now.version)) return true;
      }
      throw new StoreError('delete(): what is there changes all the time');
    } } : {}),
  };
}

/** The key of this account's envelopes, so that no request waits for its 600,000 rounds again (I160). It cannot be read out of the CryptoKey. of: which code it is of (a hash). */
export interface KeptKey { id: string; salt: string; key: CryptoKey }
export interface KeyStore { get(): Promise<KeptKey | null>; set(k: KeptKey | null): Promise<unknown> }
export const memoryKeys = (): KeyStore => { let k: KeptKey | null = null; return { get: async () => k, set: async (x) => { k = x; } }; };
