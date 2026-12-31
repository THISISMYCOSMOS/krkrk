// For test/stress/chaos.ts: one story, told and judged. A story is data (people, and events with their times), so a red one can be told again and made smaller. The person does
// what the sentences say and nothing else. What must hold is read off the ledger of chain.ts and off the log inside the stored state; nothing the product says is taken for true.
import { openBox } from '../../portable/index.ts';
import { keyring, readStates } from '../../portable/official.ts';
import { ADVICE_CODES } from '../../start/advice.ts';
import type { Recovery } from '../../start/index.ts';
import { VaultUnreadOverwriteError } from '../../vault/index.ts';
import { withStage } from '../../vault/stage.ts';
import { rawVault } from '../start.fixture.ts';
import { bare, hex32, Box, here, KEY0, MARK, nameOf, newIdb, now, OldData, Person, PLAIN, PSID, SECRET, side, Tab, T, wait, World, type Payer, type Place, type Press } from './world.ts';
import type { Tx } from './chain.ts';
import { apart, gone, twiceAlike, neverWent, inPart, backupSide, deviceSide, toldOfKey } from './sides.ts';

export const FEATURES = ['call', 'fresh', 'patch', 'batch', 'steps', 'once', 'plain', 'pay', 'deploy', 'key'] as const; export type Feature = (typeof FEATURES)[number] | /** Only in Story.leaves. */ 'leave';
/** What a person or the app does besides. */ export const DOES = ['recover', 'backup', 'restore', 'restoreOld', 'takeOver', 'undo', 'over', 'setup', 'without', 'ack', 'oldapp', 'upgrade', 'open', 'cancel', 'stopKeeping', 'forget', 'byFile'] as const;
export type Ev = { /** ms after the one before it in time began: absolute. */ t: number; d: number; b: number } & (
  | { k: 'press'; w: string; f: Feature; at: number; /** Pressed again so many ms later, impatiently. */ twice?: number; /** The app wipes what it gave as soon as it gave it. */ wipe?: true }
  | { k: 'fault'; f: string; ms: number; n: number; p?: string; x?: number; skip?: number; at?: string; next?: true }
  | { k: 'kill'; in?: number; what?: string; nth?: number; back: number; /** Node: the power goes there, and so many writes with it. */ power?: number }
  | { k: 'power'; back: number } | { k: 'leftover'; x: number } | { k: 'freeze'; ms: number } | { k: 'clock'; x: number } | { k: 'do'; what: (typeof DOES)[number] | 'bring'; x?: number });
export interface Who { place: Place; devices: number; tabs: number; /** Node: see Person.byScreen. */ screen?: true; strict?: boolean; old?: true; idb?: true; /** The app gives the contract's first signing key at every join (I480). */ gives?: true | 'then another'; /** A sync program between the folders of the devices: so many ms behind; one: of two versions of a file it keeps one. */ sync?: { ms: number; one: boolean } }
export interface Story { seed: number; people: Who[]; /** The first device is set up before anything goes wrong. */ warm: boolean; events: Ev[]; /** See World.alike. */ alike?: true; /** I730: the app writes the address of its contract in capitals in every tab but the first. */ capitals?: true; /** What the person answers to a question that was needless (I414); left out: the backup, and then the story is told once more with the other answer (chaos.ts). */ pick?: 'here' | 'backup'; /** startCallGuardNode() over folders (node.ts): a tab is a process. */ node?: true; /** Every guard has coinCheck, and a transaction spends a coin (Node, see World.coins). */ coins?: true; /** Who pays is no wallet connector, and nobody says that it only pays (I460, world.ts); left out: it is marked with onlyBalances(). */ payer?: Payer; /** I540: the texts the person types have an accent, and every other press types them in the other Unicode form. */ typed?: true; /** I541: the circuits hand the private state back as it was. */ same?: true; /** I551: one request leaves no private state at all, and the person takes part anew after it. */ leaves?: true }
export interface Result { bad: string[]; allowed: Record<string, number>; hits: Map<string, number>; log: string[]; presses: number; minutes: number; /** How often a side was asked for although both would do (I414). */ needless?: number }

/**
 * What the documents say can happen, by its name in docs/status/not-done.ts (P..) or docs/LIMITS.md (L..). Each is counted wherever it is taken for an excuse.
 * P5: a request that was refused and another one after it both landed, and the person was told. P6: two devices went separate ways, and the person was told. P9: a request that went before its backup.
 * P26: a request that landed in part. P2: two devices that share nothing but a file. L20: the app changed the state itself while a request was on its way.
 */
export type Allow = 'P2' | 'P5' | 'P6' | 'P8' | 'P9' | 'P26' | 'L20';
interface Wish { /** What the last press of it was told. */ words?: { text: string; at: number }; id: string; f: Feature; at: number; who: Person; labels: string[]; told?: string; closed?: string; /** The devices on which its end was told. */ heardOn?: Set<Box>; presses: number; said: string[]; row: number; refused?: boolean; boxes: Set<Box>; /** The code of each device at the time it was pressed there. */ codes: Set<string | undefined> }
const LEGIT: Record<string, RegExp> = { // a sentence that says why must have that cause in this story
  'network-down': /^(idx|build|prove|window-error|relay|submit|shelf|freeze)/, offline: /^(idx|freeze)/, 'wallet-disconnected': /lost/, 'wallet-refused': /reject|^node/, 'node-refused': /^(node|pool|clock|freeze)/, 'not-enough-funds': /^dust/, 'other-account': /^account/, 'storage-full': /^(disk|paper)-full/,
  'partly-landed': /^(land-part|once|key)/, 'double-landing': /reject|node/, 'refused-landed': /reject|node/, 'refused-gone': /reject|node|clock/, 'did-not-land': /^(clock|io|disk|pool|land-fail|submit|relay|node|kill|freeze|window|build|prove|power|key|once|deploy)/, 'join-failed': /^(io|idx|disk|kill|freeze|power|account)/, 'start-failed': /^(io|idx|disk|kill|power|freeze)/, 'storage-unavailable': /^(io|disk)/,
  'wallet-locked': /^(io|window|account|freeze)/, 'app-outdated': /^upgrade/, 'contract-refused': /^(once|restore|takeOver|do|land|key)/, 'landed-but-changed': /^(over|undo|restore|takeOver|power|two|io|disk|upgrade)/, 'state-mismatch': /^$/, unreadable: /^$/, stopped: /^$/, 'app-bug': /^$/, 'app-config': /^$/, 'wrong-contract': /^$/, 'signing-keys-off': /^$/, 'device-secret-changed': /^$/, 'store-other-network': /^$/, 'other-network': /^$/, 'recipient-key-missing': /^$/, 'wallet-permission': /^$/, 'backup-other-account': /^$/, 'backup-other-network': /^$/, 'backup-code-typo': /^$/, 'backup-code-other': /^codes/, 'backup-unreadable': /^(io|paper|sync|shelf)/,
};
/** Beside those, in Node: a folder that was not there or not ours to write in is said as that, and nothing else is. */
const NODE_LEGIT: Record<string, RegExp> = { 'app-config': /^(io-(eacces|gone)|paper-(perm|loses))/, 'backup-store-unreachable': /^(shelf|paper)|^io-.*:shelf/ };
/** What of a row says which request it is about. */ type About = Partial<Pick<Recovery, 'key'>> & Pick<Recovery, 'pressedAt' | 'circuitId' | 'contractAddress' | 'deployment' | 'payment'>;
/** I791: the other device went on and its backup is not there: go on with the older data of this one. In a program the same sentence names the call instead of the button (start/program.ts otherLost). */ export const GO_ON = /press the backup button once more|call cg\.setUpBackup\(\) to go on with the older data of this one/;
const DONE = new Set(['saved', 'refused-landed', 'deployed', 'authority-replaced', 'done-elsewhere']);

export class Teller {
  w = new World(); story: Story; wishes = new Map<string, Wish>(); allowed: Record<string, number> = {}; running = new Set<Promise<unknown>>(); envelopes: Promise<void>[] = []; born = new Map<Person, Set<number>>(); addresses = new Map<Person, string[]>(); syncs: (() => void)[] = []; last = new Map<Person, Box>(); without = new Set<Person>(); conflicts = new Map<string, string>(); ended = false; line = new Map<string, Promise<unknown>>();
  constructor(story: Story) {
    this.story = story; const { w } = this; w.alike = !!story.alike; w.same = !!story.same; w.coins = !!story.coins; w.payer = story.payer; if (story.node) { if (!side.node) throw new Error('the harness: node.ts is not loaded'); w.node = side.node; } w.shape = `${Math.max(...story.people.map((p) => p.devices))}x${Math.max(...story.people.map((p) => p.tabs))}`; let n = 0;
    for (const p of story.people) {
      const who = new Person(w, w.people.length + 1, p.place, p.strict, p.screen); w.people.push(who); this.born.set(who, new Set()); const at = [hex32(), hex32()]; this.addresses.set(who, at); for (const a of at) w.chain.keys.set(a, { key: nameOf(KEY0(who.n)), counter: 0n }); const files = w.files();
      for (let i = 0; i < p.devices; i++) { const box = new Box(who, n++, p.idb ? newIdb() : undefined); box.paper.files = p.sync ? w.files() : files; } if (p.devices > 1) w.seen.add('two'); this.last.set(who, who.boxes[0]);
      if (p.sync && p.place === 'folder') this.syncs.push(this.syncing(who, p.sync));
      if (p.old) who.boxes[0].old = new OldData(`${MARK}-${who.n}`, at[0], story.seed % 3 === 0);
    }
    w.heard = (tab, rows) => this.heard(tab, rows); w.envelope = (tab, x) => this.envelope(tab, x);
  }
  allow(id: Allow, why: string) { this.allowed[id] = (this.allowed[id] ?? 0) + 1; this.w.say(`(as ${id} says: ${why})`); }
  box(d: number) { return this.w.people.flatMap((p) => p.boxes).find((b) => b.n === d)!; }
  at(who: Person, i: number) { return i === 2 ? PLAIN : this.addresses.get(who)![i]; }
  /** Two folders and a program that carries the files from one to the other. */
  private syncing(who: Person, o: { ms: number; one: boolean }) {
    const seen = new Map<string, string>(), run = () => {
      for (const a of who.boxes) for (const [name, text] of [...a.paper.files]) { if (seen.get(name) === text) continue; const others = who.boxes.filter((b) => b !== a && b.paper.files.has(name) && b.paper.files.get(name) !== text && b.paper.files.get(name) !== seen.get(name)); this.w.seen.add('sync');
        if (others.length && !o.one) for (const b of who.boxes) b.paper.files.set(name.replace('.cgbackup', ` (conflicted copy ${a.n}).cgbackup`), text); else { for (const b of who.boxes) b.paper.files.set(name, text); seen.set(name, text); } }
    }, t = setInterval(run, o.ms); return () => { clearInterval(t); run(); };
  }

  // ---------------------------------------------------------------- what is said, and whether it is so
  /** I322: a press began while the first was about to be answered, and the store is slow. */
  close(x: Wish) { if (x.f === 'deploy' && x.refused && x.boxes.size > 1) return ' (its refused deployment was made anew on one device, and another one went on)'; if (this.landed(x).some((t: any) => { const p = this.w.presses[t.press] as any; return p?.notSent && t.boxes?.[0] !== undefined && t.boxes[0] !== p.tab.box.n; })) return ' (one was "not sent", and another device sent it on)'; const l = this.landed(x).map((t: any) => this.w.presses[t.press] as any).filter(Boolean).sort((a, b) => a.at - b.at), gap = l.length > 1 && l[0].over ? l[0].over - l[1].at : 0; return gap > 0 && gap < 3_000 && [...this.w.seen].some((f) => f.startsWith('io-slow')) ? ` (the second press began ${gap} ms before the first was answered)` : ''; }
  /** The presses a row is about: a payment by its name, a call by its journal entry (I840). None: nobody pressed that, and heard() says so. */
  pressesOf(tab: Tab, r: About): Press[] { return (r.payment ? this.w.presses.filter((p) => p.feature === 'pay' && p.wish === bare(r.payment!.paymentId)) : this.w.pressOf(tab, r)).filter((p) => p.tab.box.who === tab.box.who); }
  private isOf(x: Wish, circuitId: string) { return x.labels.map((l) => l.split('(')[0]).join('+') === circuitId || x.labels.some((l) => l.startsWith(`${circuitId}(`)); }
  /** Nothing of the request this row is about went. Not taken from a fault: the chain says of every transaction its presses made that it was never handed over (a press that made none does not count). Of a deployment: every transaction for the address the row names (I712: its row has no time, and another press may have deployed under that name since). */
  neverWent(tab: Tab, r: About): boolean { const no = (t: Tx) => !t.handed.length && !t.relayed.length; if (r.deployment) { const l = this.itsOwn(tab, r); return l.length > 0 && l.every(no); } const l = this.pressesOf(tab, r); return l.some((p) => p.txs.length > 0) && l.every((p) => !p.handed.length && p.txs.every(no)); }
  /** This device gave its bytes to the wallet. */ wentHere(tab: Tab, t: Tx): boolean { return !!(t as any).boxes?.includes(tab.box.n); }
  /** I740: the transactions that the request of this row made on this device: a call's by its time and circuit, a deployment's by its address. */
  itsOwn(tab: Tab, r: About): Tx[] { if (r.deployment) return [...this.w.chain.txs.values()].filter((t) => t.kind === 'deploy' && t.who === `${tab.box.who.n}` && t.address === r.deployment!.contractAddress); return this.pressesOf(tab, r).filter((p) => p.tab.box === tab.box).flatMap((p) => p.txs).filter((t) => !r.circuitId || t.labels.map((l) => l.split('(')[0]).join('+') === r.circuitId); }
  /** I512: whoever was to pay (I460) had not enough, or it was the wrong account when it came back paid, so nothing of it went. */
  unpaid(tab: Tab, r: About): boolean { return !!this.w.payer && this.neverWent(tab, r); }
  /** I868: while a press of this request was at work (the one that pays had it), another device than its own of this person went on with the data. */ private went: { box: Box; at: number }[] = [];
  takenOver(tab: Tab, r: About): boolean { return this.pressesOf(tab, r).some((p: any) => this.went.some((x) => x.box !== p.tab.box && x.box.who === p.tab.box.who && x.at >= p.at && x.at <= (p.over ?? 0))); }
  /** I741: the page was closed while the request waited (for a file that the person was to save, for one): nobody heard an answer of its press, and nothing of it went. No fault of the story is needed for that. */
  closedOver(tab: Tab, r: About): boolean { const l = this.pressesOf(tab, r); return !r.payment && l.length > 0 && l.every((p) => (p as any).unheard && p.tab.dead) && this.neverWent(tab, r); }
  /**
   * I775: a call that was refused went out all the same and landed late, and a press after the refusal had put a value of its own there by then (patchState, after the 30 s of I363): the value here did change. Read off the
   * transactions: the later one was made after the bytes of the first were away, from the same private state, and before its block.
   */
  patchedSince(tab: Tab, r?: About): boolean {
    const own = [...this.w.chain.txs.values()].filter((t) => t.kind === 'call' && t.who === `${tab.box.who.n}` && t.at !== PLAIN), mine = r && this.pressesOf(tab, r).map((p) => p.n);
    return own.some((t) => t.status === 'SUCCESS' && !!(t as any).turned && t.handed.length > 0 && (!mine || mine.includes(t.press)) && own.some((u) => u !== t && u.at === t.at && u.labels[0].startsWith('patched(') && u.made! > t.handed.at(-1)! && u.made! < t.time!));
  }
  said(tab: Tab, what: string, a: any, sendAgain?: boolean, row?: About) {
    if (/went on side by side, unknown to one another/.test(a.text)) this.conflicts.set(`parted ${tab.box.who.n}`, 'P6'); // I384
    if (/already gone through when the backup was made/.test(a.text)) for (const x of this.wishes.values()) if (x.who === tab.box.who && x.presses && this.count(x).every((c) => c > 0)) x.told ??= 'untold there'; // (it says: look first at what you have now, and the person does)
    const { w } = this, code = a?.code; if (!a || !ADVICE_CODES.includes(code) || !(a.text?.length > 10) || /[\n{}]|undefined|NaN|\[object/.test(a.text)) { w.wrong(`${what}: no whole sentence: ${JSON.stringify(a)}`); return; }
    if (code === 'double-landing' && ![...w.chain.txs.values()].some((t) => t.who === `${tab.box.who.n}` && t.height !== undefined && (t as any).turned)) w.wrong(`${what} said "${code}", and nothing that was refused is on the chain`); // I541
    w.say(`${T(tab)} ${what}: ${code}${sendAgain ? ' again' : ''}${a.first ? ` first ${a.first}` : ''}`); if (process.env.SHOW) w.say(`      "${a.text}"`); const must = code === 'backup-first' ? /the backup could not be saved first/.test(a.text) ? /./ : undefined /* (I730: some cause; that there is none yet, or one to finish, needs none) */ : code === 'wallet-refused' && /stopped right before it went/.test(a.text) ? /reject|^node|^(io|disk|power|kill)/ /* (it names that too) */   : /^call-guard\/start\/node: backupDir /.test(a.text) ? /^(io|paper)/ : (w.node && NODE_LEGIT[code]) || LEGIT[code]; if (must && ![...w.seen].some((f) => must.test(f)) && !(row && ((/^(wallet-refused|did-not-land|refused-gone)$/.test(code) && w.seen.has('dust')) || (code === 'did-not-land' && (w.seen.has('account') || this.takenOver(tab, row)))) && this.unpaid(tab, row)) && !(row && code === 'did-not-land' && this.closedOver(tab, row)) && !(code === 'landed-but-changed' && this.patchedSince(tab, row))) w.wrong(`${what}: "${code}", and nothing of that kind happened (${[...w.seen].join(', ') || 'nothing went wrong'}): ${a.text.slice(0, 140)}`);
    // I731: "the earlier request is over, press again if you need it", of a request that another tab was told went in: it is this very one, and pressing again does it twice (only of a tab that pressed nothing else: a row does not say which press it is about)
    if (code === 'previous-done' && row) { const ps = w.presses.filter((y) => y.tab === tab), p = ps.at(-1), x = p && ps.every((y) => y.wish === p.wish) ? this.wishes.get(p.wish) : undefined; if (x?.told && x.heardOn?.has(tab.box) /* I867: on this device; what only another one knows this one cannot say */ && this.landed(x).some((t) => { const by = w.presses[t.press]?.tab; return by && by !== tab && by.box === tab.box; })) w.wrong(`${what} said "${code}" and to press ${x.f} ${x.id} again, and it went in from another tab, which was told`); }
  }
  /** I225 (Node): a new machine that was given the code and was cut off while it took over the backup finishes that as it starts: a program has nobody who would press "take over" or restore by hand. Asked where nothing but deaths went wrong. */
  async halfway(tab: Tab) {
    const { w } = this, { who } = tab.box; if (!w.node || who.byScreen || who.place === 'file' || w.healed || ![...w.seen].every((f) => /^(kill|power|two|do-\w+|once|key|deploy|restore|takeOver)$/.test(f)) || w.faults.some((f) => f.left > 0 && f.until > now())) return;
    let k: any; w.healed = true; try { k = await here.run({ tab }, () => rawVault(tab.s!.vault).record('backup')); } catch { return; } finally { w.healed = false; }
    if (!tab.dead && k?.other && k.code && k.confirmed !== true) w.wrong(`${T(tab)}: a new machine that was cut off while it took over the backup has started, and has not finished that`);
  }
  landed(x: Wish): Tx[] { return this.w.chain.landed((t) => t.who === `${x.who.n}` && t.labels.some((l) => x.labels.includes(l)) && (t.at === PLAIN) === (x.at === 2)); }
  /** How often each part of it took effect. */
  count(x: Wish): number[] { const l = this.landed(x); if (x.f === 'deploy') return [new Set(l.map((t) => t.address)).size]; return x.labels.map((y) => l.filter((t) => t.labels.includes(y)).length); }
  open(x: Wish) { return [...this.w.chain.txs.values()].filter((t) => t.who === `${x.who.n}` && t.labels.some((l) => x.labels.includes(l)) && this.w.chain.live(t)); }
  /** A row of onChange or `recovered`: which wish it is about, as a person knows it, by the time it was pressed. */
  heard(tab: Tab, rows: Recovery[]) {
    const { w } = this;
    for (const r of rows) {
      this.said(tab, 'row', r.advice, undefined, r); if (r.cancel) { for (const p of w.presses) if (p.tab === tab && !(p as any).over && (!r.pressedAt || Math.abs(Date.parse(r.pressedAt) - (p.at + (p as any).clock)) < 400)) (p as any).row ??= now(); }
      // every third person who can stop what does not go on does so after a while
      if (r.cancel && !(tab as any).stopping && w.presses.length % 3 === 2) { (tab as any).stopping = true; void wait(25_000).then(async () => { (tab as any).stopping = false; const y = tab.open.find((z) => z.cancel); if (y && !this.ended) await this.stop(tab, y).catch(() => {}); }); }
      const mine = [...this.wishes.values()].filter((x) => x.who === tab.box.who), code = r.advice.code, address = (i: number, who: Person) => this.at(who, i);
      const its = this.pressesOf(tab, r), call = !!r.pressedAt && !r.payment && !r.steps && !r.deployment && !r.authority; if (call && !its.some((p) => this.isOf(this.wishes.get(p.wish)!, r.circuitId ?? ''))) w.wrong(`a row says "${code}" of a request that nobody pressed: ${r.circuitId} ${r.pressedAt}`); // I840
      const xs = r.payment ? mine.filter((x) => x.f === 'pay' && x.id === bare(r.payment!.paymentId)) : r.steps ? mine.filter((x) => x.f === 'steps' && bare(r.steps!.name) === `s:${x.id}`) : r.deployment ? mine.filter((x) => x.f === 'deploy' && x.id === r.deployment!.privateStateId) : r.authority ? mine.filter((x) => x.f === 'key' && address(x.at, x.who).toLowerCase() === r.authority!.contractAddress.toLowerCase())
        : r.pressedAt ? mine.filter((x) => its.some((p) => p.wish === x.id && !(p as any).unsent && p.txs.length)) : [];
      if (r.payment && code === 'did-not-land') for (const x of xs) if (this.count(x).some((c) => c > 0) || this.open(x).length) w.wrong(`a row says of the payment ${x.id} that nothing went and to pay again, and it ${this.count(x).some((c) => c > 0) ? 'is made' : 'can still land'}`); // I711
      if (code === 'did-not-land' && !r.payment) {
        const here_ = r.reason === 'never-sent' && /^(This device did not send|이 기기에서는)/.test(r.advice.text);
        const own = this.itsOwn(tab, r), lies = (r.deployment ? [own] : its.map((p) => own.filter((t) => t.press === p.n))).map((l) => l.filter((t) => (here_ ? this.wentHere(tab, t) : t.status === 'SUCCESS' || w.chain.live(t))));
        if (lies.every((l) => l.length)) for (const t of lies.flat()) w.wrong(`a row says of ${t.labels.join('+')} that it did not go and to try again, and it ${t.status === 'SUCCESS' ? 'is on the chain' : w.chain.live(t) ? 'can still land' : 'went from here'}`); // I740 (of two in one millisecond and one place: so of neither)
      }
      if (code === 'not-sent' && r.payment) for (const t of this.itsOwn(tab, r)) if (this.wentHere(tab, t)) w.wrong(`a row says of ${t.labels.join('+')} that this device did not send it, and it did`); // I740
      if (r.steps && r.steps.done < r.steps.of) continue;
      if (r.outcome === 'stored' || DONE.has(code)) { if (xs.length && !xs.some((x) => this.count(x).some((c) => c > 0))) w.wrong(`a row says "${code}" of ${xs.map((x) => x.id)}, and the chain has none of it`); for (const x of xs) if (this.count(x).every((c) => c > 0)) { x.told ??= `row ${code}`; (x.heardOn ??= new Set()).add(tab.box); } }
      if (['double-landing', 'landed-but-changed', 'partly-landed'].includes(code)) { for (const x of xs) { this.conflicts.set(x.id, code); if (code !== 'partly-landed' && this.count(x).every((c) => c > 0)) { x.told ??= `row ${code}`; (x.heardOn ??= new Set()).add(tab.box); } /* (both say of this request that it got onto the chain: I403) */ } if (!xs.length) this.conflicts.set('?', code); }
      if (code === 'double-landing' || code === 'refused-landed') for (const x of mine) (x as any).both = true;
    }
  }
  /** I161-I166: what went to the wallet was in the envelope that was there. I600: where a call need not be, a step, a payment and a deployment were all the same; by hand that is a file that was saved. */
  envelope(tab: Tab, x: Tx) {
    const { who, picking } = tab.box; const hand = who.place === 'file' || !!tab.box.byHand, firm = ['steps', 'pay', 'deploy'].includes(this.w.presses[x.press]?.feature as string); if (((hand || who.strict === false) && !firm) || this.without.has(who) || tab.n === 99 || !who.codes.length || x.kind === 'key' || (x.at === PLAIN) || x.handed.length > 1 || (this as any).away) return;
    let texts = hand ? who.files.map((y) => y.text) : who.place === 'store' ? [...who.shelf.data.values()].map((y) => y.text) : this.w.node?.kept(tab.box) ?? [...tab.box.paper.files.values()]; const { codes } = who, folder = [...tab.box.paper.files.values()]; this.envelopes.push((async () => {
      if (hand && who.place === 'folder' && picking) { await Promise.race([picking, wait(60_000)]); await wait(1); if (!tab.box.byHand) texts = folder; } // I742: the request goes a moment before the button that picked the folder answers: that folder, as it was when the request went
      const text = (y: unknown) => JSON.stringify(y, (_k, v) => (typeof v === 'bigint' ? `${v}` : v instanceof Uint8Array ? Buffer.from(v).toString() : v)), has = (y: unknown) => { const all = text(y); return all.includes(x.id) || all.includes(Buffer.from(x.id).toString('hex')); }, keys = keyring();
      for (const t of texts) for (const code of codes) try { const { payload, password } = await openBox(t, code) as any; if (has(payload)) return; for (const c of payload.contracts) if (c.export /* (F898: null where nothing is left but what was emptied) */ && has([...(await readStates(c.export, password, keys))!.values()])) return; } catch { /* one of another code */ }
      this.w.wrong(`${x.labels.join('+')} (${x.id.slice(0, 6)}) went to the wallet, and no backup that was there holds it${this.w.presses[x.press]?.tab.box !== undefined && this.w.presses[x.press].tab.box !== tab.box ? ' (made on another device, which had given it up)' : this.w.seen.has('do-byFile') ? ' (another device had been given a file by hand)' : ''}`);
    })());
  }

  // ---------------------------------------------------------------- the person
  /** Whatever a person asks of a tab: it ends with an answer or with the end of the tab. */
  async ask<R>(tab: Tab, what: string, run: () => Promise<R>, limit = 240_000, press?: Press): Promise<R | undefined> {
    if (tab.dead) return undefined; let t: any; const late = new Promise<'late'>((r) => { t = setTimeout(() => r('late'), limit); });
    try { const r = await Promise.race([here.run({ tab, press }, run), tab.died.then(() => undefined), late]); if (r === 'late') { if (!tab.dead && !tab.box.tabs.some((y) => !y.dead && y.frozen > now() - limit + 150_000) && !(press && !press.handed.length && (this.w.seen.has('build-never') || this.w.seen.has('window-never')) && this.canStop(tab, press)) /* (nothing is sent, and the screen says: wait, or cancel; nobody did. I743: of this very press, and a wallet window that nobody answers is the same) */) this.w.wrong(`${what}: no answer in ${limit / 1000} s`); return undefined; } return tab.dead ? undefined : r as R; }
    catch (e: any) { if (tab.dead) return undefined; if (e?.advice) { this.w.say(`(${what} threw: ${String(e?.message).slice(0, 200)} ${String(e?.cause?.stack ?? '').split('\n').slice(0, 5).join(' ')})`); this.said(tab, `${what} threw`, e.advice); if (what !== 'start') this.w.wrong(`${what} threw, and it promises an answer: ${e.advice.code}`); throw e; } this.w.wrong(`${what} threw without a sentence: ${String(e?.stack ?? e).split('\n').slice(0, 3).join(' ')}`); return undefined; } finally { clearTimeout(t); }
  }
  /** The screen has a way to stop this press now. */ canStop(tab: Tab, p: Press): boolean { return tab.open.some((y) => y.cancel && (!y.pressedAt || Math.abs(Date.parse(y.pressedAt) - (p.at + (p as any).clock)) < 400)); }
  /** One tab, one errand at a time where the person would wait for the page (opening, joining, the backup screen). */
  async turn<R>(key: string, run: () => Promise<R>): Promise<R> { const was = this.line.get(key) ?? Promise.resolve(), p = was.then(run, run); this.line.set(key, p.catch(() => {})); return p; }
  tab(d: number, b: number): Tab { const box = this.box(d); return box.tabs.find((t) => t.n === b && !t.dead) ?? new Tab(box, b); }
  async opened(tab: Tab): Promise<boolean> {
    if (tab.dead) return false; if (tab.s) return true;
    return tab.opening ??= (async () => {
      for (let i = 0; i < 4 && !tab.dead; i++) {
        try { const s = await this.ask(tab, 'start', () => this.w.open(tab), 180_000); if (!s) return false; tab.s = s; const rows = here.run({ tab }, () => s.recovered); /* (read in the page, by the clock of its device: reading it is what tells them, I731) */ this.w.say(`${T(tab)} is open${rows.length ? `: ${rows.map((r) => r.advice.code).join()}` : ''}`); this.heard(tab, rows); await this.halfway(tab); return true; }
        catch (e: any) { if (!e.advice) throw e; if (e.advice.code === 'wallet-locked') tab.lost = true; await wait(5_000); }
      }
      tab.opening = undefined; tab.kill(); return false;
    })();
  }
  spec(tab: Tab, i: number): any {
    const who = tab.box.who;
    return i === 2 ? { contractAddress: PLAIN, compiledContract: { name: 'P' } } : { contractAddress: this.story.capitals && tab.n ? this.at(who, i).toUpperCase() : this.at(who, i), privateStateId: PSID, compiledContract: { name: 'C' }, once: { ledger: (s: any) => ({ onceUsed: { member: (id: Uint8Array) => s.once.has(Buffer.from(id).toString('hex')) } }), circuits: { claim: ({ args }: any) => ({ secret: SECRET, name: String(args[0]) }) } }, ...(this.story.people[who.n - 1]?.gives ? { signingKey: this.story.people[who.n - 1].gives === 'then another' && this.w.seen.has('key-behind') ? KEYOF('of another contract') : KEY0(who.n) } : {}) };
  }
  /** I865: join() says of a request that it went in (or may have, in part), and names it by its time; after the "OK" nothing else speaks of it. The person knows it from here, and only if it is said: the sentence is held against the chain. */
  toldAtJoin(tab: Tab, i: number, a: { code: string; text: string }) {
    const { who } = tab.box, at = /\(the request of .*?(\d\d):(\d\d):(\d\d)\)$/.exec(a.text), sec = at ? Number(at[1]) * 3600 + Number(at[2]) * 60 + Number(at[3]) : NaN, day = (ms: number) => { const d = new Date(ms); return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds() + d.getMilliseconds() / 1000; };
    const whole = /already got onto the chain/.test(a.text), its = [...this.wishes.values()].filter((x) => x.who === who && x.at === i && this.landed(x).some((t) => { const p = this.w.presses[t.press] as any; return p && Math.abs(day(p.at + p.clock) - sec) < 1.5; }));
    if (whole && !its.length) this.w.wrong(`join says that a request got onto the chain, and the chain has none of that time: ${a.text.slice(-40)}`);
    for (const x of its) { if (this.landed(x).some((t) => t.status === 'PARTIAL_SUCCESS')) { x.closed = 'partly'; this.allow('P26', `${x.id} landed in part`); } else if (whole && this.count(x).every((c) => c > 0)) x.told ??= `join ${a.code}`; this.conflicts.set(x.id, a.code); }
  }
  options(tab: Tab, i: number): any { const v = i === 2 ? 0 : tab.version; return { ...(v ? { version: v, migrate: (s: any, from: number) => { if (s.shape !== from) this.w.wrong(`migrate: the state is of version ${s.shape}, and it said ${from}`); return { ...s, shape: v }; } } : {}) }; }
  async joined(tab: Tab, i: number): Promise<any> { const c = await this.join(tab, i); if (c && i < 2) this.last.set(tab.box.who, tab.box); return c; }
  private async join(tab: Tab, i: number): Promise<any> {
    if (!await this.opened(tab)) return undefined; const key = `${i}`; if (tab.joined.has(key)) return tab.joined.get(key);
    return this.turn(`tab ${tab.box.n}.${tab.n} ${this.w.tabs.indexOf(tab)}`, async () => {
      if (tab.joined.has(key)) return tab.joined.get(key); const { who } = tab.box, born = this.born.get(who)!;
      for (let n = 0; n < 6 && !tab.dead; n++) {
        let j: any = await this.ask(tab, 'join', () => tab.s!.join(this.spec(tab, i), this.options(tab, i)) as Promise<any>); if (!j) return undefined;
        if (!j.ok) this.said(tab, 'join', j.advice);
        if (j.ok) { tab.joined.set(key, j.contract); if (i < 2) born.add(i); return j.contract; }
        const c = j.advice.code; if (j.acknowledge) { if (/got onto the chain|reached the chain/.test(j.advice.text)) this.toldAtJoin(tab, i, j.advice); await this.ask(tab, 'OK', () => j.acknowledge()); continue; }
        if (c === 'state-missing') {
          // I551: a request of this person emptied it: the sentence says so, and to join as new; one in two tries the backup before that, and it must not bring back what was before
          if (this.story.leaves && born.has(i) && this.w.chain.landed((t) => t.at === this.at(who, i) && t.labels[0].startsWith('leave(')).length) { if (!/left no private data/.test(j.advice.text)) this.w.wrong(`a request that landed left nothing, and join says: ${j.advice.text}`); if (n === 0 && this.story.seed % 2) await this.restore(tab); else born.delete(i); }
          if (born.has(i)) { if (!await this.restore(tab, undefined, n ? tab.box.code : undefined)) await wait(3_000); if (n > 2 && !who.codes.length) return undefined; continue; }
          if (tab.box !== who.boxes[0]) return undefined; // (a person begins on one device, and brings it to the others)
          born.add(i); j = await this.ask(tab, 'joinAsNew', () => tab.s!.joinAsNew(this.spec(tab, i), { shape: tab.version, secret: `${MARK}-${who.n}`, log: [], amount: '', note: '' }, this.options(tab, i))); if (!j) return undefined; if (j.ok) { tab.joined.set(key, j.contract); return j.contract; } this.said(tab, 'joinAsNew', j.advice); if (j.advice.code !== 'state-exists') await wait(2_000); if (!await this.has(tab, i)) born.delete(i); continue;
        }
        if (c === 'restore-unfinished') { await this.restore(tab); continue; } if (c === 'app-outdated') { this.newest(tab); this.reload(tab); return undefined; } await wait(3_000);
      }
      return undefined;
    });
  }
  async has(tab: Tab, i: number) { const s = await this.stored(tab, i).catch(() => null); return !!s; }
  /** What is in the store of this device, past the app's view of it, and past every fault. */
  async stored(tab: Tab, i: number, id = PSID, at = this.at(tab.box.who, i)): Promise<any> { const was = this.w.healed; this.w.healed = true; try { return await here.run({ tab }, () => rawVault(tab.s!.vault).forContract(at).get(id)); } finally { this.w.healed = was; } }
  /** The page is served by one server: loaded again it is the newest that any device had. */
  newest(tab: Tab) { tab.box.version = Math.max(...tab.box.who.boxes.map((b) => b.version)); }
  /** A person who is told to load the page again. */
  reload(tab: Tab) { const { box, n } = tab; tab.kill(); this.w.seen.add('kill'); const t = new Tab(box, n); this.w.say(`${T(t)} is loaded again`); return t; }
  /** The backup button, as START shows it: set up, look at the code, answer. */
  async ready(tab: Tab): Promise<boolean> {
    const { who } = tab.box;
    return this.turn(`backup ${who.n} ${tab.box.n}`, async () => {
      if (!tab.box.code && who.codes.length && tab.box.n % 3 !== 2) await this.restore(tab); // (most people have their code at hand on a second device; some begin another backup)
      for (let i = 0; i < 4 && !tab.dead; i++) {
        const since = this.seenBy(tab), b: any = await (tab.box.picking = this.ask(tab, 'setUpBackup', () => tab.s!.setUpBackup(), 420_000)); if (!b) return false; this.said(tab, 'backup button', b.advice); if (b.advice.code === 'backup-parted') await this.parted(tab, since);
        if (b.ok) { if (b.file) this.saved(who, await b.file.text(), b.code); this.coded(tab.box, b.code); if (who.place === 'folder') tab.box.byHand = b.how !== 'window' && !this.w.node; /* (Node writes into its folder by itself) */ if (!b.confirmed) { const q = here.run({ tab }, () => tab.s!.codeQuestion()), c: any = await this.ask(tab, 'confirmCode', () => tab.s!.confirmCode(b.code.split('-')[q.group - 1])); if (!c) return false; this.said(tab, 'the code', c.advice); if (!c.ok) { await wait(2_000); continue; } } return true; }
        if (GO_ON.test(b.advice.text)) continue; if (b.advice.first === 'takeOver' || b.advice.code === 'changed-elsewhere') { await this.takeOver(tab); continue; } await wait(3_000);
      }
      return false;
    });
  }
  /** A code that was shown is written down; a device goes on with its own. */
  coded(box: Box, code: string) { box.code = code; const { who } = box; who.codes = [code, ...who.codes.filter((c) => c !== code)]; if (who.codes.length > 1) this.w.seen.add('codes'); }
  saved(who: Person, text: string, code?: string) { who.files.push({ text, at: now(), votes: 0, code: code ?? who.codes[0] }); }
  /** For a person who reads a red story (SHOW=1): what each backup holds. */
  async show(tab: Tab) {
    if (!process.env.SHOW) return; const { who } = tab.box, keys = keyring(); for (const [name, t] of who.place === 'store' ? [...who.shelf.data].map(([k, v]) => [k, v.text]) : [...tab.box.paper.files]) for (const code of who.codes) try {
      const { payload: p, password } = await openBox(t, code) as any, states: string[] = []; for (const c of p.contracts) if (c.export) for (const [id, v] of (await readStates(c.export, password, keys))!) states.push(`${c.contractAddress.slice(0, 4)}/${id}: ${(v as any)?.log ?? '..'}`); this.w.say(`   [${name.slice(0, 60)} by ${p.writer?.device?.slice(0, 4)} n${p.writer?.n} open: ${p.journal.map((e: any) => `${e.circuitId ?? '?'} ${e.phase}`)}; ${states.join('; ')}; ${JSON.stringify(p.writer).slice(0, 400)}]`);
    } catch { /* of another code */ }
  }
  async takeOver(tab: Tab): Promise<boolean> { await this.show(tab); for (let i = 0; i < 3 && !tab.dead; i++) { const since = this.seenBy(tab), r: any = await (tab.box.picking = this.ask(tab, 'takeOver', () => tab.s!.takeOver(), 420_000)); if (!r) return false; this.w.seen.add('takeOver'); this.said(tab, 'takeOver', r.advice); this.promised(tab, 'takeOver', r.advice); if (GO_ON.test(r.advice.text)) return this.ready(tab); if (r.ok) { this.went.push({ box: tab.box, at: now() }); if (tab.box.who.place === 'folder') tab.box.byHand = false; /* I692: it goes on in the folder from now on */ this.forget(tab); return true; } if (r.advice.code === 'backup-parted') await this.parted(tab, since); if (r.advice.code === 'backup-older' && /press the backup button/.test(r.advice.text)) return this.ready(tab); await this.oks(tab); await wait(2_000); } return false; }
  /** "It is decided by then": and then it is. */
  promised(tab: Tab, what: string, a: any) {
    const m = /about (\d+) minutes? at most/.exec(a.text), { box } = tab; if (!m) { box.promise = undefined; return; } const by = now() + Number(m[1]) * 60_000;
    if (box.promise === undefined) box.promise = by; else if (now() > box.promise + 60_000) { this.w.wrong(`${what}: "${a.code}" was to be decided by a time that is over, and now says ${m[1]} minutes more`); }
  }
  /** Rows that ask for an OK get it. */
  async oks(tab: Tab) { for (const y of tab.open) if (y.acknowledge && /press "OK"/.test(y.advice.text)) await this.ask(tab, 'OK', () => y.acknowledge!()); }
  /**
   * "The two are apart" is said only of two that are (I399): read off what this device and the backup hold (sides.ts). since: how many backups this device had read when it was asked; what
   * it read since is what it can have compared itself with (not what is there afterwards: by then this device has written its own). text: of a file; after it the same press goes on
   * to what the place holds, and it can be that one that is apart. code: the one that was typed.
   */
  async parted(tab: Tab, since = this.seenBy(tab), text?: string, code?: string) {
    const { who } = tab.box, texts = [...new Set([...(text !== undefined ? [text] : []), ...tab.box.read.slice(since)])]; this.conflicts.set(`parted ${who.n}`, 'P6'); if (tab.dead) return; if (who.boxes.length < 2) this.w.wrong('"backup-parted", and there is one device');
    try { const mine = await deviceSide(tab), why: string[] = []; let read = 0; for (const t of texts) { const its = await backupSide(t, [...new Set([...who.codes, ...who.files.map((f) => f.code)])]); if (its) { read++; why.push(...apart(this.w, mine, its)); } } this.w.say(`   (apart: ${why.join('; ') || `nothing, in ${read}`})`); if (read && !why.length && !tab.dead) await this.needlessly(tab, mine, texts, text, code); }
    catch (e: any) { if (!tab.dead) this.w.say(`   (apart? ${String(e?.message).slice(0, 120)})`); }
  }
  needless = 0;
  /** I414: a question that no side needs, with a reason (else it is wrong): counted, and answered. Whichever it is, it is carried out, and nothing of either side is lost. */
  async needlessly(tab: Tab, mine: Awaited<ReturnType<typeof deviceSide>>, texts: string[], file?: string, typed?: string) {
    const { w } = this, { who } = tab.box, all = [...new Set([...who.codes, ...who.files.map((f) => f.code)])], its = (await Promise.all(texts.map((t) => backupSide(t, all)))).filter((x) => x !== null), why = its.map((x) => twiceAlike(w, mine, x) ?? neverWent(w, mine, x) ?? inPart(w, mine, x)).find((x) => x); if (!why) return w.wrong('"backup-parted", and nothing went two ways');
    this.needless++; const here_ = this.story.pick === 'here', code = typed ?? who.files.find((f) => f.text === file)?.code ?? tab.box.code ?? who.codes[0]; w.say(`   (needless question: ${why}; the person takes ${here_ ? 'this device' : 'the backup'})`);
    for (let i = 0; i < 3 && !tab.dead; i++) {
      const since = this.seenBy(tab), r: any = await this.ask(tab, 'the answer', () => (here_ ? tab.s!.setUpBackup() : file !== undefined || typed !== undefined ? tab.s!.restoreBackup(file ?? null, code) /* ("restore it once more": the place is the one of that code, which need not be this device's own) */ : tab.s!.takeOver()), 420_000); if (!r || tab.dead) return; this.said(tab, 'the answer', r.advice);
      if (r.ok) { if (here_ && r.code) this.coded(tab.box, r.code); const now_ = await deviceSide(tab), was = w.healed; w.healed = true; let aside: any[]; try { aside = await here.run({ tab }, async () => Object.values(((await rawVault(tab.s!.vault).record('closed')) as any)?.by ?? {}).flat().map((x: any) => x.value)); } finally { w.healed = was; }
        const newer = tab.box.read.slice(since).some((t) => !texts.includes(t)), lost = (newer ? [mine] : [mine, ...its]).flatMap((x) => gone(w, x!, now_, aside)); w.say(`   (after the answer: ${lost.length ? `lost ${lost.join('; ')}` : 'nothing is lost'})`); if (lost.length && !tab.dead) w.wrong(`a needless question, answered with ${here_ ? 'this device' : 'the backup'}: lost ${lost.join('; ')}`); return; }
      if (r.advice.code !== 'backup-parted') return; /* (a fault: the loop that asked goes on) */ await wait(2_000);
    }
    if (!tab.dead) w.wrong('a needless question, and its answer cannot be carried out');
  }
  seenBy(tab: Tab) { return tab.box.read.length; }
  forget(tab: Tab) { tab.joined.clear(); }
  async restore(tab: Tab, old?: string, not?: string): Promise<boolean> {
    const { box } = tab, { who } = box; if (!who.codes.length || !await this.opened(tab)) return false; const file = old ?? (who.place === 'file' ? who.files.at(-1)?.text : undefined); if (!old && who.place === 'file' && !file) return false; this.w.seen.add('restore'); if (file) ((box as any).given ??= []).push(file);
    for (const code of [...new Set([box.code, who.files.find((f) => f.text === file)?.code, ...who.codes])]) for (let i = 0; code && (code !== not || who.codes.length < 2) && i < 3 && !tab.dead; i++) {
      const since = this.seenBy(tab), r = await ((box as any).typed = code /* I869 */, this.ask(tab, 'restore', () => tab.s!.restoreBackup(file ?? null, code), 420_000)); if (!r) return false; this.said(tab, `restore${old ? ' of an old one' : ''}`, r.advice); if (r.ok || (r.advice.code === 'backup-older' && old)) { if (r.ok) { this.went.push({ box, at: now() }); box.code = file ? box.code ?? code : code; /* (from the store the code typed is the account's from now on; from a file a device that has one keeps it: start/backup.ts) */ if (!file) box.byHand = false; else if (who.place === 'folder' && !this.w.node /* I780: Node is given its folder at the start and writes there by itself, whatever was restored */) box.byHand ??= true; /* (I248: a folder that was picked before stays the place of its backups) */ } this.forget(tab); return true; }
      if (r.advice.code === 'backup-parted') { const asked = this.needless; await this.parted(tab, since, file, code); if (old) return false; if (this.needless > asked) return true; /* (it was asked, and answered) */ } if (['backup-not-found', 'backup-code-other'].includes(r.advice.code)) break; await wait(3_000);
    }
    return false;
  }

  wish(ev: Extract<Ev, { k: 'press' }>): Wish {
    const id = `${ev.w}`, had = this.wishes.get(id); if (had) return had; const { who } = this.box(ev.d), at = ev.f === 'plain' ? 2 : ['pay', 'deploy'].includes(ev.f) ? 0 : ev.at, name = ({ call: ['reveal'], fresh: ['fresh'], patch: ['patched'], batch: ['reveal', 'claimItem'], steps: ['reveal', 'claimItem', 'claimProceeds'], once: ['claim'], plain: ['reveal'], pay: ['pay'], deploy: ['deploy'], key: ['key'], leave: ['leave'] } as const)[ev.f];
    const x: Wish = { id, f: ev.f, at, who, labels: name.map((c) => (c === 'pay' ? `pay to-${id}` : c === 'deploy' ? `deploy ${id}` : c === 'key' ? `key ${this.at(who, at).slice(0, 2)}` : `${c}(${id})`)), presses: 0, said: [], row: 0, boxes: new Set(), codes: new Set() }; this.wishes.set(id, x); return x;
  }
  /** One press, and whether its answer is true. undefined: nobody heard an answer. */
  async press(tab: Tab, x: Wish, o: { wipe?: true } = {}): Promise<any> {
    const { w } = this; let c: any; if (x.f !== 'pay' && x.f !== 'deploy') { c = await this.joined(tab, x.at); if (!c || tab.dead) return undefined; } else if (!await this.opened(tab)) return undefined; if (x.told || x.closed) return undefined;
    const box = tab.box, P: Press & { clock: number; over?: number; row?: number } = { n: w.presses.length, wish: x.id, feature: x.f, tab, at: now(), txs: [], built: 0, handed: [], clock: tab.box.clock }; (P as any).code = tab.box.code; (P as any).needs = tab.needs; w.presses.push(P); x.presses++; x.boxes.add(tab.box); if (['once', 'key', 'deploy'].includes(x.f)) w.seen.add(x.f); w.say(`${T(tab)} presses ${x.f} ${x.id} (${P.n})`); if (process.env.SHOW) await this.show(tab);
    const had = this.count(x), wiped: (() => void)[] = [], id = x.id, txt = this.story.typed ? `${id}é`.normalize(x.presses % 2 ? 'NFC' : 'NFD') : id /* (what of it is the text of the request) */, args = (...a: unknown[]) => a, r: any = await this.ask(tab, `press ${x.f} ${x.id}`, () => {
      const s = tab.s!, run = (): Promise<any> => {
        switch (x.f) {
          case 'call': return c.callTx.reveal(txt); case 'leave': return c.callTx.leave(txt); case 'plain': return c.callTx.reveal(txt); case 'once': return c.callTx.claim(id);
          case 'fresh': return c.callTxWith({ requestId: txt }).fresh(txt, `${P.n}-${now()}`);
          case 'patch': return c.callTxWith({ patchState: (st: any) => ({ ...st, amount: txt }) }).patched(txt);
          case 'batch': { const calls = [{ circuit: 'reveal', args: args(txt) }, { circuit: 'claimItem', args: args(txt) }]; wiped.push(() => { for (const y of calls) { y.args[0] = 'wiped'; y.circuit = 'claimProceeds'; } }); return c.batch(calls); }
          case 'steps': return c.steps(`s:${txt}`, { a: (q: any) => q.callTx.reveal(txt), b: (q: any) => q.callTx.claimItem(txt), c: (q: any) => q.callTx.claimProceeds(txt) });
          case 'pay': { const outputs = [{ kind: 'unshielded' as const, type: '0'.repeat(64), value: 5n, recipient: `to-${id}` }]; wiped.push(() => { outputs[0].recipient = 'to-nobody'; outputs[0].value = 9n; }); return s.transfer({ paymentId: txt, outputs }); }
          case 'deploy': { const first: any = { shape: 0, secret: `${MARK}-${id}`, log: [], amount: '', note: this.story.typed ? txt : '' }, signingKey: any = KEYOF(id); wiped.push(() => { first.secret = 'wiped'; signingKey.value = '00'.repeat(32); }); return s.deploy({ compiledContract: { name: 'C' }, privateStateId: id, initialPrivateState: first, signingKey, ...(this.story.typed ? { args: [txt] } : {}) } as any); }
          case 'key': { const signingKey: any = KEYOF(`${id} ${P.n}`); wiped.push(() => { signingKey.value = '00'.repeat(32); }); return s.replaceAuthority({ contractAddress: this.at(x.who, x.at), compiledContract: { name: 'C' }, signingKey } as any); }
        }
      }, p = run(); if (o.wipe) { w.hit('app-wipe', tab); for (const f of wiped) f(); } return p;
    }, x.f === 'steps' ? 1_500_000 : 900_000, P);
    P.over = now(); x.words = { text: r?.advice?.text ?? '', at: now() }; if (P.handed.length) { x.codes.add(box.code); this.last.set(x.who, box); } if (r === undefined) { (P as any).unheard = true; return undefined; } if (!P.txs.length) (P as any).unsent = true; this.check(tab, x, P, r, had); return r;
  }
  check(tab: Tab, x: Wish, P: Press & { row?: number; over?: number }, r: any, had: number[]) {
    const { w } = this, code = r.ok ? 'ok' : r.advice?.code, what = `${x.f} ${x.id} (${P.n})`; x.said.push(code); if (r.ok) w.say(`${T(tab)} ${what}: ok${r.backup ? ' behind' : ''}`); else this.said(tab, what, r.advice, r.sendAgain); if (!r.ok && r.error && !['checking', 'previous-call-open'].includes(code)) w.say(`   (${String(r.error?.message ?? r.error).slice(0, 220)}${r.error?.cause ? ` <- ${String(r.error.cause?.message ?? r.error.cause).slice(0, 160)}` : ''})`); if (r.earlier) this.heard(tab, [r.earlier]);
    const n = this.count(x), own = (t: Tx) => x.f !== 'steps' || r.step === undefined || t.labels.some((l) => x.labels.indexOf(l) >= x.labels.length - 1 || l === x.labels[Math.max(0, r.step - 1)]);
    // stopped: then nothing of it is in the way of the next press. I855: nor does that one say that a file was not saved which nobody was asked for
    if (code === 'backup-first' && (x as any).stopped && tab.needs === (P as any).needs && /backup file that holds it was not saved/.test(r.advice.text)) w.wrong(`${what}: it was stopped before, and now it ends for a backup file that nobody was asked for`);
    if (code === 'cancelled') { if (this.open(x).length === 0) (x as any).stopped = now(); } else if (code === 'previous-call-open' && (x as any).stopped && !P.met /* (F899: another tab was looking one of its requests up on the chain at that moment; its row says when that is over) */ && !w.presses.some((y) => y !== P && y.tab.box.who === x.who && !y.tab.dead && (y as any).over === undefined) && ![...w.chain.txs.values()].some((t) => t.who === `${x.who.n}` && t.handed.length && (t.height === undefined || t.time! > now() - 60_000))) w.wrong(`${what}: it was stopped before, nothing else is on its way, and it says "${code}"`); else (x as any).stopped = undefined;
    // done: it is in a block, and what it made is on the device
    if (!x.told && code === 'done-elsewhere' && !/could not be checked now/.test(r.advice.text) /* (I395: it says that it does not know) */ && x.f === 'once' && this.landed(x).length && this.landed(x).every((t) => w.presses[t.press]?.tab.box === tab.box) && !this.conflicts.size && !w.presses.some((y) => y !== P && y.wish === x.id && (y as any).over === undefined && !y.tab.dead)) w.wrong(`${what} said "done-elsewhere", and it was done on this device`);
    if (r.ok) { if (n.some((c) => c < 1)) w.wrong(`${what} said ok, and the chain has it ${n} times`); else x.told ??= 'ok'; if (['call', 'fresh', 'patch', 'batch', 'once'].includes(x.f)) { const want = `result of ${x.labels.join('+')}`; if (r.result?.result !== want) w.wrong(`${what} said ok and gave ${JSON.stringify(r.result?.result)}, not what its own request returned`); } (x.heardOn ??= new Set()).add(tab.box); if (x.at < 2 && !['pay', 'deploy', 'key', 'plain'].includes(x.f)) { const k = this.kept(tab, x, what).finally(() => this.running.delete(k)); this.running.add(k); } }
    else if (r.status === 'already-done') { if (n.some((c) => c < 1)) w.wrong(`${what} said "${code}" (already done), and the chain has it ${n} times`); else { x.told ??= code; (x.heardOn ??= new Set()).add(tab.box); } }
    else if (r.status === 'not-sent' && ((P as any).notSent = true) && !(x.f === 'steps' && r.step > 1)) { const went = P.txs.filter((t) => t.handed.length && t.handed.at(-1)! >= P.at && own(t)); const here_ = went.some((t) => t.handed.some((h, i) => h >= P.at && (t as any).boxes[i] === tab.box.n)); if (went.length && (here_ || !/on another device meanwhile, look there first/.test(r.advice.text)) /* (I367: it says so) */) w.wrong(`${what} said "${code}" (not sent), and its transaction ${went[0].id.slice(0, 6)} was handed over${went[0].handed.some((h, i) => h >= P.at && (went[0] as any).boxes[i] === tab.box.n) ? '' : ' by another device'}`); }
    if (!r.ok && r.sendAgain && r.status === 'did-not-land' && this.open(x).some((t) => w.presses[t.press]?.tab.box === tab.box)) w.wrong(`${what} said "${code}", and it can still get into a block`);
    if (r.status === 'refused') x.refused = true; if (code === 'partly-landed') this.conflicts.set(x.id, code); if (code === 'double-landing' || code === 'landed-but-changed') this.conflicts.set(x.id, code); void had;
    // I54, I343, I49: an answer, or a way to stop, or the wallet has it, in a minute and a half; after the hand-over it ends in waitMs and what a poll takes
    // I744: a step that another press had handed over already was on its way when this one began: there was nothing to stop until it was in a block
    const began = x.f !== 'steps' ? P.at : Math.max(P.at, ...[...w.chain.txs.values()].filter((t) => t.wish === x.id && t.who === `${x.who.n}` && t.press !== P.n && t.handed.some((h) => h < P.at) && t.time !== undefined && t.time < P.over!).map((t) => t.time!));
    const first = Math.min(P.over!, P.row ?? Infinity, ...P.handed.slice(0, 1)) - Math.max(began, this.inLine(tab, x, P)); if (first > 130_000 && !w.seen.has('freeze')) w.wrong(`${what}: ${(first / 1000).toFixed(0)} s without an answer or a way to stop it`);
    // I338 (Node): a file of the locks that cannot be taken away is said after seconds, and not waited for without an end (a way to stop it is no answer: nobody else would ever let go)
    const waited = (P.handed[0] ?? P.over!) - P.at; if (w.node && waited > 45_000 && [...w.seen].some((f) => /^io-\w+:locks$/.test(f)) && [...w.seen].every((f) => /^(io-(write|after|read|emfile|eacces):locks|do-open|once|key|deploy)$/.test(f)) && !w.presses.some((y) => y !== P && y.at <= P.at && ((y as any).over ?? Infinity) > P.at)) w.wrong(`${what}: nothing was wrong but a file of the locks, and for ${(waited / 1000).toFixed(0)} s nobody said so`);
    const handed = Math.max(...P.handed); if (x.f !== 'steps' && Number.isFinite(handed) && P.over! - handed > 200_000 + this.late && !w.seen.has('freeze')) w.wrong(`${what}: its answer came ${((P.over! - handed) / 1000).toFixed(0)} s after the hand-over`);
  }
  async kept(tab: Tab, x: Wish, what: string) { if (this.w.same || this.story.leaves || tab.dead || w_dead(tab)) return; const t0 = now(), s = await this.stored(tab, x.at).catch(() => undefined); if (tab.dead || s === undefined || now() - t0 > 2_000) return; const miss = x.labels.filter((l) => !s?.log.includes(l)); if (miss.length && !this.conflict(x.who) && !this.w.seen.has('undo') && !this.w.seen.has('power') && !this.w.seen.has('restore') && !this.w.seen.has('takeOver')) this.w.wrong(`${what} said ok, and ${miss} is not in the state on this device`); }
  conflict(who: Person) { return [...this.conflicts.keys()].some((k) => k === '?' || k === `parted ${who.n}` || this.wishes.get(k)?.who === who); }

  /** How long the wallet kept its answer at the most: only after it is the chain waited for. */ get late() { return Math.max(0, ...this.story.events.map((e) => (e.k === 'fault' && e.f === 'relay-late' ? e.x! : 0))); }
  /** What the person does after an answer. true: may press again. */
  async follow(tab: Tab, x: Wish, r: any): Promise<boolean> {
    if (!r || tab.dead) return !x.told && !x.closed; if (x.told) return false; const a = r.advice; if (!a) return false;
    if (a.first === 'backup' || (a.code === 'backup-first' && a.first)) { await this.ready(tab); return true; } if (a.first === 'takeOver') { await this.takeOver(tab); return true; }
    if (a.first === 'space' || a.code === 'storage-full') { this.w.faults = this.w.faults.filter((f) => f.f !== 'disk-full'); this.w.say('the person frees some space'); if (/reload/.test(a.text)) this.reload(tab); return true; }
    if (a.first === 'wallet') { this.w.faults = this.w.faults.filter((f) => !['window-lost', 'dust', 'account', 'submit-lost'].includes(f.f)); await wait(1_500); return true; }
    if (/clock of this device|이 기기의 시계/.test(a.text)) { this.w.say('the person sets the clock'); tab.box.clock = 0; return true; } if (a.code === 'backup-gap') { this.w.seen.add('gap'); return true; } if (a.code === 'app-outdated') { this.newest(tab); this.reload(tab); return true; }
    if (['landed-but-changed', 'double-landing', 'partly-landed'].includes(a.code)) { if (r.acknowledge) await this.ask(tab, 'OK', () => r.acknowledge()); else for (const y of tab.open) if (y.acknowledge) await this.ask(tab, 'OK', () => y.acknowledge!()); if (a.code === 'partly-landed' && [...this.w.chain.txs.values()].some((t) => t.who === `${x.who.n}` && t.status === 'PARTIAL_SUCCESS' && t.labels.some((l) => x.labels.includes(l)))) { x.closed = 'partly'; this.allow('P26', `${x.id} landed in part`); return false; } if (this.count(x).every((c) => c > 0)) { x.told = a.code; return false; } return true; }
    if (a.code === 'contract-refused') { if (r.acknowledge) { await this.ask(tab, 'OK', () => r.acknowledge()); return true; } if (this.count(x).every((c) => c > 0)) { x.told = a.code; return false; } return (this as any).ending; }
    if (a.code === 'authority-shared') { if (!this.w.chain.keys.get(this.at(x.who, x.at))?.others) this.w.wrong(`key ${x.id} said "${a.code}", and one key alone maintains it`); x.closed = 'shared'; return false; } // (told, and it ends there)
    if (['state-missing', 'changed-elsewhere'].includes(a.code)) { if (!r.sendAgain) this.reload(tab); this.forget(tab); return true; } if (a.code === 'authority-elsewhere') { await this.restore(tab); return true; }
    if (r.sendAgain) return true; for (const y of tab.open) if (y.acknowledge && ['landed-but-changed', 'double-landing', 'partly-landed'].includes(y.advice.code)) await this.ask(tab, 'OK', () => y.acknowledge!()); return r.status === 'waiting' || r.status === 'unknown' || r.status === 'needs-person' || r.status === 'did-not-land' ? (this as any).ending || undefined as any : false;
  }

  /** The person presses "stop" on what is not sent yet: that press is over then, whatever it waits for. */
  async stop(tab: Tab, row?: Recovery) {
    const { w } = this, r = row ?? tab.open.find((y) => y.cancel); if (!r?.cancel || tab.dead) return; w.say(`${T(tab)} stops ${r.advice.code}`); const t0 = now(), all = w.presses.filter((y) => y.tab === tab && (y as any).over === undefined), on = r.pressedAt ? all.filter((y) => Math.abs(Date.parse(r.pressedAt!) - (y.at + (y as any).clock)) < 400) : all, p = on.length === 1 && (all.length === 1 || r.pressedAt) ? on[0] : undefined;
    await this.ask(tab, 'cancel', () => r.cancel!()); if (!p || (p as any).over !== undefined) return; await wait(10_000);
    if ((p as any).over === undefined && !tab.dead && !p.handed.length && now() - t0 >= 10_000 && !(tab.frozen > now()) && !w.on('io-read') && !w.on('disk-full') && !w.on('io-write') && p.feature !== 'steps') w.wrong(`${p.feature} ${p.wish}: stopped, and the press did not end in 10 s`);
  }

  // ---------------------------------------------------------------- the story
  async event(ev: Ev): Promise<void> {
    if (ev.k === 'fault' && ev.d < 0 && ev.f.startsWith('paper')) { await Promise.all(this.w.people.flatMap((p) => p.boxes).map((b) => this.event({ ...ev, d: b.n }))); return; }
    const { w } = this, box = this.box(Math.max(0, ev.d)); if (!box) return; /* (d -1: a fault for all devices) */ if (box.gone) return; const who = box.who; w.order++; if (ev.k === 'press' || ev.k === 'do') { const t = box.tabs.find((x) => x.n === ev.b && !x.dead); if (t && t.frozen > now()) { await wait(t.frozen - now() + 50); if (this.ended) return; } } // (nobody presses anything in a page that stands still)
    switch (ev.k) {
      case 'fault': w.faults.push({ f: ev.f, d: ev.d, b: ev.b, from: now(), until: now() + ev.ms, left: ev.n, ...(ev.p ? { p: ev.p } : {}), ...(ev.x ? { x: ev.x } : {}), ...(ev.skip ? { skip: ev.skip } : {}), ...(ev.at ? { at: ev.at } : {}), ...(ev.next ? { next: true as const } : {}) }); w.say(`fault ${ev.f}${ev.p ? ` ${ev.p}` : ''}${ev.at ? ` at "${ev.at}"` : ''}${ev.next ? ' after a death' : ''} d${ev.d} ${ev.n > 1e6 ? '' : `${ev.n}x `}${ev.ms / 1000}s${ev.x ? ` x${ev.x}` : ''}`); if (ev.f.startsWith('paper')) { w.hit(ev.f); const p = box.paper; if (ev.f === 'paper-perm') p.permission = 'prompt'; else { p.broken = ({ 'paper-full': 'full', 'paper-loses': 'loses', 'paper-hang': 'hangs', 'paper-write': 'write' } as any)[ev.f]; setTimeout(() => { p.broken = undefined; }, ev.ms); } } return;
      case 'kill': { const tab = this.tab(ev.d, ev.b); if (ev.what) tab.killAt = { what: ev.what, nth: ev.nth ?? 1, ...(ev.power ? { power: ev.power } : {}) }; else tab.killIn = ev.in ?? 1; w.say(`${T(tab)} is to die ${ev.what ? `at "${ev.what}" ${ev.nth ?? 1}` : `in ${ev.in} awaits`}`); void tab.died.then(async () => { w.say(`d${ev.d}.${ev.b} died`); await wait(ev.back); if (!this.ended) await this.opened(this.tab(ev.d, ev.b)); }); return; }
      case 'leftover': w.hit('leftover'); w.say(`files of locks that nobody has lie on d${ev.d} (${ev.x})`); w.node?.leftover(box, ev.x); return;
      case 'power': w.hit('power'); w.say(`the power of d${ev.d} is cut, ${ev.back} writes are gone`); await box.cut(ev.back); return;
      case 'freeze': { const t = this.tab(ev.d, ev.b); t.frozen = now() + ev.ms; w.seen.add('freeze'); w.say(`${T(t)} stands still for ${ev.ms / 1000}s`); return; }
      case 'clock': box.clock += ev.x; (box as any).fast = Math.max((box as any).fast ?? 0, box.clock); w.hit('clock'); w.say(`the clock of d${ev.d} goes ${ev.x / 1000}s`); return;
      case 'press': {
        const x = this.wish(ev); if (x.who !== who) return; if (who.place === 'file' && this.moved(box)) return; const go = async () => { for (let i = 0; i < 3 && !this.ended && !x.told && !x.closed; i++) { const tab = this.tab(ev.d, ev.b), r = await this.press(tab, x, ev.wipe ? { wipe: true } : {}).catch((e) => { if (!e?.advice) throw e; return undefined; }); if (!r || this.ended || await this.follow(tab, x, r) !== true) return; await wait(1_200); } };
        await Promise.all([go(), ...(ev.twice === undefined ? [] : [wait(ev.twice).then(go)])]); return;
      }
      case 'do': await this.does(ev, box); return;
    }
  }
  moved(box: Box) { const l = this.last.get(box.who)!; return box !== l && box.who.boxes.indexOf(box) < box.who.boxes.indexOf(l); }
  async does(ev: Extract<Ev, { k: 'do' }>, box: Box) {
    const { w } = this, { who } = box; if (ev.what === 'upgrade') { box.version++; w.seen.add('upgrade'); w.hit('upgrade'); w.say(`d${box.n} has version ${box.version} of the app from now on`); return; }
    if (ev.what === 'oldapp') { const { old } = box; if (!old || this.ended) return; w.seen.add('oldapp'); const tab = new Tab(box, 99); box.tabs = box.tabs.filter((t) => t !== tab); await old.opened(w, tab); tab.kill(); return; } // (another browser of this device: in this one the new version has its data)
    if (who.place === 'file' && this.moved(box)) return; const tab = this.tab(ev.d, ev.b); if (!await this.opened(tab).catch(() => false)) return; w.hit(`do-${ev.what}`); const s = tab.s!;
    switch (ev.what) {
      case 'open': await this.joined(tab, 0); return;
      case 'recover': { const r = await this.ask(tab, 'recover', () => s.recover()); if (r) this.heard(tab, r); return; }
      case 'backup': { const b: any = await this.ask(tab, 'makeBackup', () => s.makeBackup()); if (!b) return; this.said(tab, 'makeBackup', b.advice); if (b.ok) { this.saved(who, await b.file.text(), b.code); this.coded(tab.box, b.code); } return; }
      case 'restore': await this.restore(tab); return;
      case 'byFile': { // a file made on another device a moment ago, and restored here, although the backups go to a store or a folder
        const from = who.boxes.filter((b) => b !== box).map((b) => b.tabs.find((t) => t.s && !t.dead)).find((t) => t); if (!from) return; const b: any = await this.ask(from, 'makeBackup', () => from.s!.makeBackup()); if (!b?.ok) return; this.said(from, 'makeBackup', b.advice); const text = await b.file.text(); this.saved(who, text, b.code); if (!who.codes.includes(b.code)) this.coded(from.box, b.code); await wait(500); await this.restore(tab, text); return;
      }
      case 'restoreOld': { const all = [...who.files.map((f) => f.text), ...who.shelf.past], old = (ev.x ?? 0) < 0 ? all[Math.max(0, all.length + ev.x!)] /* (so many from the newest) */ : all[Math.floor((ev.x ?? 0) * all.length)]; if (old) await this.restore(tab, old); return; }
      case 'takeOver': if (box.code && who.place !== 'file') await this.takeOver(tab); return;
      case 'setup': await this.ready(tab); return;
      case 'without': { this.without.add(who); for (let i = 0; i < 2; i++) { const a = await this.ask(tab, 'continueWithout', () => s.continueWithout()); if (a) this.said(tab, 'continueWithout', a); } return; }
      case 'stopKeeping': { this.without.add(who); const a = await this.ask(tab, 'stopKeepingBackup', () => s.stopKeepingBackup()); if (a) this.said(tab, 'stopKeepingBackup', a); return; }
      case 'forget': { if (who.place !== 'store') return; this.without.add(who); const a = await this.ask(tab, 'forgetBackup', () => s.forgetBackup()); if (a) this.said(tab, 'forgetBackup', a); return; }
      case 'ack': for (const r of [...here.run({ tab }, () => s.recovered), ...tab.rows]) if (r.acknowledge) { const xs = r.outcome; w.say(`${T(tab)} says OK to ${r.advice.code} (${xs})`); await this.ask(tab, 'OK', () => r.acknowledge!()); } return;
      case 'cancel': await this.stop(tab); return;
      case 'bring': { // I750: the app brings in an official export of data and of a signing key that this device never had. What got into the store is named by whoever asks for all of it, or no backup has it (only stories by hand have this)
        const at = 'e5'.repeat(32), PW_ = 'Bring-In-Pw-2026!x', data = { shape: 0, secret: 'brought', log: [], amount: '', note: '' }, key = { tag: 'schnorr', value: '5e'.repeat(32) };
        const [states, keys] = await withStage('from', () => PW_, async (p) => { await p.forContract(at as any).set('brought', data); await p.setSigningKey(at as any, key as any); return [await p.forContract(at as any).exportPrivateStates(), await p.exportSigningKeys()]; });
        await this.ask(tab, 'official import', async () => { await s.vault.forContract(at as any).importPrivateStates(states, { password: PW_ }); await s.vault.importSigningKeys(keys, { password: PW_ }); }); if (tab.dead) return;
        if (!(await s.vault.list()).entries.some((e) => e.contractAddress === at)) w.wrong('private data was brought in, and nobody names it: no backup has it'); if (!(await s.vault.listSigningKeys()).includes(at)) w.wrong('a signing key was brought in, and nobody names it: no backup has it'); return;
      }
      case 'undo': case 'over': {
        const c = await this.joined(tab, 0); if (!c || tab.dead) return; const at = this.at(who, 0), v = s.vault.forContract(at as any);
        if (ev.what === 'over') { let e: any; const fresh = this.reload(tab); if (!await this.opened(fresh).catch(() => false)) return; const j = await this.joined(fresh, 1); if (!j) return; await this.ask(fresh, 'set over an unread state', async () => { try { await fresh.s!.vault.forContract(this.at(who, 0) as any).set(PSID, { shape: 0, secret: 'lost', log: [], amount: '', note: '' }); } catch (x) { e = x; } }); if (!e && !fresh.dead) w.wrong('the app wrote over a state it had not read'); else if (e && !(e instanceof VaultUnreadOverwriteError)) w.say(`(writing over it: ${e.name})`); return; }
        await this.ask(tab, 'edit and undoChange', async () => { let had: any; try { had = await v.get(PSID) as any; if (!had) return; let is = false; void tab.died.then(() => { if (!is) w.seen.add('undo'); }); /* I713: the page died in the middle of that write, and it may be made */ await v.set(PSID, { ...had, note: `note ${w.order}` }).finally(() => { is = true; }); this.edits.push({ at, t: now() }); } catch (e: any) { w.say(`(the app's own write: ${e.name})`); return; } w.seen.add('undo'); const u = await s.undoChange(this.spec(tab, 0)).catch((e: any) => { w.say(`undoChange threw ${e?.name}`); return undefined; }); w.say(`undoChange: ${u}`); }); return;
      }
    }
  }
  async run(): Promise<Result> {
    const { w, story } = this, t0 = now();
    if (story.warm) for (const who of w.people) { const tab = this.tab(who.boxes[0].n, 0); await this.joined(tab, 0); await this.joined(tab, 1); if (tab.s) await this.ready(tab); await wait(1_500); }
    const begin = now(); for (const ev of [...story.events].sort((a, b) => a.t - b.t)) { const ms = begin + ev.t - now(); if (ms > 0) await wait(ms); const p = this.event(ev).catch((e) => { if (e?.advice) return; w.wrong(`the harness: ${String(e?.stack ?? e).split('\n').slice(0, 4).join(' ')}`); }); this.running.add(p); void p.finally(() => this.running.delete(p)); if (w.bad.length) break; }
    // the story is over when everybody has an answer, or has waited long enough: then everything is well again
    const later = new Promise<void>((r) => { setTimeout(r, 150_000); }); await Promise.race([(async () => { while (this.running.size) await Promise.all([...this.running]); })(), later]);
    this.ended = true; w.healed = true; w.faults = []; for (const s of this.syncs) s(); if (!w.bad.length) await this.finish();
    await Promise.all(this.envelopes); for (const t of w.tabs) t.kill(); w.node?.over(w); return { bad: w.bad, allowed: this.allowed, hits: w.hits, log: w.log, presses: w.presses.length, minutes: (now() - t0) / 60_000, ...(this.needless ? { needless: this.needless } : {}) };
  }
  /** All is well: every person goes on with the device used last, loads the page again, and does what the sentences say until every wish has its end. */
  async finish() {
    const { w } = this; (this as any).ending = true; w.say('--- everything is well again');
    // I890: a page that was told of something open is told that it is over, whoever finds that: an app keeps its button off until then. Asked where nothing of this person can still land and no press runs (one that was made, and that a wallet may have, can land until its time is over, and so can one that failed as a whole: "checking" is true of both)
    const off = () => w.tabs.filter((t) => !t.dead && t.s && t.frozen <= now() && t.open.some((r) => r.advice.kind === 'auto') && !w.presses.some((p) => p.tab.box === t.box && (p as any).over === undefined) && ![...w.chain.txs.values()].some((x) => x.who === `${t.box.who.n}` && (x.height === undefined || x.status === 'FAILURE') && x.ttl + 300_000 >= now()));
    if (!w.node && !w.bad.length && off().length) { await wait(200_000); for (const t of off()) w.wrong(`${T(t)}: the button stays off, and nothing is open: ${t.open.map((r) => r.advice.code)}`); if (w.bad.length) return; }
    // a process that goes on for months: with nothing under way it holds no lock (a page is loaded again, and a program is not)
    if (w.node && !this.running.size && !w.presses.some((p) => !p.tab.dead && (p as any).over === undefined) && !w.tabs.some((t) => !t.dead && (t.frozen > now() || t.open.some((y) => y.cancel)))) { await wait(20_000); const all = () => w.people.flatMap((p) => p.boxes).flatMap((b) => w.node!.held(b)), was = all(); if (was.length) { await wait(20_000); const now_ = all(), still = was.filter((x) => now_.includes(x)); if (still.length) { w.wrong(`a process that is at work on nothing holds a lock: ${still}`); return; } } }
    const people = [...w.people]; let again = false;
    for (let who = people.shift(); who; who = people.shift()) {
      for (const b of who.boxes) { for (const t of [...b.tabs]) t.kill(); b.paper.permission = 'granted'; b.paper.broken = undefined; b.paper.away = false; } let tab = this.tab(this.last.get(who)!.n, 0); const box = tab.box, mine = () => [...this.wishes.values()].filter((x) => x.who === who && x.presses > 0 && !x.told && !x.closed), N = 14;
      if (!await this.opened(tab).catch(() => false)) { if (!w.bad.length) w.wrong('everything is well, and the page does not start'); return; } for (const f of [0, 1]) if (this.born.get(who)!.has(f)) { tab = this.tab(box.n, 0); if (!await this.joined(tab, f) && box !== who.boxes[0] && !again) { w.say('the person goes back to the first device'); this.last.set(who, who.boxes[0]); again = true; break; } } if (this.last.get(who) !== box) { people.unshift(who); continue; }
      for (let i = 0; i < N && mine().length && !w.bad.length; i++) { for (const x of mine()) { tab = this.tab(box.n, 0); await wait(1_500); const r = await this.press(tab, x).catch((e) => { if (!e?.advice) throw e; return undefined; }); await this.follow(tab, x, r); if (r?.ok === false && (i >= 3 || r.status !== 'not-sent')) await wait(i < 3 ? 8_000 : 90_000); } }
      const fast = Math.max(...who.boxes.map((b) => (b as any).fast ?? 0)); /* (a transaction has its TTL from the device that made it, whichever one waits for it) */
      if (fast > 0 && mine().length && !w.bad.length) { w.say('the person comes back when the longer time of a fast clock is over'); await wait(fast + 180_000); for (let i = 0; i < 4 && mine().length && !w.bad.length; i++) for (const x of mine()) { tab = this.tab(box.n, 0); await wait(1_500); const r = await this.press(tab, x).catch((e) => { if (!e?.advice) throw e; return undefined; }); await this.follow(tab, x, r); await wait(20_000); } }
      for (const x of mine()) { const until = w.bad.length ? undefined : this.until(x, box); if (until === undefined) continue; w.say(`the person comes back when the time is over that was said of ${x.f} ${x.id}`); await wait(until - now() + 1_500); for (let i = 0; i < 4 && !x.told && !x.closed && !w.bad.length; i++) { tab = this.tab(box.n, 0); await this.follow(tab, x, await this.press(tab, x).catch((e) => { if (!e?.advice) throw e; return undefined; })); if (!x.told) await wait(20_000); } }
      // on the device that was used last, what the others did shows at the next press at the latest: one more on each contract
      if (who.boxes.length > 1 && !w.bad.length && !mine().length) for (const at of [0, 1]) if (this.born.get(who)!.has(at)) { const x = this.wish({ t: 0, d: box.n, b: 0, k: 'press', w: `w9${who.n}${at}`, f: 'call', at }); for (let i = 0; i < 14 && !x.told && !x.closed && !w.bad.length; i++) { tab = this.tab(box.n, 0); const r = await this.press(tab, x).catch((e) => { if (!e?.advice) throw e; return undefined; }); await this.follow(tab, x, r); if (!x.told) await wait(i < 3 ? 2_000 : 90_000); } }
      if (who.boxes.length > 1 && !w.bad.length && !mine().length && !this.born.get(who)!.size) { const x = this.wish({ t: 0, d: box.n, b: 0, k: 'press', w: `w9${who.n}2`, f: 'pay', at: 0 }); for (let i = 0; i < 14 && !x.told && !w.bad.length; i++) { tab = this.tab(box.n, 0); await this.follow(tab, x, await this.press(tab, x).catch((e) => { if (!e?.advice) throw e; return undefined; })); if (!x.told) await wait(i < 3 ? 2_000 : 90_000); } }
      if (!w.bad.length) for (const x of mine()) w.wrong(`a dead end: ${N} rounds, each as the sentence said, and ${x.f} ${x.id} is not done: ${x.said.slice(-4).join(', ')}${box.clock < -8 * 60_000 ? ` (the clock of this device is ${Math.round(-box.clock / 60_000)} minutes behind)` : ''}`); if (w.bad.length) return;
      tab = this.tab(box.n, 0); if (!await this.opened(tab).catch(() => false)) continue; let rows = await this.ask(tab, 'recover', () => tab.s!.recover()); if (rows) this.heard(tab, rows); await wait(3_000); for (let i = 0; i < 4 && rows?.some((r) => r.advice.code === 'checking'); i++) { await wait(15_000); rows = await this.ask(tab, 'recover', () => tab.s!.recover()); if (rows) this.heard(tab, rows); } if ([...w.chain.txs.values()].some((t) => w.chain.live(t) && t.who === `${who.n}`)) { await wait(780_000); const more = await this.ask(tab, 'recover', () => tab.s!.recover()); if (more) this.heard(tab, more); await wait(2_000); }
      await this.judge(who, tab);
    }
  }
  /**
   * I793: until when a payment waits for the one that another device made for it: the wallet's hour, and the sentence names the time. No dead end, if that is so by the ledger: another device made a transaction
   * for this payment, it is in no block, and its time (and two minutes) ends when the sentence says. undefined: another sentence, or it is not so, and nobody is waited for.
   */
  until(x: Wish, box: Box): number | undefined {
    const m = /^Another device made this payment too, and that one can still get onto the chain\..* in about (\d+) minutes /.exec(x.words?.text ?? ''); if (x.f !== 'pay' || !m) return undefined; const { w } = this, said = x.words!.at + Number(m[1]) * 60_000;
    const ends = [...w.chain.txs.values()].filter((t) => t.who === `${x.who.n}` && t.labels.some((l) => x.labels.includes(l)) && t.height === undefined && w.presses[t.press]?.tab.box !== box).map((t) => t.ttl + 120_000); return ends.some((e) => Math.abs(e - said) < 90_000) ? said : undefined;
  }
  /** What must be so at the end. */
  async judge(who: Person, tab: Tab) {
    const { w } = this, { box } = tab, separate = who.place === 'file' && who.boxes.length > 1, synced = who.place === 'folder' && who.boxes.some((b) => b.paper.files !== box.paper.files), dated = w.seen.has('gap') || w.seen.has('do-restoreOld'), unsaid = this.without.has(who) || who.strict === false;
    for (const x of this.wishes.values()) if (x.who === who && x.presses) {
      const n = this.count(x); for (const t of this.landed(x)) { const p: any = w.presses[t.press]; if (p?.code) x.codes.add(p.code); } if (x.closed) continue; if (n.some((c) => c > 1) && x.f !== 'key') { const both = (x as any).both || this.conflicts.get(x.id) === 'double-landing' || this.conflicts.has('?');
        if (x.boxes.size > 1 && !separate && x.codes.size > 1) this.allow('P2', `${x.id} on devices with two backups that know nothing of one another`); else if (x.boxes.size > 1 && synced) this.allow('P6', `${x.id} on two devices whose folders are carried to and fro`);
        else if (separate && x.boxes.size > 1) this.allow('P2', `${x.id} from two devices that share a file`); else if (dated && x.boxes.size > 1) this.allow('P8', `${x.id} on a device with an old backup`); else if (unsaid && x.boxes.size > 1) this.allow('P2', `${x.id} on two devices, one without a backup`); else if ((both || x.boxes.size > 1 /* (the device that was refused says so when it is opened again) */) && this.landed(x).some((t: any) => (x.refused || t.no) && (t.time! - t.handed.at(-1)! > 25_000 || t.time! - (t.no ?? Infinity) > 20_000 /* (it is seen about 6 s after it landed, and 30 s are waited) */))) this.allow('P5', `${x.id} was refused, and landed later than 30 s`); else w.wrong(`${x.f} ${x.id} took effect ${n} times (${x.said.join(', ')})${this.close(x)}`); }
      if (x.told && n.some((c) => c < 1)) w.wrong(`${x.f} ${x.id} was told as done (${x.told}), and the chain has it ${n} times`);
    }
    // I100: the key a contract takes is somewhere: on a device (in its place, on its way, or kept beside), or in a file. Nobody else can ever have it
    if (w.chain.thrown.length) w.wrong('another maintainer of a contract was thrown out, and nobody was told');
    for (const at of this.addresses.get(who)!) {
      const c = w.chain.keys.get(at)!; if (c.counter === 0n || who.boxes.some((b) => b.gone)) continue; let has = false, blind = false;
      for (const b of who.boxes) { const t = b.tabs.find((y) => !y.dead && y.s); if (!t) { blind = true; continue; } await here.run({ tab: t }, async () => { const v = rawVault(t.s!.vault), l = [await v.getSigningKey(at), await v.keptSigningKey(at)]; for (const e of (await v.list()).entries) if (e.contractAddress === at && e.privateStateId.startsWith('(next signing key) ')) l.push(((await v.forContract(at).get(e.privateStateId)) as any)?.signingKey); has ||= l.some((k: any) => k && nameOf(k) === c.key); }).catch(() => { blind = true; }); }
      if (!has && !blind && !await toldOfKey([...who.shelf.past, ...who.files.map((f) => f.text), ...who.boxes.flatMap((b) => [...b.paper.files.values()])], [...new Set([...who.codes, ...who.files.map((f) => f.code)])], at, c.key)) w.wrong(`nobody has the signing key that contract ${this.addresses.get(who)!.indexOf(at)} takes`);
    }
    // the ledger and the private state: the same requests, each as often
    const compare = async (t: Tab, where: string) => {
      for (const i of [0, 1]) {
        const at = this.at(who, i), s = this.born.get(who)!.has(i) ? await this.stored(t, i).catch((e) => ({ error: e })) : undefined, beside = this.beside(who, at), kept = [...beside].filter(([y]) => y.labels[0].startsWith('leave(')), there_ = w.chain.landed((y) => y.who === `${who.n}` && y.kind === 'call' && y.at === at && !kept.some(([z]) => z === y)).sort((a, b) => a.height! - b.height!).flatMap((y) => y.labels), left = there_.findLastIndex((l) => l.startsWith('leave(')), there = there_.slice(left + 1).sort(); /* (I551: what was before is over) */ for (const [y, id] of kept) this.allow(id, `${where}: ${y.labels[0]} landed beside something else, and what it would have emptied is kept`); if (!s) { if (there.length && left >= 0 && there.every((x) => [...beside].some(([y, id]) => id === 'P5' && y.labels.includes(x)))) this.allow('P5', `${where}: ${there} landed late, after what left nothing here`); else if (there.length) { if (t.joined.has(`${i}`) || where !== 'on this device') w.wrong(`${where} there is no private state of contract ${i}, and the chain has ${there}`); } continue; } if (s.error) { w.wrong(`${where} the state of contract ${i} cannot be read: ${s.error}`); continue; }
        const has = w.same ? there : [...s.log].sort(), a = there.filter((l, k) => { const c = there.slice(0, k + 1).filter((y) => y === l).length; return has.filter((y) => y === l).length < c; }), b = has.filter((l) => !there.includes(l)), said = this.conflict(who), other = [...this.wishes.values()].some((x) => x.who === who && x.at === i && !['pay', 'deploy', 'plain'].includes(x.f) && [...x.codes].some((c) => c !== box.code));
        if (left >= 0) w.hit('left'); if (b.length) w.wrong(`${where} the state of contract ${i} holds ${b}, which the chain does not have`);
        if (a.length) { if (separate || dated) this.allow('P8', `${where}: ${a} is not here`); else if (unsaid) this.allow('P9', `${where}: ${a} is not here`); else if (other) this.allow('P2', `${where}: ${a} is in another backup of this person`); else if (said) this.allow([...this.conflicts.values()].includes('P6') ? 'P6' : [...this.conflicts.values()].includes('double-landing') ? 'P5' : 'L20', `${where}: ${a} is not here`); else w.wrong(`${where} the state of contract ${i} lacks ${a}, which the chain has${w.seen.has('do-byFile') && who.boxes.length > 1 ? ' (another device had been given a file by hand)' : ''}`); }
        const c = w.chain.keys.get(at)!, k = await here.run({ tab: t }, () => rawVault(t.s!.vault).getSigningKey(at)); if (k && nameOf(k) !== c.key && !separate && !dated && !unsaid && !said && !other) { if (await toldOfKey([...who.shelf.past, ...(who.place === 'file' ? who.files.map((f) => f.text) : (box as any).given ?? []) /* (a file that nobody gave to this device tells it nothing) */, ...who.boxes.flatMap((b) => [...b.paper.files.values()])].reverse(), [...new Set([...who.codes, ...who.files.map((f) => f.code)])], at, c.key)) w.wrong(`${where} the signing key of contract ${i} is not the one the contract takes`); else w.say(`   (the signing key of contract ${i}: the right one is in no backup (I423))`); } if (!String(s.secret).startsWith(MARK)) w.wrong(`${where} the private state of contract ${i} is another one`);
      }
      for (const y of w.chain.landed((z) => z.who === `${who.n}` && z.kind === 'deploy')) { const m = w.deployed.get(y.id)!, x = [...this.wishes.values()].find((z) => z.f === 'deploy' && z.labels[0] === y.labels[0]); if (!x || separate || dated || unsaid || x.codes.size > 1 || (who.codes.length > 1 && !x.boxes.has(box)) || ![...x.codes].includes(t.box.code ?? box.code)) continue; const s = await this.stored(t, 0, x.id, y.address!).catch(() => undefined), k: any = await here.run({ tab: t }, () => rawVault(t.s!.vault).getSigningKey(y.address)); if (nameOf(k ?? { value: 'none' }) !== nameOf(m.key) || nameOf(m.key) !== nameOf(KEYOF(x.id))) w.wrong(`${where} the signing key of the deployed contract ${x.id} is ${k ? 'another one' : 'not there'}${!k && who.boxes.length > 1 && x.refused ? ' (its refused deployment was made anew on one device, and another one went on)' : ''}`); if (s?.secret !== `${MARK}-${x.id}`) w.wrong(`${where} the first state of the deployed contract ${x.id} is ${s ? 'another one' : 'not there'}`); }
    };
    await compare(tab, 'on this device'); if (w.bad.length) return;
    // nobody holds a lock for work that is over
    await wait(12_000); const left = box.held(); if (left.length) { await wait(20_000); const now_ = box.held(), still = left.filter((n) => now_.includes(n)); if (still.length) w.wrong(`a lock is still held and nothing is going on: ${still}`); }
    // the backup opens on a device that has nothing, and holds the same
    if (who.codes.length && w.chain.landed((y) => y.who === `${who.n}` && y.press !== -2 && y.at !== PLAIN).length) {
      const hand = who.place === 'file' || unsaid || !!box.byHand; // (F50: a device that was given a file by hand and no folder: what is in the folder is of the others)
      if (hand) { const b: any = await this.ask(tab, 'makeBackup', () => tab.s!.makeBackup()); if (b?.ok) this.saved(who, await b.file.text(), b.code); else if (b) w.wrong(`everything is well, and no backup file can be made: ${b.advice.code}`); } tab.kill(); const n = 100 + who.n, fresh = new Box(who, n); fresh.version = box.version; fresh.paper.files = box.paper.files; const t = new Tab(fresh, 0), seen = new Set(this.conflicts);
      if (await this.opened(t).catch(() => false)) { const again = (): Promise<any> => this.ask(t, 'restore on a new device', () => t.s!.restoreBackup(hand ? who.files.at(-1)!.text : null, hand ? who.files.at(-1)!.code : box.code ?? (box as any).typed /* I869: the page was closed over that restore, and the device goes on with it by itself: this code, and not the one another device showed last */ ?? who.codes[0]), 420_000); let r = await again(); if (r && !r.ok && /press again after that/.test(r.advice.text)) { w.say(`   (${r.advice.text})`); await wait(15 * 60_000); r = await again(); } if (r && !r.ok && ['backup-gap', 'backup-parted'].includes(r.advice.code)) { w.say(`   (${r.advice.text})`); this.said(t, 'restore on a new device', r.advice); r = await again(); } if (r && !r.ok) { this.said(t, 'restore on a new device', r.advice); w.wrong(`the backup does not come back on a new device: ${r.advice.code}`); } else if (r) { if (!w.bad.length) await compare(t, 'in the backup'); } } else w.wrong('a new device does not start'); void seen;
    }
    await this.plaintext(who);
  }
  /**
   * I841: what is right after two changes of one private state crossed. A request landed, and something else had been put on that state while it was under way: this device cannot hold both, keeps what it has, and says so. So a
   * request counts as not taken in here when (1) the person was told that of this very request, and (2) it is so: a later request, made before this one was in its block, had landed or still could then ('double-landing', of one
   * that was refused: P5), or the app itself had written there ('landed-but-changed': L20, LIMITS 27). Whether the later one landed in the end is not asked: nobody could know that then. It is the same for one that leaves no
   * private state (I551: what it would have emptied is still here) and for one that landed after such a one (what it made is not here).
   */
  beside(who: Person, at: string): Map<Tx, 'P5' | 'L20'> {
    const all = [...this.w.chain.txs.values()].filter((y) => y.who === `${who.n}` && y.kind === 'call' && y.at === at && y.handed.length), out = new Map<Tx, 'P5' | 'L20'>();
    const could = (z: Tx, y: Tx) => z.status === 'SUCCESS' || ((z.height === undefined || z.height > y.height!) && z.ttl >= y.time!), crossed = (y: Tx) => all.some((z) => z !== y && z.handed[0] > y.handed[0] && z.made! < y.time! && could(z, y));
    for (const y of all) if (y.status === 'SUCCESS') { const told = this.conflicts.get(y.wish); if (told === 'double-landing' && (y as any).turned && crossed(y)) out.set(y, 'P5'); else if (told === 'landed-but-changed' && this.writtenOver(y)) out.set(y, 'L20'); }
    return out;
  }
  /** I833 (Node): requests of one program on one private state stand in line, and each at the front has two minutes (I761): when the last of those before this one had its answer. */
  inLine(tab: Tab, x: Wish, P: Press & { over?: number }): number {
    const queues = (f: string) => !['pay', 'deploy', 'key', 'plain'].includes(f); if (!this.w.node || !queues(x.f)) return P.at;
    return Math.max(P.at, ...this.w.presses.filter((y) => y.tab === tab && y.n < P.n && queues(y.feature) && this.wishes.get(y.wish)!.at === x.at && (y as any).over < P.over!).map((y) => (y as any).over as number));
  }
  /** I832: the app itself wrote there while this one was under way. */
  writtenOver(y: Tx): boolean { return this.edits.some((x) => x.at === y.at && x.t > y.made! && x.t < y.time!); }
  /** I832: what the app itself wrote over a private state, and when. */ private edits: { at: string; t: number }[] = [];
  /** Nothing private is anywhere as it is. */
  async plaintext(who: Person) {
    const secrets = [MARK, KEY0(who.n).value]; for (const b of who.boxes) { let all = ''; for await (const [k, v] of b.rows.iterator({ keyEncoding: 'utf8', valueEncoding: 'utf8' } as any)) all += `${k}\n${v}\n`; for (const [n, t] of b.paper.files) all += `${n}\n${t}\n`; if (b.idb) all += await dump(b.idb); if (this.w.node) all += this.w.node.text(b); for (const s of secrets) if (all.includes(s)) this.w.wrong(`a private value is as it is on the disk of d${b.n}`); }
    for (const t of [...who.shelf.past, ...who.files.map((f) => f.text)]) for (const s of secrets) if (t.includes(s)) this.w.wrong('a private value is as it is in a backup');
  }
}
const w_dead = (t: Tab) => !t.s;
const KEYS = new Map<string, string>(); export const KEYOF = (name: string) => { let v = KEYS.get(name); if (!v) { if (KEYS.size > 5_000) KEYS.clear(); KEYS.set(name, v = Buffer.from(name.padEnd(32, '.')).toString('hex').slice(0, 64).padEnd(64, 'e')); } return { tag: 'schnorr', value: v }; };
async function dump(idb: any): Promise<string> { let all = ''; for (const { name } of await idb.databases()) { const db: any = await new Promise((ok, no) => { const r = idb.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); for (const s of db.objectStoreNames) await new Promise<void>((ok) => { const r = db.transaction(s).objectStore(s).getAll(); r.onsuccess = () => { all += JSON.stringify(r.result); ok(); }; r.onerror = () => ok(); }); db.close(); } return all; }
