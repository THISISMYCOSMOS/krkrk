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
process.exit(bad ? 1 : 0);
