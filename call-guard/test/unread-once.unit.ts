// I550, I552: "could not be read just now" is never "there is none": a refused deployment is pressed again and one read of that press fails once. (docs/fixes/p2.md)
//      node test/unread-once.unit.ts [part of a name]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { SAY } from '../start/advice.ts';
import { Device, SPEC, chainOf, edit, expire, memoryWorld, sdkOf } from './deploy.fixture.ts';

const only = process.argv[2], tests: [string, () => Promise<void>][] = [], test = (name: string, f: () => Promise<void>) => { if (!only || name.includes(only)) tests.push([name, f]); };
const K = (n: string) => ({ tag: 'schnorr', value: n.repeat(32) }), nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
type What = 'journal get' | 'journal list' | 'the comparison' | 'the bytes' | 'midnight-js' | 'the chain';
/** The wallet refuses one, and the same is pressed again while `what` fails, the `at`-th time it is asked (Infinity: always); then the refused one lands late. undefined: it is not asked that often. */
async function story(what: What, at: number, lang: 'ko' | 'en' = 'en') {
  const io = memoryWorld(), d = new Device(io), carries = new Map<string, string>(), hooks: any = {}; let armed = false, n = 0, hit = false;
  const fails = (w: What) => { if (armed && w === what && (n++ === at || at === Infinity)) { hit = true; throw new Error('UnknownError: it failed for a moment'); } };
  const tx = (address: string, more: object = {}) => { const id = randomBytes(32).toString('hex'); carries.set(id, address); return { id, ttl: io.read().chainTime + 600_000, address, ...more }; };
  const buildDeploy = async (_p: any, o: any) => { const address = randomBytes(32).toString('hex'), signingKey = o.signingKey ?? K('11'), t = tx(address, { code: 'c' }); d.made.push({ address, key: signingKey, state: undefined, tx: t.id }); return { era: 'v9', public: { contractAddress: address }, private: { signingKey, initialPrivateState: { ...o.initialPrivateState }, unprovenTx: t } }; };
  const sameDeploy = async (was: any, address: string, built: any) => { fails('the comparison'); return was.address === address && was.code === built.code ? tx(address, { code: was.code }) : null; };
  const get = d.deploys.get.bind(d.deploys), list = d.deploys.list.bind(d.deploys); d.deploys.get = async (k: string) => { fails('journal get'); return get(k); }; d.deploys.list = async () => { fails('journal list'); return list(); };
  const order = () => Object.entries(io.read().landed).sort((a, b) => a[1] - b[1]).map(([id]) => id), contracts = () => new Set(order().map((id) => carries.get(id)!));
  const base = chainOf(io), chain: any = { ...base, observe: async (ids: string[]) => { fails('the chain'); const a = await base.observe(ids), x = order().filter((y) => ids.includes(y)), first = (y: string) => order().find((z) => carries.get(z) === carries.get(y)) === y, best = x.find(first) ?? x[0]; return { ...a, found: best ? { txId: best, status: first(best) ? 'SucceedEntirely' : 'FailFallible', blockHeight: 1 } : null }; } };
  const sdk: any = sdkOf(io, hooks), its = { ...sdk, fromBytes: (b: Uint8Array) => { fails('the bytes'); return sdk.fromBytes(b); } }, { sdk: _sdk, ...env } = { sdk, buildDeploy, sameDeploy, chain } as any;
  const s = await d.open(hooks, { ...env, ...(what === 'midnight-js' ? { sdk: { ...sdk, get fromBytes() { fails('midnight-js'); return sdk.fromBytes; } } } : { sdk: its }), opts: { lang } });
  hooks.refuse = 'before'; const first: any = await s.deploy({ ...SPEC } as any); assert.equal(first.advice.code, 'wallet-refused'); delete hooks.refuse; const old = d.made[0];
  armed = true; const r: any = await s.deploy({ ...SPEC } as any); armed = false;
  return { io, s, r, hit, contracts, late: () => edit(io, (w) => { w.landed[old.tx] ??= Object.keys(w.landed).length + 1; }), press: () => s.deploy({ ...SPEC } as any) as Promise<any>, builds: () => d.made.length };
}
for (const what of ['journal get', 'journal list', 'the comparison', 'the bytes', 'midnight-js', 'the chain'] as What[]) test(`I550 ${what} fails once during the press after a refusal: one contract, however late the refused one lands, and the next press goes on`, async () => {
  let cells = 0; for (let at = 0; at < 40; at++) {
    const x = await story(what, at); if (!x.hit) { x.s.stop(); break; } cells++; x.late(); await nap(20);
    assert.ok(x.contracts().size <= 1, `${what} #${at + 1}: ${x.contracts().size} contracts (${x.r.ok ? 'ok' : x.r.advice.code})`);
    if (!x.r.ok) { const y = await x.press(); assert.ok(y.ok || y.status === 'already-done', y.advice?.text); assert.equal(x.contracts().size, 1); } x.s.stop();
  } assert.ok(cells > 0, 'nothing asked for it'); console.log(`   ${cells} places`);
});
test('I550 it cannot be compared at all: held in words of its own, that say until when, and after that time a new one goes', async () => {
  for (const lang of ['ko', 'en'] as const) { const x = await story('the comparison', Infinity, lang); assert.ok(!x.r.ok); assert.deepEqual([x.r.status, x.r.advice.code, x.r.sendAgain], ['not-sent', 'not-sent', true]); assert.ok(x.r.advice.text.startsWith((SAY as any).deployUnread[lang].split('{')[0]), x.r.advice.text); assert.ok(!/[{}]|undefined|NaN/.test(x.r.advice.text)); expire(x.io); const y = await x.press(); assert.ok(y.ok, y.advice?.text); assert.equal(x.contracts().size, 1); x.s.stop(); }
});
/** Two backups, each with a deployment under way of its own, on one device: the first one has an hour more. */
test('I552 two deployments wait: the time that is said is the one of the last of them, and after it another one goes', async () => {
  for (const longer of [0, 1]) {
    const io = memoryWorld(); edit(io, (w) => { w.landOnSubmit = false; }); const spec = (n: string, x: string) => ({ ...SPEC, args: [x], signingKey: K(n) } as any), ends: number[] = [], devs: Device[] = [], files: any[] = [];
    for (const i of [0, 1]) { const d = new Device(io), s = await d.open(); await s.deploy(spec(`${i + 1}${i + 1}`, `${i}`)); const { entries } = await d.deploys.list(), e: any = await d.deploys.get(entries[0].key); if (i === longer) e.ttl = new Date(Date.parse(e.ttl) + 3_000_000).toISOString(); await d.deploys.put(e); ends.push(Date.parse(e.ttl)); files.push(await s.makeBackup()); s.stop(); edit(io, (w: any) => { w.mempool = {}; }); devs.push(d); await nap(20); }
    const s = await new Device(io, devs.flatMap((d) => d.made)).open(); for (const b of files) assert.ok((await s.restoreBackup(b.file, b.code)).ok);
    const r: any = await s.deploy(spec('33', 'C')), min = Number(/about (\d+) minutes/.exec(r.advice.text)?.[1]); assert.ok(r.advice.text.startsWith(SAY.deployWaits.en.split('{')[0]), r.advice.text);
    assert.ok(min >= (Math.max(...ends) - io.read().chainTime) / 60_000, `${min} minutes, and the last one takes ${(Math.max(...ends) - io.read().chainTime) / 60_000}`);
    edit(io, (w) => { w.chainTime += min * 60_000 + 2_000; w.landOnSubmit = true; }); await s.recover(); const y: any = await s.deploy(spec('33', 'C')); assert.ok(y.ok, `after the time that was said: ${y.advice?.text}`); s.stop();
  }
});
let bad = 0; for (const [name, f] of tests) try { await f(); console.log(`ok ${name}`); } catch (e) { bad++; console.log(`FAILED ${name}\n${(e as Error).stack?.split('\n').slice(0, 6).join('\n')}`); }
console.log(bad ? `unread-once unit: ${bad} of ${tests.length} FAILED` : `unread-once unit: all ok (${tests.length})`); process.exit(bad ? 1 : 0);
