// I730 on Node: the program writes the address of its contract one way today and another way tomorrow (an environment variable): it is one contract.   node test/address.node.unit.ts
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { SPEC, handed, openNode } from './node.fixture.ts';

const all = mkdtempSync(path.join(tmpdir(), 'cg-address-')); process.on('exit', () => rmSync(all, { recursive: true, force: true })); let n = 0;
const UP = SPEC.contractAddress.toUpperCase();
for (const [first, second] of [[UP, SPEC.contractAddress], [SPEC.contractAddress, UP], [`0x${UP}`, SPEC.contractAddress]]) for (const plain of [false, true]) {
  const at = path.join(all, String(n++)), world = path.join(at, 'world'); mkdirSync(world, { recursive: true }); writeFileSync(path.join(world, 'hold'), ''); // nothing gets into a block
  const o = { world, dir: path.join(at, 'data'), hooks: { bytes: true } as any, env: { timing: { waitMs: 60 } } }, { privateStateId, ...rest } = SPEC, spec = (a: string) => ({ ...rest, ...(plain ? {} : { privateStateId }), contractAddress: a }) as any;
  const press = async (a: string, fresh: boolean, what: string) => { const s = await openNode(o, { backup: 'remind' }), j: any = await (fresh && !plain ? s.joinAsNew(spec(a), { votes: 0, secret: 's' } as any) : s.join(spec(a))); assert.ok(j.ok, String(j.error)); const r = await j.contract.callTx.vote(what); await s.stop(); return r.advice.code; };
  assert.equal(await press(first, true, 'one'), 'checking'); assert.equal(new Set(handed(world)).size, 1);
  assert.match(await press(second, false, 'one'), /^(checking|previous-call-open)$/); assert.equal(new Set(handed(world)).size, 1, `${first} then ${second}: the same request is one transaction`);
  if (!plain) { assert.equal(await press(second, false, 'two'), 'previous-call-open'); assert.equal(new Set(handed(world)).size, 1, 'nothing is built on a state that is not there yet'); }
}
console.log(`ok I730 Node: ${n} times, the next run writes the address another way, and the request is the same one`);
process.exit(0);
