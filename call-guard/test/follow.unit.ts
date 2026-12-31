// I890: what a page was told is still open is told to be over as well, whoever found it open. A watch says only what is new to itself: a restore, recover(), or a press that was turned away can show a
// row it never gave, and it then finds "nothing open" as before and says nothing: a button that is off while a row says "checking" stayed off until a reload. Run: node test/follow.unit.ts [part of a name]
import assert from 'node:assert/strict';
import type { Recovery, StartSession } from '../start/index.ts';
import { Browser, used } from './aside.fixture.ts';
import { join } from './backup-first.fixture.ts';
import { block, edit, memoryWorld } from './deploy.fixture.ts';
import { Bank, NIGHT, PayDevice } from './transfer.fixture.ts';

const only = process.argv[2], limit = setTimeout(() => { console.error('no end within 100 s'); process.exit(1); }, 100_000); limit.unref();
const until = async (f: () => boolean | Promise<boolean>, ms: number) => { const end = performance.now() + ms; while (!await f() && performance.now() < end) await new Promise((r) => setTimeout(r, 5)); return f(); }, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The page of docs/START.md, as far as its button goes. */
interface Tab { s: StartSession; off: boolean; heard: string[] }
const page = async (open: (onChange: (rs: Recovery[]) => void) => Promise<StartSession>): Promise<Tab> => { const t = { off: false, heard: [] as string[] } as Tab; t.s = await open((rs) => { t.off = rs.some((r) => r.advice.kind === 'auto'); t.heard.push(rs.map((r) => r.advice.code).join() || '-'); }); return t; };
const back = async (t: Tab, what: string, ms = 4_000) => assert.ok(await until(() => !t.off, ms), `${what}: the button stays off: ${t.heard.join(' | ')}`);
let bad = 0; const scene = async (name: string, f: () => Promise<void>) => { if (only && !name.includes(only)) return; try { await f(); console.log(`ok I890 ${name}`); } catch (e) { bad++; console.log(`RED I890 ${name}: ${String((e as Error)?.message ?? e).slice(0, 400)}`); } };

/** Two tabs of one browser that have both said that nothing is open. */
const two = async (o: { waitMs?: number } = {}) => { const b = new Browser(memoryWorld()); b.timing = { waitMs: o.waitMs ?? 20_000 }; const { code } = await used(b), open = () => page((onChange) => b.start({ onChange })), one = await open(), other = await open(); await until(() => other.heard.length > 0, 2_000); edit(b.io, (w) => { w.landOnSubmit = false; }); return { b, code, one, other }; };
const under = async (b: Browser) => assert.ok(await until(() => Object.keys(b.io.read().mempool).length === 1, 5_000)), land = (b: Browser) => { edit(b.io, (w) => { w.landOnSubmit = true; }); block(b.io); }, DEPLOY = { compiledContract: {}, privateStateId: 'owner', initialPrivateState: { count: 1 } } as any;

for (const [how, ask] of [['restore', (t: Tab, code: string) => t.s.restoreBackup(null, code)], ['takeOver', (t: Tab) => t.s.takeOver()], ['recover', async (t: Tab) => { t.off = (await t.s.recover()).some((r) => r.advice.kind === 'auto'); }]] as const) for (const what of how === 'recover' ? ['call', 'deployment'] : ['call'] /* (a deployment that this browser has already is no news of a restore) */) await scene(`${how} in one tab while the other one is at a ${what}`, async () => {
  const { b, code, one, other } = await two(), press: Promise<any> = what === 'call' ? (await join(one.s)).vote(2n) : one.s.deploy(DEPLOY); await under(b);
  await ask(other, code); assert.ok(other.off, `it is said to be checked: ${other.heard.join(' | ')}`); land(b); assert.equal((await press).ok, true); await back(other, `${how}, ${what}`); one.s.stop(); other.s.stop();
});
await scene('a deployment that was turned away because the other tab was at the same one', async () => {
  const { b, one, other } = await two({ waitMs: 700 }), press = one.s.deploy(DEPLOY); await under(b); const r = await other.s.deploy(DEPLOY); assert.equal(r.ok, false); assert.equal((await press).ok, false); one.s.stop();
  assert.ok(await until(() => other.off, 4_000), `it is said to be checked: ${other.heard.join(' | ')}`); land(b); await wait(50); const third = await page((onChange) => b.start({ onChange })); await back(other, 'deploy'); third.s.stop(); other.s.stop();
});
await scene('a payment that recover() found while the network was away', async () => {
  const io = memoryWorld(), d = new PayDevice(new Bank(io)), open = () => page((onChange) => d.pay({}, { timing: { waitMs: 60, watchMinMs: 40 }, opts: { onChange } as any })), one = await open(); edit(io, (w) => { w.landOnSubmit = true; });
  const pay = (t: Tab, paymentId: string) => t.s.transfer({ paymentId, outputs: [{ kind: 'unshielded', type: NIGHT, value: 5n, recipient: 'bob' }] } as any); assert.ok((await pay(one, 'a')).ok); const other = await open(); await other.s.recover(); await wait(100); edit(io, (w) => { w.landOnSubmit = false; }); assert.equal((await pay(one, 'b')).ok, false);
  edit(io, (w) => { w.offline = true; }); other.off = (await other.s.recover()).some((r) => r.advice.kind === 'auto'); assert.ok(other.off, `it is said to be checked: ${other.heard.join(' | ')}`); edit(io, (w) => { delete w.offline; }); block(io); for (const r of await one.s.recover()) await r.acknowledge?.(); await back(other, 'payment', 25_000); /* (15 s after a network that was away) */ one.s.stop(); other.s.stop();
});
console.log(bad ? `follow unit: ${bad} RED` : 'follow unit: ok'); process.exit(bad ? 1 : 0);
