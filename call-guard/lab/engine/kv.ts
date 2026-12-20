// lab device storage: key-value stores that keep bigint and Uint8Array exactly (call-guard/seal's codec).
// MemoryKv here (tests, one-process devices); NodeKv in kv-node.ts (files: survives a SIGKILL); BrowserKv in
// kv-browser.ts (IndexedDB: survives a closed tab). No node: imports in this file.
import { encode, decode } from '../../src/seal.ts';
import type { Kv, LabStorage } from './contract.ts';

export class MemoryKv implements Kv {
  readonly m: Map<string, string>;
  constructor(m = new Map<string, string>()) { this.m = m; }
  async get(k: string) { const s = this.m.get(k); return s === undefined ? null : decode(s); }
  async set(k: string, v: unknown) { this.m.set(k, encode(v)); }
  async delete(k: string) { this.m.delete(k); }
  async keys() { return [...this.m.keys()]; }
  async clear() { this.m.clear(); }
}

/** In-memory storages by id (same id = same device; lost with the process). */
const MEM = new Map<string, Map<string, Map<string, string>>>();
export function memoryStorage(id: string): LabStorage {
  let s = MEM.get(id); if (!s) MEM.set(id, (s = new Map()));
  const kvs = s;
  return { id, kind: 'node', dir: `mem:${id}`, kv: (name) => { let m = kvs.get(name); if (!m) kvs.set(name, (m = new Map())); return new MemoryKv(m); } };
}
