// The situation table (criterion 13) on the Node start path (path n): the same rows, the same situations and the same questions as in the browser
// (test/situations.unit.ts, test/situations.more.unit.ts), asked of startCallGuardNode() over folders (test/situations.node.fixture.ts).
//   node test/situations.node.unit.ts [part of an id...]
import './virtual-clock.ts';
import assert from 'node:assert/strict';
import { NODE_DOCS, forms } from './situations.node.fixture.ts';
import { ACTS } from './situations.fixture.ts';
import { cells, type Cell } from './situations.run.ts';
import { jobsOf } from './situations.unit.ts';
import { X } from './situations.x.ts';
import { MORE, adoptTyped } from './situations.more.unit.ts';
import { OWN } from './situations.old.ts';
import './fast-kdf.ts';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FileJournalStore } from '../src/index.ts';
import { PW } from './deploy.fixture.ts';

const jobs = [...jobsOf([...ACTS, NODE_DOCS]), ...MORE].filter((j) => !(j.row === 'adopt' && j.col === 'a-nfc')); // (docs/status/table.ts)
/** a-nfc: the request is cut off (or the first writes of a joining are), and each start gives the password as the other keyboard types it. */
const nfc = jobs.filter((j) => (['first', 'adopt', 'cancel'].includes(j.row) ? j.col === 'cut-before' : j.col === 'cut-after') && !jobs.some((x) => x.row === j.row && x.col === 'a-nfc')).map((j) => ({ ...j, col: 'a-nfc', run: async (c: Cell) => { const f = { n: 0 }; await forms.run(f, () => j.run(c)); assert.ok(f.n > 1, 'started once only'); if (j.row === 'adopt') { const x = new X(ACTS[0], c); await adoptTyped(x); x.w.stop();  } } }));
const old = mkdtempSync(path.join(tmpdir(), 'cg-pieces-')); process.on('exit', () => rmSync(old, { recursive: true, force: true })); let made = 0;
OWN.journal = () => { const dir = path.join(old, `app-${++made}`); return () => new FileJournalStore(dir, PW); };
await cells('n', [...jobs, ...nfc]);
