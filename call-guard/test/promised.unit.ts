// What the pages tell an app developer to use has to be there: the transaction id and the contract on a row that landed (docs/START-DETAILS.md, "What the app
// does after a request"), when onBackupNeeded comes, and every package the shipped code imports, named in package.json (a strict installer brings no other).
//   node test/promised.unit.ts
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { Person, SPEC as VOTE } from './backup-first.fixture.ts';
import { Device, SPEC, block, edit, memoryWorld } from './deploy.fixture.ts';
import { ADDR } from './start.fixture.ts';

let passed = 0; const ok = (what: string) => { passed++; console.log(`ok ${what}`); };
const VOTER = { contractAddress: ADDR, privateStateId: 'voter', compiledContract: SPEC.compiledContract }, PLAIN = { contractAddress: ADDR, compiledContract: SPEC.compiledContract };

for (const plain of [false, true]) {
  const io = memoryWorld(), d = new Device(io), s = await d.open(), j = plain ? await s.join(PLAIN) : await s.joinAsNew(VOTER, { votes: 0, secret: 's' }); assert.ok(j.ok);
  edit(io, (w) => { w.landOnSubmit = false; }); const r = await (j.contract.callTx as any).vote('yes'); assert.equal(r.advice.code, 'checking'); s.stop();
  const u = await (await d.died()).open(), open = u.recovered[0]; assert.equal(open.outcome, 'pending'); assert.equal(open.txId, undefined, 'not known to be on the chain: no id that says so'); assert.equal(open.contractAddress, ADDR); u.stop();
  block(io); const t = await (await d.died()).open(), row = t.recovered[0], id = Object.keys(io.read().landed)[0]; assert.ok(['saved', 'already-done'].includes(row.advice.code), row.advice.code); assert.deepEqual([row.txId, row.contractAddress], [id, ADDR], 'the row of a request that landed while the page was closed');
  const k = await t.join(plain ? PLAIN : VOTER); assert.ok(k.ok); const again = await (k.contract.callTx as any).vote('yes'); assert.equal(again.status, 'already-done'); assert.equal(again.earlier.txId, id, 'and the press that is stopped once');
  edit(io, (w) => { w.landOnSubmit = true; }); const next = await (k.contract.callTx as any).vote('yes'); assert.ok(next.ok); assert.ok(io.read().landed[next.result.txId], 'as on a result'); t.stop();
}
ok('txId and contractAddress are on the row of a request that landed late, and on `earlier` of the press that is stopped for it; one that is still being checked has no txId');

{
  const io = memoryWorld(), said: string[] = [], s = await new Person(io).open(new Device(io), { opts: { onBackupNeeded: () => { said.push('need'); } } }), j = await s.joinAsNew(VOTE, { votes: 0, secret: 's' }); assert.ok(j.ok);
  const r = await (j.contract.callTx as any).vote('yes'); said.push('result'); assert.equal(r.advice.code, 'backup-first'); await new Promise((y) => setTimeout(y, 5)); assert.deepEqual(said, ['result', 'need']); r.setUp(); assert.equal(said.length, 3); s.stop();
  ok('START: onBackupNeeded comes right after the result of the press that was stopped for the backup, and once more by its setUp()');
}
{
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')), named = new Set([...Object.keys(pkg.dependencies), ...Object.keys(pkg.peerDependencies)]), missing = new Map<string, string>(); let seen = 0;
  for (const dir of ['src', 'start', 'vault', 'portable', 'flow', 'ui/core', 'support']) for (const f of readdirSync(path.join(root, dir), { recursive: true }) as string[]) {
    if (!f.endsWith('.ts')) continue;
    const walk = (n: ts.Node): void => {
      const from = ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly ? n.moduleSpecifier : ts.isExportDeclaration(n) && !n.isTypeOnly ? n.moduleSpecifier : ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword ? n.arguments[0] : undefined;
      if (from && ts.isStringLiteralLike(from) && !/^[./]|^node:/.test(from.text)) { const name = from.text.split('/').slice(0, from.text.startsWith('@') ? 2 : 1).join('/'); seen++; if (!named.has(name) && !builtinModules.includes(name)) missing.set(name, `${dir}/${f}`); }
      ts.forEachChild(n, walk);
    };
    walk(ts.createSourceFile(f, readFileSync(path.join(root, dir, f), 'utf8'), ts.ScriptTarget.ESNext));
  }
  assert.ok(seen > 5); assert.deepEqual([...missing], [], 'imported by the shipped code and not named in package.json');
  ok(`${seen} imports of other packages in the shipped code: each package is named in package.json`);
}
console.log(`promised unit: ${passed} ok`);
