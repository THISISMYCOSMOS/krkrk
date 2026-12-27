// A device that is slow, with the time limits the package is shipped with (I296): what the device itself works at is not the silence of somebody else. On the clock of virtual-clock.ts: every step of
// WebCrypto takes so many ms, and nothing here waits. The whole table on such a device: SLOW=<ms> node test/situations.unit.ts (and .more, .node).
import { elapsed, slow } from './virtual-clock.ts';
import assert from 'node:assert/strict';
import { Paper, Person, SPEC, fresh, said, type Call } from './backup-first.fixture.ts';
import { Device, SPEC as DEPLOY, memoryWorld, sent } from './deploy.fixture.ts';

Device.asShipped = true;
const ok = (m: string) => console.log(`ok ${m}`), FILE_MS = 10_000;
/** A person with the backup set up who has so many contracts on this device. */
async function world(contracts: number, o: { paper?: Paper; opts?: object } = {}) {
  const io = memoryWorld(), p = new Person(io), d = new Device(io), s = await p.open(d, o as any); await p.ready(s); const call: Call = await fresh(s);
  for (let i = 1; i <= contracts; i++) await s.vault.forContract(i.toString(16).padStart(2, '0').repeat(32)).set(SPEC.privateStateId!, { votes: i });
  return { io, p, d, s, call };
}
const took = async <T>(f: () => Promise<T>): Promise<[T, number]> => { const t = elapsed(), r = await f(); return [r, Math.round(elapsed() - t)]; };

for (const where of ['store', 'file'] as const) for (const [ms, contracts] of [[20, 0], [5, 100]] as const) {
  const { p, s, call } = await world(contracts, where === 'file' ? { paper: new Paper() } : {}); slow({ ms });
  for (const word of ['a', 'b']) { const [r, t] = await took(() => call.vote(word)); assert.equal(said(r), 'ok', `${where}, ${contracts} contracts, ${ms} ms a step: pressed, and after ${t} ms ${said(r)}`); }
  const [dep, t] = await took(() => s.deploy(DEPLOY)); assert.ok(dep.ok, `${where}, deploy after ${t} ms: ${(dep as any).advice?.code}`); await p.allHeld(); slow(); s.stop();
}
ok('I296: an envelope that this device needs more than fileMs to make is waited for: the request goes with it, in the store and in a file');
{ // the work of this device is no excuse for a place that says nothing: given up on after fileMs of silence, and told as ever
  const { io, p, s, call } = await world(40); slow({ ms: 5 }); const [r, quick] = await took(() => call.vote('a')); assert.equal(said(r), 'ok');
  p.shelf.mode = 'silent'; const n = sent(io).length, [no, t] = await took(() => call.vote('b')); assert.equal(said(no), 'not-sent backup-first again'); assert.equal(typeof no.setUp, 'function'); assert.equal(sent(io).length, n);
  assert.ok(t < quick + 2 * FILE_MS, `${t} ms with a silent store, ${quick} ms with one that answers`); p.shelf.mode = 'up'; assert.equal(said(await call.vote('b')), 'ok'); await p.allHeld(); slow(); s.stop();
}
{ // nor is a step of this device that never ends: nobody waits for it forever
  const { io, p, s, call } = await world(3); assert.equal(said(await call.vote('a')), 'ok'); slow({ ms: 5 }); const c = globalThis.crypto.subtle as any, was = c.encrypt, n = sent(io).length; let hung = 0; Object.defineProperty(c, 'encrypt', { configurable: true, value: (...a: any[]) => (new Error().stack!.includes('portable/official') ? (hung++, new Promise(() => {})) : was(...a)) }); // (only the envelope is made there)
  const [no, t] = await took(() => call.vote('b')); assert.equal(said(no), 'not-sent backup-first again'); assert.ok(hung > 0 && t < 2 * 12 * FILE_MS, `${hung} hung, ${t} ms`); assert.equal(sent(io).length, n); Object.defineProperty(c, 'encrypt', { configurable: true, value: was }); slow(); await p.allHeld(); s.stop();
}
ok('I296: a store that says nothing is still given up on after fileMs beside the work of this device, and the next press goes; a step of the device that never ends holds nobody forever');
