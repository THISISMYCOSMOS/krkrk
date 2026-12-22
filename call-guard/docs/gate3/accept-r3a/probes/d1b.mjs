// d1-rejected-after-relay of the review with the one line that threw changed: the advised second press may answer RefusedCallLandedError
// (nothing sent), which is the behaviour under test. Prints how many times the one intent landed.
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync(new URL('./d1-rejected-after-relay.mjs', import.meta.url), 'utf8');
const out = src.replace("  let e; try { await g.callTx(CALL); } catch (x) { e = x; }", "  let e = { name: 'saved (no error)' }; try { await g.callTx(CALL); } catch (x) { e = x; }")
  .replace(/  const v = callView[^\n]*\n/, '').replace(/  console\.log\(`   ui:[^\n]*\n/, '')
  .replace("  await g.callTx(CALL);\n", "  if (e.name === 'saved (no error)') { console.log(`   the call was saved: nothing to retry | landed ${w.landed.size}, device ${JSON.stringify(w.state.get('ps1'))}`); w.cleanup(); continue; }\n  let e2; try { await g.callTx(CALL); } catch (x) { e2 = x; }\n  console.log(`   pressed again -> ${e2?.name ?? 'sent'}`);\n")
  .replace("w.landed.size === 2 && w.state.get('ps1').votes === 1 ? 'DOUBLE SEND + first landed state lost' : 'ok'", "w.landed.size === 1 ? 'one intent, one landing' : 'ONE INTENT LANDED ' + w.landed.size + ' TIMES'");
writeFileSync(new URL('./d1b-run.mjs', import.meta.url), out); await import('./d1b-run.mjs');
