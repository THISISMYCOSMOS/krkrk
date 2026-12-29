// The defects the stress test found, as the short stories it left (test/stress/found.json, docs/STRESS.md): none of them is there any more.      node test/found.unit.ts [part of a name]
import './virtual-clock.ts';
import './stress/per-tab.ts'; // (before the product)
import { readFileSync } from 'node:fs';
import type { Story } from './stress/story.ts';

const { Teller } = await import('./stress/story.ts'), only = process.argv[2]; let bad = 0; process.on('warning', () => {});
for (const [name, story] of Object.entries(JSON.parse(readFileSync(new URL('./stress/found.json', import.meta.url), 'utf8')) as Record<string, Story>)) if (!only || name.startsWith(only)) { const r = await new Teller(story).run(); if (r.bad.length) bad++; console.log(`${r.bad.length ? 'RED' : 'ok'} ${name}${r.bad.length ? `: ${r.bad[0].slice(0, 300)}` : ''}`); }
process.exit(bad ? 1 : 0);
