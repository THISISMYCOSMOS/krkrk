// lab scene 26 (journal-unreadable), Node side: cut every journal record of a device folder in half. Everything under
// the device folder counts as journal except the private-state store (kv/private-state*, E4 / E11), lock files
// (*.lock, *.hold: a lock is not a record) and salt files (the key stays; the records are what is damaged).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function corruptJournalFiles(dir: string): number {
  let n = 0;
  const walk = (d: string) => {
    let names: string[]; try { names = readdirSync(d); } catch { return; }
    for (const f of names) {
      const p = path.join(d, f); const rel = path.relative(dir, p).split(path.sep);
      if (rel[0] === 'kv' && rel[1]?.startsWith('private-state')) continue;
      if (/\.(lock|hold|tmp)$/.test(f) || f === 'salt') continue;
      const s = statSync(p);
      if (s.isDirectory()) { walk(p); continue; }
      if (!s.isFile() || s.size < 2) continue;
      writeFileSync(p, readFileSync(p).subarray(0, Math.floor(s.size / 2))); n++;
    }
  };
  walk(dir);
  return n;
}
