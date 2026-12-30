// The defects the stress test found, as the short stories it left (test/stress/found.json, docs/STRESS.md): none of them is there any more.      node test/found.unit.ts [part of a name]
import './virtual-clock.ts';
import './stress/per-tab.ts'; // (before the product)
import { readFileSync } from 'node:fs';
import type { Story } from './stress/story.ts';

const { Teller } = await import('./stress/story.ts'), { toldOfKey } = await import('./stress/sides.ts'), only = process.argv[2]; let bad = 0; process.on('warning', () => {});
for (const [name, story] of Object.entries(JSON.parse(readFileSync(new URL('./stress/found.json', import.meta.url), 'utf8')) as Record<string, Story>)) if (!only || name.startsWith(only)) { const teller = new Teller(story), r = await teller.run(); if (r.bad.length) bad++; console.log(`${r.bad.length ? 'RED' : 'ok'} ${name}${r.bad.length ? `: ${r.bad[0].slice(0, 300)}` : ''}`); 
  // I423: the judge lets a wrong signing key pass only where no backup has the right one: here one has that of contract 1, and none has that of contract 0
  if (name === 'F46') { const { w } = teller, who = w.people[0], ats = teller.addresses.get(who)!, told = await Promise.all([0, 1].map((i) => toldOfKey(who.shelf.past, who.codes, ats[i], w.chain.keys.get(ats[i])!.key))); if (`${told}` !== 'false,true') { bad++; console.log(`RED I423 the right key is in a backup: ${told}, not false,true`); } }
}
// I512: whoever pays has not enough, or it is another account by then: "did not get onto the chain" / "not approved" of such a request is true, and the judge knows it by the chain. The same words about one that a node was given, of a payer that only the wallet
// connector is, or of a press nobody can point to, are still a false sentence
if (!only || only === 'I512') for (const [code, story] of [
  ['did-not-land', { seed: 948000, people: [{ place: 'store', devices: 2, tabs: 1 }], warm: true, events: [{ t: 0, d: 1, b: 0, k: 'do', what: 'open' }, { t: 19990, d: 0, b: -1, k: 'fault', f: 'dust', ms: 15000, n: 1e9 }, { t: 20000, d: 0, b: 0, k: 'press', w: 'w1', f: 'call', at: 0 }, { t: 26000, d: 1, b: 0, k: 'press', w: 'w1', f: 'call', at: 0 }], payer: 'moves' }],
  ['did-not-land', { seed: 805393, people: [{ place: 'store', devices: 2, tabs: 1 }], warm: true, events: [{ t: 0, d: 1, b: 0, k: 'do', what: 'open' }, { t: 19990, d: 0, b: -1, k: 'fault', f: 'account', ms: 15000, n: 1e9 }, { t: 20000, d: 0, b: 0, k: 'press', w: 'w1', f: 'call', at: 0 }, { t: 26000, d: 1, b: 0, k: 'press', w: 'w1', f: 'call', at: 0 }], payer: 'moves' }],
  ['wallet-refused', { seed: 6, people: [{ place: 'folder', devices: 1, tabs: 1 }], warm: true, events: [{ t: 181, d: 0, b: 0, k: 'press', w: 'w1', f: 'once', at: 0 }, { t: 329, d: 0, b: -1, k: 'fault', f: 'dust', ms: 36263, n: 1e9 }], payer: 'pays' }],
] as unknown as [string, Story][]) {
  const teller: any = new Teller(story), rows: any[] = [], said = teller.said; teller.said = function (...a: any[]) { if (a[4] && a[2].code === code) rows.push(a); return said.apply(this, a); }; const r = await teller.run(), { w } = teller, say = (row = rows[0]) => { const n = w.bad.length; said.apply(teller, row); return w.bad.length - n; };
  const want = (is: boolean, what: string) => { if (!is) { bad++; console.log(`RED I512 ${code}: ${what}`); } }; want(!r.bad.length, r.bad[0]); want(rows.length > 0, 'nobody said it'); if (!rows.length) continue; const [tab, , , , row] = rows[0], tx = w.presses.find((p: any) => Math.abs(Date.parse(row.pressedAt) - (p.at + p.clock)) < 400).txs[0];
  want(say() === 0, 'true, and not let pass'); tx.relayed.push(w.start); want(say() === 1, 'a node was given it, and the judge does not see that'); tx.relayed.pop();
  w.payer = undefined; want(say() === 1, 'no such payer, and it passes'); w.payer = story.payer; want(say([tab, 'row', rows[0][2], undefined, { pressedAt: new Date(0).toISOString() }]) === 1, 'of no press at all, and it passes'); w.seen.delete('dust'); w.seen.delete('account'); want(say() === 1, 'nothing of the kind happened, and it passes'); console.log(`ok I512 ${code}: true and let pass; four that are not so are seen`);
}
process.exit(bad ? 1 : 0);
