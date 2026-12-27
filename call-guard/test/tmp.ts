// A folder of its own under the temp folder of the machine, removed when the process that made it ends. A process that is killed leaves its folders.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const made: string[] = [];
export function tempDir(prefix: string, under: string = tmpdir()): string {
  if (made.length === 0) process.on('exit', () => { for (const d of made) try { rmSync(d, { recursive: true, force: true, maxRetries: 3 }); } catch { /* a leftover fails no test */ } });
  const d = mkdtempSync(path.join(under, prefix)); made.push(d); return d;
}
