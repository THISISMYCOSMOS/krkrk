// I722: a program that makes one request and ends by itself, without cg.close(): what its answers said counts as told once it ended in good order, so no later run is stopped by it for ever.
// Each run is a process of its own.      node test/exits.unit.ts [part of a name]
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CODE, SPEC, handed, openNode } from './node.fixture.ts';
import { tempDir } from './tmp.ts';

const me = fileURLToPath(import.meta.url), PLAIN = { contractAddress: 'cc'.repeat(32), compiledContract: SPEC.compiledContract };
if (process.argv[2] === 'run') {
  const [, , , at, row, end] = process.argv as string[], s = await openNode({ world: path.join(at, 'world'), dir: path.join(at, 'data') }, { recoveryCode: CODE, backupDir: path.join(at, 'backup') });
  const of = async () => { const j = row === 'plain' ? await s.join(PLAIN) : await s.join(SPEC), k = j.ok ? j : await s.joinAsNew(SPEC, { votes: 0 }); assert.ok(k.ok, `${(k as any).advice?.code}`); return k.contract as any; };
  const r: any = row === 'deploy' ? await s.deploy({ compiledContract: {}, privateStateId: 'owner', initialPrivateState: { count: 1 } } as any) : row === 'batch' ? await (await of()).batch([{ circuit: 'vote', args: [1n] }, { circuit: 'reveal', args: [1n] }]) : row === 'steps' ? await (await of()).steps(`job ${process.pid}`, { pay: (c: any) => c.callTx.vote(1n) }) : await (await of()).callTx.vote(1n);
  process.stdout.write(`${r.ok ? 'ok' : r.status}`);
  if (end === 'exit') process.exit(0); if (end === 'fails' || (end === 'fails if not ok' && !r.ok)) process.exit(1); if (end === 'throws') throw new Error('the program is wrong'); if (end === 'killed') process.kill(process.pid, 'SIGKILL');
  if (end === 'closes') await s.close(); if (end === 'fails if not ok') process.exit(0);
} else await all();
async function all() {
const only = process.argv.slice(2).join(' '); let n = 0;
const runs = (at: string, row: string, ...ends: string[]) => ends.map((end) => { const r = spawnSync(process.execPath, [me, 'run', at, row, end], { encoding: 'utf8', timeout: 60_000 }); if (!r.stdout) throw new Error(r.stderr); return r.stdout; });
const part = (name: string, f: () => void) => { if (only && !name.includes(only)) return; f(); n++; console.log(`ok ${name}`); };
const row = (kind: string, end: string, says: string[], went: number) => part(`I722 ${kind}, ${end}`, () => {
  const at = tempDir('cg-exits-'); assert.deepEqual(runs(at, kind, ...says.map(() => end)), says); assert.equal(handed(path.join(at, 'world')).length, went);
  const data = path.join(at, 'data'), told = path.join(data, readdirSync(data).find((x) => x.includes('-call-guard@'))!, 'told'); assert.ok(!existsSync(told) || readdirSync(told).length <= 1, 'what is over is taken out');
});
row('call', 'exit', ['ok', 'ok', 'ok'], 3); // process.exit() right after the answer
for (const kind of ['plain', 'batch', 'deploy', 'steps']) row(kind, 'exit', ['ok', 'ok'], 2);
row('call', 'fails', ['ok', 'already-done', 'ok'], 2); // it may not have used the answer: stopped once, and only once
row('deploy', 'fails', ['ok', 'already-done', 'ok'], 2);
row('call', 'throws', ['ok', 'already-done', 'ok'], 2);
row('call', 'killed', ['ok', 'already-done', 'already-done'], 1); // nothing can be written then
row('call', 'closes', ['ok', 'ok'], 2);
console.log(`exits unit: ${n} ok`);
}
