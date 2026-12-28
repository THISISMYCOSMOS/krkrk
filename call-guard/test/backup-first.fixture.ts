// For test/backup-first.*.ts: the device of deploy.fixture.ts (its process can die before any one of its writes) with a backup store of the app, a file window and a phone's share sheet that can be
// slow, silent, broken or lying; and what the outside saw: whether the envelope that is there at a hand-over holds that very request.
import assert from 'node:assert/strict';
import { ADVICE_CODES } from '../start/advice.ts';
import { autoFolder, type AutoRecord, type AutoStore, type DirHandleLike } from '../start/autofile.ts';
import type { KeptKey, KeyStore } from '../start/place.ts';
import type { BackupNeed, BackupStore, Joined, JoinSpec, StartOptions, StartSession } from '../start/index.ts';
import { openBox } from '../portable/index.ts';
import { Device, type Life, type More } from './deploy.fixture.ts';
import { ADDR, edit, type Hooks, type WorldIo } from './start.fixture.ts';

export const PSID = 'voter', SPEC: JoinSpec = { contractAddress: ADDR, privateStateId: PSID, compiledContract: { name: 'Voting' } }, SPEC2: JoinSpec = { ...SPEC, contractAddress: 'b2'.repeat(32) };
export const MARK = 'the-private-word-of-this-person';

const TRY = /^\{"format":"call-guard-backup","v":2,"try":/;
/** A store as an app would have one. mode: how it answers. */
export class Shelf {
  data = new Map<string, { text: string; version: string }>(); mode: 'up' | 'silent' | 'error' | 'junk' | 'lost answers' = 'up'; slowMs = 0; versions = true; /** Writes whatever ifVersion says: 'null', where it says that nothing is there; 'old', where it names an older version. */ deaf: 'null' | 'old' | undefined; /** The version is made from the text. */ byText: ((text: string) => string) | undefined; n = 0; canDelete = true;
  /** What get() answered, and to which device. */ gave: { to: Life | undefined; text: string }[] = [];
  puts: { by: Life | undefined; id: string; text: string; ok: boolean; /** What was there. */ over: string }[] = []; /** I256: what was written only to see whether it is taken. */ tries = 0; asked = 0; /** Runs inside put(), before anything is compared. */ during: (() => void) | undefined; life: Life | undefined;
  /** Run inside get() and delete(); hold: a write that begins now lands when this resolves. */ getting: ((by?: Life) => void) | undefined; deleting: (() => Promise<void>) | undefined; /** It is gone, and its answer waits. */ deleted: (() => Promise<void>) | undefined; hold: Promise<void> | undefined;
  async turn(): Promise<void> { this.asked++; if (this.slowMs) await new Promise((r) => setTimeout(r, this.slowMs)); if (this.mode === 'silent') await new Promise(() => {}); if (this.mode === 'error') throw new Error('503'); }
  for(life?: Life): BackupStore {
    return {
      get: async (id) => { life?.live(); await this.turn(); this.getting?.(life); life?.live(); if (this.mode === 'junk') return { body: 1 } as any; const x = this.data.get(id); this.gave.push({ to: life, text: x?.text ?? '' }); return x ? { text: x.text, ...(this.versions ? { version: x.version } : {}) } : null; },
      put: async (id, text, o) => {
        life?.step('store put'); const { hold } = this; await this.turn(); this.during?.(); if (hold) await hold;
        const x = this.data.get(id), late = this.versions && o?.ifVersion !== undefined && (x?.version ?? null) !== o.ifVersion && this.deaf !== (o.ifVersion === null ? 'null' : 'old');
        if (TRY.test(text)) this.tries++; else this.puts.push({ by: life, id, text, ok: !late, over: x?.text ?? '' }); if (late) return { ok: false, conflict: true };
        const version = this.byText ? this.byText(text) : `v${++this.n}`; this.data.set(id, { text, version }); life?.step('store put answered');
        if (this.mode === 'junk') return { fine: true } as any; if (this.mode === 'lost answers') throw new Error('connection reset');
        return { ok: true, ...(this.versions ? { version } : {}) };
      },
      ...(this.canDelete ? { delete: async (id: string, o?: { ifVersion?: string }) => { life?.step('store delete'); await this.turn(); await this.deleting?.(); const x = this.data.get(id); if (o?.ifVersion !== undefined && x && x.version !== o.ifVersion) return { ok: false as const, conflict: true as const }; this.data.delete(id); await this.deleted?.(); } } : {}),
    };
  }
  get text(): string { return [...this.data.values()].at(-1)?.text ?? ''; }
}
/** A folder as the browser gives it: what is written to a file appears at close(), all of it or nothing. Devices that have the same one here share it. */
export class Paper {
  files = new Map<string, string>(); /** The file that was written last. */ last = 'none.cgbackup'; permission = 'granted'; onAsk = 'granted'; asked = 0; picked = 0; closed = false; delay = 0; /** What is wrong with the disk it is on: no write, or one that leaves the file as it was; no space; the page dies as the file is put in its place; no answer. */ broken: 'write' | 'loses' | 'full' | 'dies' | 'hangs' | undefined; /** Every text that was put in its place. */ writes: string[] = []; /** Deleted or moved away. */ away = false; /** Runs right after a file took its place. */ during: ((name: string) => void) | undefined; /** Files that cannot be read. */ locked = new Set<string>();
  /** What the browser says at one step of it: to the folders picked up to then (upTo: how many windows were opened), so many times (else always). never: it does not say how it ended. */ odd: { at: 'values' | 'getFileHandle' | 'getFile' | 'text' | 'createWritable' | 'write' | 'close'; name: string; upTo?: number; times?: number; /** This file only. */ of?: string } | undefined;
  /** Instead of onAsk: a person who takes their time. */ ask: (() => Promise<string>) | undefined; /** Which folder each device was given. */ records = new Map<object, AutoRecord | null>(); /** The page that has the handle now. */ life: Life | undefined;
  get text(): string { return this.files.get(this.last) ?? ''; } set text(t: string) { this.files.set(this.last, t); }
  handle(): DirHandleLike {
    const p = this, no = (name: string) => Object.assign(new Error(name), { name }), here = () => { if (p.permission !== 'granted') throw no('NotAllowedError'); if (p.away) throw no('NotFoundError'); };
    const nth = p.picked, odd = (at: NonNullable<Paper['odd']>['at'], of?: string) => { const x = p.odd; if (x?.at === at && (x.of === undefined || x.of === of) && nth <= (x.upTo ?? Infinity) && (x.times ??= Infinity) > 0) { x.times--; throw no(x.name); } };
    return {
      async *values() { here(); if (p.odd?.name === 'never' && nth <= p.odd.upTo!) await new Promise(() => {}); odd('values'); yield { kind: 'directory', name: 'holiday' }; for (const name of [...p.files.keys()]) yield { kind: 'file', name }; },
      async getFileHandle(name, o) {
        here(); odd('getFileHandle'); if (!p.files.has(name)) { if (!o?.create) throw no('NotFoundError'); if (p.broken === 'write') throw no('NoModificationAllowedError'); p.files.set(name, ''); }
        return {
          async getFile() { here(); odd('getFile'); if (p.locked.has(name)) throw no('NotReadableError'); const t = p.files.get(name); if (t === undefined) throw no('NotFoundError'); return { text: async () => { odd('text', name); return t; } }; },
          async createWritable() {
            here(); odd('createWritable'); if (p.broken === 'write') throw no('NoModificationAllowedError'); if (p.broken === 'hangs') await new Promise(() => {}); let next = '';
            return { async write(x) { odd('write'); if (p.broken === 'full') throw no('QuotaExceededError'); next += String(x); }, async close() { if (p.delay) await new Promise((r) => setTimeout(r, p.delay)); p.life?.step('file close'); here(); odd('close'); if (p.broken === 'dies') throw new Error('the page died'); if (p.broken === 'loses') return; p.files.set(name, next); p.last = name; p.writes.push(next); p.during?.(name); } };
          },
        };
      },
      async removeEntry(name) { here(); if (!p.files.delete(name)) throw no('NotFoundError'); },
      queryPermission: async () => p.permission, async requestPermission() { p.asked++; return p.permission = p.ask ? await p.ask() : p.onAsk; },
    };
  }
  /** who: the device, when several share this one (its `made`: it is the same one after its process died). */
  file(life?: Life, who: object = this) {
    const p = this; p.life = life;
    const store: AutoStore = { async get() { life?.live(); return p.records.get(who) ?? null; }, async set(r) { life?.step('handle record'); p.records.set(who, r); } };
    return autoFolder(store, async () => { p.picked++; if (p.closed) throw Object.assign(new Error('closed'), { name: 'AbortError' }); return p.handle(); });
  }
}

/** For a store that says nothing: how long it is waited for. */
export const QUICK: More = { timing: { fileMs: 500, laterMs: 60 } };

export type Page = StartSession & { notices: (string | null)[]; texts: string[]; needs: BackupNeed[] };
/** The outside of one person: devices, one shelf, and what every hand-over found there. */
export class Person {
  io: WorldIo; shelf = new Shelf(); /** I205: what this person does when a request waits for its file: presses the button and saves it, or nothing. */ saves = true; files: string[] = []; codes = new Set<string>(); keys = new Map<Device, KeptKey | null>(); /** Every request the wallet was handed: whether the envelope there held it at that moment. */ went: { tx: string; held: Promise<boolean>; file: boolean }[] = [];
  constructor(io: WorldIo) { this.io = io; }
  /** The envelope there, opened with a code of this person, holds this transaction as one that is going. */
  async holds(text: string, tx: string): Promise<boolean> {
    if (!text) return false;
    for (const code of this.codes) try { const { payload } = await openBox(text, code); return [...payload.journal, ...(payload.deployments ?? []), ...(payload.requests ?? [])].some((e) => e.txIds?.includes(tx) && (e.phase === 'submitting' || e.phase === 'submitted')); } catch { /* another code */ }
    return false;
  }
  async open(d: Device, o: { hooks?: Hooks; store?: boolean; paper?: Paper; opts?: Partial<StartOptions>; more?: More } = {}): Promise<Page> {
    const notices: (string | null)[] = [], texts: string[] = [], needs: BackupNeed[] = [], hooks = o.hooks ?? {}, was = hooks.beforeSubmit;
    hooks.beforeSubmit = (sent) => { const now = this.io.read(); if (sent && (now.landed[sent.id] || (sent.ttl ?? Infinity) < now.chainTime)) { was?.(sent); return; } /* (the same bytes once more, and they are in a block already or their time is over: no node takes them, and no envelope has to say that they go) */ const texts = o.paper ? [...o.paper.files.values()] : [o.store === false ? this.files.at(-1) ?? '' : this.shelf.text], tx = d.life.handing; this.went.push({ tx, held: Promise.all(texts.map((t) => this.holds(t, tx))).then((x) => x.includes(true)), file: !!o.paper }); was?.(sent); };
    const keys: KeyStore = { get: async () => { d.life.live(); return this.keys.get(d) ?? null; }, set: async (k) => { d.life.step('key'); this.keys.set(d, k); } };
    const s = await d.open(hooks, { keys, ...(o.paper ? { autoFile: o.paper.file(d.life, d.made) } : {}), ...o.more, timing: { waitMs: 1_500, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: 60_000, refusedSettleMs: 5, fileMs: 5_000, laterMs: 3_000, retryMs: 40, tidyMs: 10, ...o.more?.timing },
      opts: { backup: 'first', onBackupNeeded: (n) => { needs.push(n); if (n.cancel && this.saves) void s.setUpBackup({ saveFile: async (f) => { this.files.push(await f.text()); } }); }, onBackup: (a) => { notices.push(a?.code ?? null); texts.push(a?.text ?? ''); }, ...(o.store === false || o.paper ? {} : { backupStore: this.shelf.for(d.life) }), ...o.opts } });
    return Object.assign(s, { notices, texts, needs });
  }
  /** Every request that went was in the envelope that was there. */
  async allHeld(): Promise<number> { for (const w of this.went) assert.ok(await w.held, `transaction ${w.tx.slice(0, 8)} went to the wallet before its envelope was there`); return this.went.length; }
  /** As the START screen does it: set up, look at the code, hide it, answer. */
  async ready(s: Page, o?: Parameters<StartSession['setUpBackup']>[0]): Promise<string> {
    const b = await s.setUpBackup(o); assert.ok(b.ok, `${b.advice.code}: ${b.advice.text} ${String((b as any).error ?? '')}`); if (!b.ok) throw 0; this.codes.add(b.code);
    if (!b.confirmed) { const q = s.codeQuestion(); assert.ok(q.group >= 1 && q.group <= 6); const c = await s.confirmCode(b.code.split('-')[q.group - 1]); assert.ok(c.ok, c.advice.text); }
    return b.code;
  }
}
export type Call = Record<string, (...a: unknown[]) => Promise<any>>;
export const fresh = async (s: StartSession, spec = SPEC): Promise<Call> => { const j = await s.joinAsNew(spec, { votes: 0, secret: MARK }); assert.ok(j.ok, (j as any).advice?.text); return (j as { contract: Joined }).contract.callTx as Call; };
export const join = async (s: StartSession, spec = SPEC): Promise<Call> => { const j = await s.join(spec); assert.ok(j.ok, `${(j as any).advice?.code} ${String((j as any).error)}`); return (j as { contract: Joined }).contract.callTx as Call; };
export const state = (s: StartSession, spec = SPEC) => s.vault.forContract(spec.contractAddress).get(spec.privateStateId!) as Promise<any>;
/** How many times longer a moment is (SLOW=, test/situations.x.ts). */ export const pace = { times: 1 };
export const wait = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms * pace.times); });
export const until = async (what: string, f: () => boolean | Promise<boolean>, ms = 60_000) => { for (const end = performance.now() + ms * pace.times; performance.now() < end;) { if (await f()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail(`never: ${what}`); };
/** What one press said: [ok, status, code, sendAgain, backup]. */
export const said = (r: any): string => (r.ok ? `ok${r.backup ? ` ${r.backup}` : ''}` : `${r.status} ${r.advice.code}${r.sendAgain ? ' again' : ''}${r.backup ? ` ${r.backup}` : ''}`);
/** A person who read that this device comes from an older backup, has done nothing since, and presses again (I273). */
export const after = async (press: () => Promise<any>): Promise<any> => { const r = await press(); if (r.advice?.code !== 'backup-gap') return r; assert.deepEqual([r.ok, r.status, r.sendAgain], [false, 'not-sent', false]); assert.match(plain(r.advice.text), /made on .*press again/); return press(); };
export const plain = (text: string) => { assert.ok(text.length > 10 && !/[\n{}]/.test(text), text); return text; };
export { ADVICE_CODES, Device, edit };
