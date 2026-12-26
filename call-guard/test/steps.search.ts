// The second half of test/twice.prop.ts: random histories of steps() (I187-I191) through the start path. Two tabs of one device, each with
// its own version of the app (its own list of steps: another order, one more, one less), arguments that differ at every press or not, a
// wallet that takes, refuses, refuses after it relayed, breaks off or never answers, pages that die before any of their writes, other
// requests of the same circuits beside, and every row that was ever shown closed at any later time. The world keeps its own record of which
// step a transaction is. A step is known by its name, and:
//   - a new transaction of a step goes only when no earlier one of that step landed or can still land;
//   - and only when every step before it in the list of that press has landed; steps() says ok only when all of its list has;
//   - a row never says more is done than is; and the work can be ended: with a list that begins with what is done, it is.
// What is left out of a run (FEATURES): acks, lists, refusals, dies, salt. Used by test/twice.prop.ts only.
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import type { Joined, Recovery, StartSession, Step } from '../start/index.ts';
import { Auction, Device, STEPS, find, memoryWorld, room, sdkFor } from './steps.fixture.ts';
import { ADDR, edit, type Hooks } from './start.fixture.ts';

const NAMES = ['a', 'b', 'c', 'd', 'e'], PLAIN = { contractAddress: ADDR, compiledContract: { name: 'Auction' } }, NAME = 'settle:1';
const SETTLE = 60, LATE = 12, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Mode = 'lands' | 'takes' | 'refused' | 'relayed' | 'gone' | 'silent';
interface Tx { id: string; name: string | null; list: readonly string[]; ttl: number; /** What had landed when it was made. */ base: number }
interface Tab { s: StartSession; c: Joined; list: string[]; at: readonly string[]; hooks: Hooks; flying: Set<Promise<unknown>>; rows: Recovery[]; silent: (() => void)[] }
export const FEATURES = ['acks', 'lists', 'refusals', 'dies', 'salt'] as const;
export const seen = new Map<string, number>(); const count = (k: string) => seen.set(k, (seen.get(k) ?? 0) + 1);

export async function history(seed: number, on: ReadonlySet<string>, ops = 16): Promise<void> {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; }; const pick = <T>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
  const io = memoryWorld(), auction = new Auction(io, false), plain = rnd() < 0.5, salted = on.has('salt') && rnd() < 0.7, txs = new Map<string, Tx>(), made = new Map<string, Tx>(), log: string[] = [`${plain ? 'no' : 'with'} private state, ${salted ? 'new arguments at every press' : 'the same arguments'}`], bad: string[] = [];
  let d = new Device(io), salt = 0n, tabs: Tab[] = [], newest = NAMES.slice(0, 3);
  const landed = (id: string) => io.read().landed[id] !== undefined, many = () => Object.keys(io.read().landed).length;
  /** With a private state the contract takes a call only on the state it was made from (its commitment is spent by the next one). */
  const fits = (t: Tx) => io.read().landed[t.id] === undefined && (plain || t.base === many()) && t.ttl > io.read().chainTime, open = (t: Tx) => !!io.read().mempool[t.id] && fits(t);
  const land = (id: string) => edit(io, (w) => { if (w.mempool[id] && w.landed[id] === undefined && fits(txs.get(id)!)) w.landed[id] = Object.keys(w.landed).length + 1; delete w.mempool[id]; });
  const did = (name: string) => [...txs.values()].filter((t) => t.name === name && landed(t.id)).length;
  const drawn = (): Mode => { const m = pick<Mode>(['lands', 'lands', 'lands', 'takes', 'takes', 'refused', 'relayed', 'gone', 'silent']); return on.has('refusals') || (m !== 'refused' && m !== 'relayed') ? m : 'takes'; };
  const page = async (fresh: boolean): Promise<Tab> => {
    const tab = { list: newest, at: [], flying: new Set(), rows: [], silent: [] } as unknown as Tab; let mode: Mode = 'lands', now = ''; const life = d.life;
    const hooks: Hooks = tab.hooks = {
      beforeSubmit: () => { // (the last moment before the node has it)
        const t = made.get(now = life.handing); mode = drawn(); if (mode === 'lands' && t && !fits(t)) mode = 'takes'; edit(io, (w) => { w.landOnSubmit = mode === 'lands'; }); if (!t || txs.has(now)) { log.push(`{again ${now.slice(0, 4)} ${mode}}`); return; }
        log.push(`{${t.name ?? 'other'} ${now.slice(0, 4)} ${mode}}`); if (t.name !== null) { count(`goes: ${mode}`);
          for (const x of txs.values()) if (x.name === t.name && (landed(x.id) || open(x))) bad.push(`step ${t.name} goes a second time: ${x.id.slice(0, 4)} ${landed(x.id) ? 'landed' : 'can still land'}`);
          for (const before of t.list.slice(0, t.list.indexOf(t.name))) if (!did(before)) bad.push(`step ${t.name} goes before ${before} landed`);
        } txs.set(now, t);
      },
      afterSubmit: (id) => { if (mode === 'relayed') { if (rnd() < 0.7) setTimeout(() => land(id), LATE); else edit(io, (w) => { delete w.mempool[id]; }); } if (mode === 'gone') throw new Error('Remote API shut down'); },
      get refuse() { return mode === 'refused' ? 'before' as const : mode === 'relayed' ? 'after-relay' as const : undefined; },
      get answer() { return mode === 'silent' ? new Promise<void>((r) => { tab.silent.push(r); }) : undefined; },
    };
    const sdk = sdkFor(auction, hooks), watched = rnd() < 0.5;
    const env = { sdk: { ...sdk, async createUnprovenCallTx(p: any, o: any) { const r = await sdk.createUnprovenCallTx(p, o), tx = r.private.unprovenTx as any, name = NAMES[Number(o.args[0])] ?? null; made.set(tx.id, { id: tx.id, name, list: tab.at, ttl: tx.ttl, base: many() }); return r; } } as any,
      find: find as any, timing: { waitMs: 10, pollMs: 2, ttlMarginMs: 1_000, watchMinMs: watched ? 15 : 60_000, refusedSettleMs: SETTLE }, opts: { onChange: (rs: Recovery[]) => { tab.rows.push(...rs); } } };
    tab.s = await d.open(hooks, env); if (plain) { const j = await tab.s.join(PLAIN); if (!j.ok) throw j.error; tab.c = j.contract; } else tab.c = await room(tab.s, fresh); tab.rows.push(...tab.s.recovered); return tab;
  };
  const step = (tab: Tab, names: readonly string[], name: string): Step => (c) => { tab.at = names; const n = NAMES.indexOf(name); return c.callTx[STEPS[n % 3]](BigInt(n), ...(salted ? [++salt] : [])); };
  const press = (tab: Tab, names: readonly string[]) => {
    const who = tabs.indexOf(tab), of = d; log.push(`press ${names.join('')} tab ${who}`);
    const p = tab.c.steps(NAME, Object.fromEntries(names.map((n) => [n, step(tab, names, n)]))).then((r) => {
      if (of.life.dead) return; const what = r.ok ? 'ok' : `${r.step}/${r.of} ${r.advice.code} ${(r.error as any)?.name}`; log.push(`<${names.join('')} ${what}>`); count(r.ok ? 'ok' : (r.error as any)?.name === 'StepsChangedError' || (r.error as any)?.name === 'StepsOpenError' ? (r.error as any).name : r.advice.code);
      if (r.ok) { for (const n of names) if (did(n) !== 1) bad.push(`ok, and step ${n} landed ${did(n)} times`); if (r.results.length !== names.length) bad.push(`ok, with ${r.results.length} results for ${names.length} steps`); }
      return r;
    }, (e) => { if (!of.life.dead) bad.push(`steps() threw ${String(e?.stack ?? e)}`); }).finally(() => tab.flying.delete(p)); tab.flying.add(p); return p;
  };
  const check = () => { if (bad.length) throw new Error(`seed ${seed}: ${bad[0]}\n  ${log.join(' ')}`); };
  const landedOrder = () => Object.entries(io.read().landed).sort((x, y) => x[1] - y[1]).map(([id]) => txs.get(id)?.name).filter((n): n is string => !!n);
  const answer = () => { for (const t of tabs) for (const r of t.silent.splice(0)) r(); };
  const reopen = async () => { answer(); for (const t of tabs) t.s.stop(); d = await d.died(); tabs = [await page(false)]; tabs.push(await page(false)); };

  tabs = [await page(true)]; tabs.push(await page(false));
  for (let k = 0; k < ops; k++) {
    const tab = tabs[rnd() < 0.65 ? 0 : 1], op = pick(['press', 'press', 'press', 'press', 'press', 'land', 'land', 'time', 'look', 'ack', 'ack', 'list', 'list', 'die', 'other', 'answer', 'rest']);
    if (op === 'press') { const p = press(tab, tab.list), r = rnd(); if (r < 0.6) await Promise.race([p, sleep(200)]); else if (r < 0.8) await sleep(3); }
    else if (op === 'land') { for (const id of Object.keys(io.read().mempool)) if (rnd() < 0.7) { log.push(`lands ${id.slice(0, 4)}`); land(id); } }
    else if (op === 'time') { log.push('+TTL'); edit(io, (w) => { w.chainTime += 700_000; for (const id of Object.keys(w.mempool)) if (txs.get(id)!.ttl <= w.chainTime) delete w.mempool[id]; }); }
    else if (op === 'look') { tab.rows.push(...await tab.s.recover()); for (const r of tab.rows) if (r.steps && r.steps.done > new Set(landedOrder()).size) bad.push(`a row says ${r.steps.done} are done`); }
    else if (op === 'ack') { const r = pick(tab.rows.filter((x) => x.acknowledge)); if (on.has('acks') && r) { log.push(`ack ${r.steps ? `${r.steps.done}/${r.steps.of}` : r.advice.code} tab ${tabs.indexOf(tab)}`); count(r.steps ? 'a steps row closed' : 'a row closed'); await r.acknowledge!().catch(() => {}); } }
    else if (op === 'list') { if (on.has('lists')) { const l = [...tab.list], i = Math.floor(rnd() * l.length), spare = NAMES.find((n) => !l.includes(n)), how = pick(['swap', 'more', 'less', 'done first']);
      if (how === 'swap') [l[i], l[(i + 1) % l.length]] = [l[(i + 1) % l.length], l[i]]; else if (how === 'more' && spare) l.splice(i, 0, spare); else if (how === 'less' && l.length > 1) l.splice(i, 1); else { const o = [...new Set(landedOrder())]; l.splice(0, l.length, ...o, ...l.filter((n) => !o.includes(n))); }
      tab.list = newest = l; log.push(`list ${l.join('')} tab ${tabs.indexOf(tab)}`); count('another list'); } }
    else if (op === 'die') { if (on.has('dies')) { d.life.at = d.life.steps.length + Math.floor(rnd() * 14); const p = press(tab, tab.list); for (let i = 0; i < 40 && !d.life.dead && tab.flying.has(p); i++) await sleep(5); log.push(`dies (${d.life.steps.at(-1)})`); count(d.life.dead ? 'died in a press' : 'closed'); await reopen(); } }
    else if (op === 'other') { log.push('other'); const p: Promise<unknown> = tab.c.callTx[pick(STEPS)](9n, ++salt).catch(() => {}).finally(() => tab.flying.delete(p)); tab.flying.add(p); await sleep(pick([0, 5, 30])); }
    else if (op === 'answer') answer(); else await sleep(pick([2, 20, SETTLE + 5]));
    check();
  }
  // the end: everything on its way has landed or can no more, and the person presses until it is done
  const rest = async () => { for (let i = 0; i < 60 && tabs.some((t) => t.flying.size); i++) { answer(); await sleep(10); } }; await rest(); check();
  for (const id of Object.keys(io.read().mempool)) land(id); await sleep(LATE + 5); await reopen(); edit(io, (w) => { w.chainTime += 700_000; });
  const done = [...new Set(landedOrder())], list = [...done, ...newest.filter((n) => !done.includes(n))]; let r: any; on = new Set([...on].filter((x) => x !== 'refusals')); log.push(`the end: ${done.join('')} landed`);
  // (two calls of one private state that both landed are a person's to decide, with whoever runs the app: LIMITS 24)
  for (const x of await tabs[0].s.guard.reconcile()) if (x.outcome === 'conflict' || x.outcome === 'undecidable') { count('decided by a person'); log.push(`decided: ${x.reason ?? x.outcome}`); await tabs[0].s.guard.resolve(x.key, 'store', { id: x.entry!.id, storedHash: x.storedHash }); }
  for (let i = 0; i < 12 && !r?.ok; i++) { const p = press(tabs[0], list); await Promise.race([p, sleep(250)]); answer(); r = await p; for (const id of Object.keys(io.read().mempool)) land(id); check(); }
  if (!r?.ok) throw new Error(`seed ${seed}: it cannot be ended: ${r?.step}/${r?.of} ${r?.advice.code} ${r?.error}\n  ${log.join(' ')}`);
  await rest(); check(); for (const n of list) assert.equal(did(n), 1, `seed ${seed}: step ${n} landed ${did(n)} times\n  ${log.join(' ')}`); for (const t of tabs) t.s.stop(); d.life.dead = true;
}
