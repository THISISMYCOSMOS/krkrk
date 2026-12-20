// lab Node storage: one folder per device, one file per key (tmp + rename), so a SIGKILLed process leaves either
// the old or the new value. Same folder = same device, across processes.
import { mkdirSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync, existsSync } from 'node:fs';
import path from 'node:path';
import { encode, decode } from '../../src/seal.ts';
import type { Kv, LabStorage } from './contract.ts';

const fname = (k: string) => Buffer.from(k, 'utf8').toString('hex') + '.v';
const kname = (f: string) => Buffer.from(f.slice(0, -2), 'hex').toString('utf8');
let seq = 0;

export class NodeKv implements Kv {
  readonly dir: string;
  constructor(dir: string) { this.dir = dir; mkdirSync(dir, { recursive: true }); }
  async get(k: string) { const f = path.join(this.dir, fname(k)); if (!existsSync(f)) return null; return decode(readFileSync(f, 'utf8')); }
  async set(k: string, v: unknown) { const f = path.join(this.dir, fname(k)); const t = `${f}.${process.pid}.${++seq}.tmp`; writeFileSync(t, encode(v)); renameSync(t, f); }
  async delete(k: string) { rmSync(path.join(this.dir, fname(k)), { force: true }); }
  async keys() { return readdirSync(this.dir).filter((f) => f.endsWith('.v')).map(kname); }
  async clear() { for (const f of readdirSync(this.dir)) if (f.endsWith('.v')) rmSync(path.join(this.dir, f), { force: true }); }
}

export function nodeStorage(dir: string): LabStorage {
  mkdirSync(dir, { recursive: true });
  return { id: dir, kind: 'node', dir, kv: (name) => new NodeKv(path.join(dir, 'kv', name)) };
}
