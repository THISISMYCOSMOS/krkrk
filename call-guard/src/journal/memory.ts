// In-memory journal for tests. Same rules as the real stores (exclusive create, id-conditional put/remove, and I33 (나):
// an entry whose id cannot be read, or a failed read, makes put/remove(key, id) throw with nothing changed).
import { encode, decode } from '../core/codec.ts';
import { sha256hex } from '../core/hash.ts';
import { type JournalEntry, type JournalStore, type JournalList, JournalUnreadableError, JournalOwnershipError } from '../core/types.ts';

export class MemoryJournalStore implements JournalStore {
  m = new Map<string, string>();
  tagKey = Math.random().toString(36); // I56 (a copy of this store that is to know its entries again takes it along)
  async tag(text: string) { return sha256hex(`${this.tagKey}${sha256hex(`${this.tagKey}${text}`)}`); }
  async create(e: JournalEntry) { if (this.m.has(e.key)) return false; this.m.set(e.key, encode(e)); return true; }
  async put(e: JournalEntry) {
    const cur = await this.get(e.key); // I33 (나): unreadable or a failed read throws here, nothing written
    if (cur && cur.id !== e.id) throw new JournalOwnershipError(e.key);
    this.m.set(e.key, encode(e));
  }
  async get(key: string) {
    const s = this.m.get(key); if (s === undefined) return null;
    try { return decode<JournalEntry>(s); } catch (err) { throw new JournalUnreadableError(key, err); }
  }
  async list() {
    const out: JournalList = { entries: [], unreadable: [] };
    for (const key of this.m.keys()) {
      try { const e = await this.get(key); if (e) out.entries.push(e); } catch (err) { out.unreadable.push({ key, error: String((err as Error).message) }); }
    }
    return out;
  }
  async remove(key: string, id?: string) {
    if (id !== undefined) { const cur = await this.get(key); if (!cur || cur.id !== id) return; } // I33 (나): a failed read throws, nothing removed
    this.m.delete(key);
  }
}
