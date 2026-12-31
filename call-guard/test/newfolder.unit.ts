// I782: a folder that was made keeps its name through a power cut only once the folder it is in is synced: the journals, the copies and the backup folder of a first start are there before a request goes.
//   node test/newfolder.unit.ts
import './virtual-level.ts';
import './fast-kdf.ts';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import { newRecoveryCode } from '../start/node.ts';
import { said } from './backup-first.fixture.ts';
import { SPEC, openNode } from './node.fixture.ts';
import { tempDir } from './tmp.ts';

const tmp = () => tempDir('cg-newfolder-'), ok = (m: string) => console.log(`ok ${m}`);
const at = tmp(), w = { world: path.join(at, 'world'), dir: path.join(at, 'apps', 'mine', 'data') }, backupDir = path.join(at, 'backup'), { existsSync, mkdirSync, openSync, fsyncSync, appendFileSync } = fs, was = { mkdirSync, openSync, fsyncSync, appendFileSync }, loose = new Set<string>(), fds = new Map<number, string>(), sent: string[][] = [], F = fs as any;
F.mkdirSync = (f: string, o: any) => { const l: string[] = []; for (let d = path.resolve(f); !existsSync(d); d = path.dirname(d)) l.push(d); const r = was.mkdirSync(f, o); for (const d of l) if (existsSync(d) && !d.startsWith(w.world)) loose.add(d); return r; };
F.openSync = (f: string, ...a: any[]) => { const fd = (was.openSync as any)(f, ...a); fds.set(fd, path.resolve(f)); return fd; }; F.fsyncSync = (fd: number) => { was.fsyncSync(fd); for (const d of [...loose]) if (path.dirname(d) === fds.get(fd)) loose.delete(d); };
F.appendFileSync = (f: string, ...a: any[]) => { if (String(f).endsWith('sent.log')) sent.push([...loose].filter((d) => !/\/locks(\/|$)/.test(d))); /* (a lock that a power cut takes held nothing any more) */ return (was.appendFileSync as any)(f, ...a); }; syncBuiltinESMExports();
try { const s = await openNode(w, { backupDir, recoveryCode: await newRecoveryCode() }); const j = await s.joinAsNew(SPEC, { votes: 0 }); assert.ok(j.ok); assert.equal(said(await j.contract.callTx.vote()), 'ok'); await s.close(); } finally { Object.assign(fs, was); syncBuiltinESMExports(); }
assert.deepEqual(sent.map((l) => l.map((d) => path.relative(at, d))), [[]], 'folders whose names a power cut would take, as a request goes'); ok('I782 the folders made at the first start are on the disk under their names before a request goes');
