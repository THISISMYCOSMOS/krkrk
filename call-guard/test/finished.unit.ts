// The gap of F27 (docs/fixes/r-dev.md, 5) for payments and deployments (I397): the page dies before any one of its writes. What the next page tells of it names that payment or that
// contract, by the time of its own press, and a press of another one hears nothing of it.
//   node test/finished.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import type { StartSession } from '../start/index.ts';
import { Device, SPEC, block, edit, memoryWorld, sent } from './deploy.fixture.ts';
import { Bank, NIGHT, PayDevice } from './transfer.fixture.ts';

const rest = (ms = 25) => new Promise((r) => setTimeout(r, ms));
let passed = 0; const ok = (m: string) => { passed++; console.log(`ok ${m}`); };
const press = (what: 'pay' | 'deploy', s: StartSession, id: string): Promise<any> => (what === 'pay' ? s.transfer({ paymentId: id, outputs: [{ kind: 'unshielded', type: NIGHT, value: 5n, recipient: 'mn_addr_undeployed1bobbobbob' }] }) : s.deploy({ ...SPEC, privateStateId: id } as any));
for (const what of ['pay', 'deploy'] as const) for (const when of ['now', 'later'] as const) {
  let cut = 0, rows = 0, twice = 0;
  for (; ; cut++) {
    const io = memoryWorld(), bank = new Bank(io), open = (x: Device): Promise<StartSession> => (what === 'pay' ? (x as PayDevice).pay({}, {}) : x.open()); if (when === 'later') edit(io, (w) => { w.landOnSubmit = false; });
    let d: Device = what === 'pay' ? new PayDevice(bank) : new Device(io), s = await open(d), heard = false; const { life } = d; life.at = life.steps.length + cut; await rest();
    const began = Date.now(), p = press(what, s, 'one').then((r) => { heard = !life.dead && r.ok; }, () => {}); if (when === 'later') for (let i = 0; i < 60 && !life.dead; i++) { await rest(5); if (Object.keys(io.read().mempool).length) { block(io); break; } }
    await p; const ended = Date.now(); await rest(300); const { dead } = life; s.stop(); await rest(120_000); edit(io, (w) => { w.landOnSubmit = true; }); d = await d.died(); s = await open(d); const at = `${what}, ${when}, cut ${cut} after ${life.steps.at(-1)}`;
    for (const r of s.recovered) {
      rows++; if (heard) twice++; if (what === 'pay') assert.equal(r.payment?.paymentId, 'one', at); else assert.equal(r.deployment?.privateStateId, 'one', at);
      if (r.pressedAt !== undefined) assert.ok(Date.parse(r.pressedAt) >= began && Date.parse(r.pressedAt) <= ended, `${at}: nobody pressed at ${r.pressedAt}`); if (heard) assert.equal(r.advice.code, 'deployed', `${at}: told twice`);
    }
    const n = sent(io).length, other = await press(what, s, 'two'); assert.ok(other.ok, at); assert.equal(other.earlier, undefined, at); assert.equal(sent(io).length, n + 1, at); s.stop(); if (!dead) break;
  }
  assert.ok(cut > 10 && rows > 5, `${cut} ${rows}`); if (what === 'pay') assert.equal(twice, 0); ok(`I397: ${what}, the block ${when}: the page died before each of ${cut} writes: what is told names it, by the time of its own press, and another press hears nothing of it (${twice} of them had been heard, with the same address)`);
}
console.log(`${passed} passed`);
