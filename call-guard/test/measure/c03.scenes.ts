// Criterion 3: a store that behaves badly, and two devices. The real start path, guard, vault and portable over the store stand-in of test/backup-first.fixture.ts. The judge looks at what
// the store holds, what the wallet was handed and what the device has, and at the sentence's code where the table M4 of docs/product/BACKUP-REVIEW.md names one.
//   node test/measure/c03.scenes.ts table|envelopes|plaintext|old-device [--rounds 10]          one line per round, then `= {...}` with the counts
import '../virtual-clock.ts';
import assert from 'node:assert/strict';
import { SPEC as DEPLOY, memoryWorld, sent } from '../deploy.fixture.ts';
import { Device, MARK, Person, QUICK, SPEC, SPEC2, fresh, join, said, state, until, wait, type Page } from '../backup-first.fixture.ts';
const [part, , n] = process.argv.slice(2), ROUNDS = Number(n ?? 10), DOWN = ['silent', 'error', 'junk'] as const;
const world = () => { const io = memoryWorld(), p = new Person(io); return { io, p, d: new Device(io) }; };
const votes = async (s: Page) => (await state(s))?.votes ?? null, press = async (c: any, v: string) => { let r = await c.vote(v); if (r.status === 'already-done') r = await c.vote(v); return r; };
let wrong = 0; const line = (id: string, bad: string[]) => { if (bad.length) wrong++; console.log(`${bad.length ? 'WRONG' : 'ok'} ${id}${bad.length ? `: ${bad.join('; ')}` : ''}`); };
const unlike = (got: unknown, want: unknown, what: string) => (JSON.stringify(got) === JSON.stringify(want) ? [] : [`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`]);
const guarded = async (id: string, f: () => Promise<string[]>) => { try { line(id, await f()); } catch (e: any) { line(id, [String(e.message ?? e).slice(0, 300)]); } };
/** A device that is set up and has made `k` requests. */
async function going(k: number, opts = {}) { const w = world(), s = await w.p.open(w.d, { more: QUICK, opts }), code = await w.p.ready(s), c = await fresh(s); for (let i = 0; i < k; i++) assert.equal(said(await c.vote(`v${i}`)), 'ok'); await until('quiet', () => s.notices.at(-1) === null); return { ...w, s, c, code }; }

if (part === 'table') { // the five rows of M4
  const NOT = 'not-sent backup-first again', rows: [string, (i: number) => Promise<string[]>][] = [
    ['a setUpBackup', async (i) => { const { io, p, d } = world(), s = await p.open(d, { more: QUICK }), c = await fresh(s); p.shelf.mode = DOWN[i % 3]; const b = await s.setUpBackup(), r = await c.vote('a'); const out = [...unlike([b.ok, b.advice.code], [false, 'backup-store-unreachable'], 'setUp'), ...unlike(said(r), NOT, 'press'), ...unlike(sent(io).length, 0, 'sent')];
      p.shelf.mode = 'up'; p.shelf.data.clear(); await p.ready(s); out.push(...unlike(said(await c.vote('a')), 'ok', 'with the store back')); s.stop(); return out; }],
    ['b the first envelope, a new contract or key', async (i) => { const { io, p, s } = await going(i % 2, i % 4 > 1 ? { strict: false } : {}), n = sent(io).length; p.shelf.mode = DOWN[i % 3]; const go = i % 2 ? () => s.deploy(DEPLOY) : async () => (await fresh(s, SPEC2)).vote('a'), r = await go(); const out = [...unlike(said(r), NOT, 'press'), ...unlike(sent(io).length, n, 'sent')];
      p.shelf.mode = 'up'; const again: any = i % 2 ? await s.deploy(DEPLOY) : await (await join(s, SPEC2)).vote('a'); out.push(...unlike(again.ok, true, 'with the store back')); await p.allHeld(); s.stop(); return out; }],
    ['c later, strict: false', async (i) => { const { io, p, d, s, c, code } = await going(1 + (i % 3), { strict: false }), n = sent(io).length, had = await votes(s); p.shelf.mode = DOWN[i % 3]; const r = await c.vote('b'); const out = [...unlike(said(r), 'ok behind', 'press'), ...unlike(sent(io).length, n + 1, 'sent')];
      await until('told', () => s.notices.at(-1) === 'backup-behind'); p.shelf.mode = 'up'; await until('caught up by itself', () => s.notices.at(-1) === null); s.stop(); const x = await p.open(new Device(io)); const b = await x.restoreBackup(null, code); out.push(...unlike([b.ok, await votes(x)], [true, had! + 1], 'from the store')); x.stop(); void d; return out; }],
    ['d later, as it comes', async (i) => { const { io, p, s, c } = await going(1 + (i % 3), i % 2 ? { strict: true } : {}), n = sent(io).length; p.shelf.mode = DOWN[i % 3]; const r = await c.vote('b'); const out = [...unlike(said(r), NOT, 'press'), ...unlike(sent(io).length, n, 'sent')]; p.shelf.mode = 'up'; out.push(...unlike(said(await c.vote('b')), 'ok', 'with the store back')); await p.allHeld(); s.stop(); return out; }],
    ['e restoreBackup', async (i) => { const { io, p, s, code } = await going(1 + (i % 3)), had = await votes(s); s.stop(); const x = await p.open(new Device(io), { more: QUICK }); p.shelf.mode = DOWN[i % 3]; const r = await x.restoreBackup(null, code), nothing = await votes(x); p.shelf.mode = 'up';
      const o = world(), t = await o.p.open(o.d), foreign = await o.p.ready(t); t.stop(); const none = await x.restoreBackup(null, foreign); const out = [...unlike([r.ok, r.advice.code, nothing], [false, 'backup-store-unreachable', null], 'the store down'), ...unlike(none.advice.code, 'backup-not-found', 'another code')]; if (r.advice.text === none.advice.text) out.push('one sentence for both');
      const b = await x.restoreBackup(null, code); out.push(...unlike([b.ok, await votes(x)], [true, had], 'with the store back')); x.stop(); return out; }]];
  for (const [name, f] of rows) for (let i = 0; i < ROUNDS; i++) await guarded(`[${name}] #${i + 1} ${DOWN[i % 3]}`, () => f(i));
  console.log(`= ${JSON.stringify({ rows: rows.length, perRow: ROUNDS, wrong })}`);
} else if (part === 'envelopes') { // what lies in the store is not what this device wrote last: nothing newer is lost for it, here or there
  let overwritten = 0; const kinds = ['old', 'foreign', 'damaged', 'gone', 'slow', 'error', 'conflict'] as const;
  for (const kind of kinds) for (let i = 0; i < ROUNDS; i++) await guarded(`[${kind}] #${i + 1}`, async () => {
    const { io, p, d, s, c, code } = await going(1), id = [...p.shelf.data.keys()][0], first = p.shelf.text, out: string[] = []; for (const v of ['x', 'y']) assert.equal(said(await c.vote(v)), 'ok'); await until('quiet', () => s.notices.at(-1) === null);
    const put = (text: string) => p.shelf.data.set(id, { text, version: `z${i}` }), again = i % 2 ? (s.stop(), await p.open(d, { more: QUICK })) : s, call = again === s ? c : await join(again), before = (await votes(again))!; let other: Page | undefined;
    if (kind === 'old') put(first); if (kind === 'gone') p.shelf.data.clear(); if (kind === 'damaged') put(p.shelf.text.replace(/"box":"(.{60})./, (_, a) => `"box":"${a}${p.shelf.text.includes(`${a}A`) ? 'B' : 'A'}`)); if (kind === 'foreign') { const o = await going(3); put(o.p.shelf.text); o.s.stop(); } if (kind === 'slow') p.shelf.slowMs = 700; if (kind === 'error') p.shelf.mode = 'error';
    if (kind === 'conflict') { other = await p.open(new Device(io)); assert.ok((await other.restoreBackup(null, code)).ok); assert.equal(said(await press(await join(other), 'o')), 'ok'); await until('quiet', () => other!.notices.at(-1) === null); }
    const there = p.shelf.text, n = sent(io).length, r = i % 3 === 2 ? await again.restoreBackup(null, code) : await press(call, 'n'), went = sent(io).length - n, now = (await votes(again))!;
    // the state of this device never goes back; what the other device wrote stays, unless this one took all of it over (restore)
    if (now < before) { overwritten++; out.push(`the device went from ${before} back to ${now}`); } if (went && now !== before + went) out.push(`${went} sent, the device went from ${before} to ${now}`);
    if (kind === 'conflict' && p.shelf.text !== there && !(i % 3 === 2 && now > before)) { overwritten++; out.push('the newer envelope of the other device was written over'); } if (kind === 'conflict' && went) out.push('sent beside the other device');
    if ((kind === 'slow' || kind === 'error') && went) out.push('sent without its envelope'); if (!(r as any).ok && !(r as any).advice?.text) out.push('no sentence');
    // and it goes on: whatever the sentence asks for is done, and then a request goes with its envelope
    p.shelf.slowMs = 0; p.shelf.mode = 'up'; if (kind !== 'conflict') { let last: any; for (let k = 0; k < 4 && !last?.ok; k++) { last = await press(call, `m${k}`); if (!last.ok && last.advice.code !== 'backup-first') await again.takeOver().catch(() => {}); if (!last.ok) { await again.setUpBackup(); await wait(50); } } out.push(...unlike(last.ok, true, `afterwards (${last.advice?.code})`)); if (last.ok && !(await p.holds(p.shelf.text, '')) && !p.shelf.text) out.push('no envelope afterwards'); }
    again.stop(); other?.stop(); return out;
  });
  console.log(`= ${JSON.stringify({ kinds: kinds.length, overwritten, wrong })}`);
} else if (part === 'plaintext') { // everything the store was given: no word of the person, no code, no address; with the encryption off the same search finds them
  const search = async () => { const { p, s, c, code } = await going(2); assert.ok((await s.deploy(DEPLOY)).ok); assert.ok((await fresh(s, SPEC2)).vote); await c.vote('z'); s.stop(); const parts = code.split('-');
    const words = [MARK, code, code.replaceAll('-', ''), parts.slice(0, 3).join(''), SPEC.contractAddress, SPEC2.contractAddress], forms = words.flatMap((w) => [w, Buffer.from(w).toString('hex'), Buffer.from(w).toString('base64').replace(/=+$/, '')]).map((x) => x.toLowerCase()); let found = 0; const all = [...p.shelf.puts];
    /** The text, and what every base64 or hex in it says, and so on inwards. */
    const inside = (t: string, deep = 5): string => (deep ? [t, ...[...t.matchAll(/[A-Za-z0-9+/_-]{24,}={0,2}/g)].map((m) => inside(Buffer.from(m[0], 'base64').toString('latin1'), deep - 1))].join('\n') : t);
    for (const { id, text } of all) { const hay = `${id}\n${inside(text)}`.toLowerCase(); found += forms.filter((f) => hay.includes(f)).length; } console.log(`${all.length} envelopes, ${forms.length} forms of ${words.length} words: ${found} found`); return found; };
  let found = 0; for (let i = 0; i < Math.ceil(ROUNDS / 3); i++) found += await search();
  const sub = globalThis.crypto.subtle as any; for (const [k, f] of [['encrypt', async (_a: any, _k: any, data: any) => { const b = new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength), x = new Uint8Array(b.length + 16); x.set(b); return x.buffer; }], ['decrypt', async (_a: any, _k: any, data: any) => { const b = new Uint8Array(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength); return b.slice(0, -16).buffer; }]] as const) Object.defineProperty(sub, k, { configurable: true, value: f });
  const foundWithoutEncryption = await search(); console.log(`= ${JSON.stringify({ found, foundWithoutEncryption, wrong })}`);
} else if (part === 'old-device') { // a new device took the data over: the old one hands nothing to the wallet
  let went = 0; const kinds = ['the same request', 'another request', 'a new contract', 'a deployment', 'a page opened anew'];
  for (let i = 0; i < ROUNDS * 2; i++) await guarded(`${kinds[i % 5]} #${i + 1}`, async () => {
    const { io, p, d, s, c, code } = await going(1 + (i % 2)), b = await p.open(new Device(io)); assert.ok((await b.restoreBackup(null, code)).ok); if (i % 4 < 2) assert.equal(said(await press(await join(b), 'b')), 'ok'); const n = sent(io).length; let old = s, call = c;
    if (i % 5 === 4) { s.stop(); old = await p.open(d, { more: QUICK }); call = await join(old).catch(() => null as any); } const r: any = i % 5 === 0 ? await c.vote('v0') : i % 5 === 1 ? await c.vote('q') : i % 5 === 2 ? await (await fresh(s, SPEC2)).vote('a') : i % 5 === 3 ? await s.deploy(DEPLOY) : call ? await call.vote('q') : { ok: false, advice: { code: 'changed-elsewhere' } };
    const k = sent(io).length - n; went += k; old.stop(); b.stop(); return [...unlike(k, 0, 'sent by the old device'), ...(r.ok ? ['it says ok'] : r.advice.code === 'changed-elsewhere' || (r.status === 'already-done' && i % 5 === 0) ? [] : [`it says ${r.advice.code}`])]; });
  console.log(`= ${JSON.stringify({ tries: ROUNDS * 2, sent: went, wrong })}`);
} else throw new Error('table | envelopes | plaintext | old-device');
process.exit(0);
