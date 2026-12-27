// I306: two tabs of one app. What one of them brings to its end, the other one hears of at once: an app switches its button off while a row says "checking", and the second tab's
// watch would look again after a minute only. In both the journals are the browser's (IndexedDB) and tell each other over a BroadcastChannel. Run: node test/tabs.unit.ts
import assert from 'node:assert/strict';
import type { Recovery, StartSession } from '../start/index.ts';
import { Browser, used } from './aside.fixture.ts';
import { fresh, join } from './backup-first.fixture.ts';
import { block, edit, memoryWorld } from './deploy.fixture.ts';

const limit = setTimeout(() => { console.error('no end within 60 s'); process.exit(1); }, 60_000); limit.unref();
const until = async (f: () => boolean, ms: number) => { const end = performance.now() + ms; while (!f() && performance.now() < end) await new Promise((r) => setTimeout(r, 5)); return f(); };
const tab = async (b: Browser) => { const t = { s: undefined as unknown as StartSession, off: false, heard: [] as string[] }; t.s = await b.start({ onChange: (rs: Recovery[]) => { t.off = rs.some((r) => r.advice.kind === 'auto'); t.heard.push(rs.map((r) => r.advice.code).join()); } }); return t; };
let passed = 0; const ok = (what: string) => { passed++; console.log(`ok ${what}`); };

const b = new Browser(memoryWorld()); b.timing = { waitMs: 20_000 }; await used(b);
{
  const one = await tab(b), c = await join(one.s); edit(b.io, (w) => { w.landOnSubmit = false; }); const press = c.vote(2n); assert.ok(await until(() => Object.keys(b.io.read().mempool).length === 1, 5_000));
  const two = await tab(b); assert.deepEqual(two.s.recovered.map((r) => r.advice.code), ['checking']); await until(() => two.off, 2_000); assert.ok(two.off, 'the button of the second tab is off');
  edit(b.io, (w) => { w.landOnSubmit = true; }); block(b.io); assert.equal((await press).ok, true);
  const t = performance.now(), on = await until(() => !two.off, 3_000); assert.ok(on, `the second tab still has its button off ${Math.round(performance.now() - t)} ms after the first one said "done": ${two.heard.join(' | ')}`);
  assert.equal((await (await join(two.s)).vote(3n)).ok, true, 'and its next press goes'); ok(`a request: the other tab's button comes back ${Math.round(performance.now() - t)} ms after`); one.s.stop(); two.s.stop();
}
{
  const one = await tab(b); edit(b.io, (w) => { w.landOnSubmit = false; }); const press = one.s.deploy({ compiledContract: {}, privateStateId: 'owner', initialPrivateState: { count: 1 } } as any); assert.ok(await until(() => Object.keys(b.io.read().mempool).length === 1, 5_000));
  const two = await tab(b); assert.equal(two.s.recovered.length, 1); await until(() => two.off, 2_000); assert.ok(two.off);
  edit(b.io, (w) => { w.landOnSubmit = true; }); block(b.io); assert.equal((await press).ok, true); assert.ok(await until(() => !two.off, 3_000), `a deployment: ${two.heard.join(' | ')}`); ok('a deployment: the same'); one.s.stop(); two.s.stop();
}
void fresh; console.log(`tabs unit: ${passed} ok`); process.exit(0);
