// lab subjects: a LevelFactory for the OFFICIAL midnight-js 6.0.0 Level private-state provider whose bytes live in the
// device's lab storage, ctx.storage.kv('private-state') (lab E4: the place scene 11 wipes, and the same folder / the
// same IndexedDB across a reopen, a SIGKILLed child or a closed tab).
//
// Why not the default factory (classic-level files in a folder)? Every line of the official provider still runs here
// (account-scoped sublevels, AES-GCM with the PBKDF2 key, superjson, exportPrivateStates / importPrivateStates,
// open-per-operation with its own per-database queue); only the Level backend is swapped, through the provider's own
// `levelFactory` option (vault's tests do the same with memory-level). With classic-level the lab's wipe in scene 11
// would miss the store and the cell would compare nothing.
//
// The backend is memory-level loaded from one Kv value when the provider opens the database and written back whole
// after every put / del / batch / clear. NodeKv writes a value with tmp + rename, so a SIGKILL leaves the old or the
// new database, never half (classic-level's log gives the same per-batch atomicity).
import { MemoryLevel } from 'memory-level';
import type { Kv, LabStorage } from '../engine/contract.ts';

const KEY = (name: string) => `level:${name}`;

class KvLevel extends MemoryLevel<string, string> {
  readonly kv: Kv; readonly key: string;
  constructor(kv: Kv, key: string) { super({ storeEncoding: 'utf8' }); this.kv = kv; this.key = key; }
  private async persist() {
    const entries = await (this as any).iterator({ keyEncoding: 'utf8', valueEncoding: 'utf8' }).all();
    await this.kv.set(this.key, entries);
  }
  async _open(options: any) {
    await (MemoryLevel.prototype as any)._open?.call(this, options);
    const saved = (await this.kv.get(this.key)) as Array<[string, string]> | null;
    if (saved?.length) await (MemoryLevel.prototype as any)._batch.call(this, saved.map(([key, value]) => ({ type: 'put', key, value })), {});
  }
  async _put(k: any, v: any, o: any) { await (MemoryLevel.prototype as any)._put.call(this, k, v, o); await this.persist(); }
  async _del(k: any, o: any) { await (MemoryLevel.prototype as any)._del.call(this, k, o); await this.persist(); }
  async _batch(ops: any, o: any) { await (MemoryLevel.prototype as any)._batch.call(this, ops, o); await this.persist(); }
  async _clear(o: any) { await (MemoryLevel.prototype as any)._clear.call(this, o); await this.persist(); }
}

/** levelFactory for levelPrivateStateProvider / createVault: the database named `dbName` inside this device's storage. */
export function kvLevelFactory(storage: LabStorage) {
  const kv = storage.kv('private-state');
  return (dbName: string) => new KvLevel(kv, KEY(dbName)) as any;
}

/** The Level database name of a device (the provider queues operations per name: same storage = same queue). */
export const levelName = (storage: LabStorage, app: string) => `${app}:${storage.id}`;

/** Store passwords of the lab devices (not secret: lab devices hold only lab states). Level's policy: 16+, 3 of 4 kinds. */
export const LAB_STORE_PASSWORD = 'Lab-Store-Pw-7rQ2x9Kd';
export const LAB_BACKUP_PASSWORD = 'Lab-Backup-Pw-4mZ8w3Tn';
