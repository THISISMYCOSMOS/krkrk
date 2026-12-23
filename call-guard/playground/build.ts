// Builds the demo page (and the U3 vote pages) into playground/dist/<page>/ with esbuild, through the repo's browser
// bundler (test/browser-devnet/build.ts: the official Level store pulls the ledger WASM, which that bundler loads).
// Every file the page needs is in its folder: open it from any static server on localhost, no network.
//   node playground/build.ts            -> playground/dist/{demo,vote-plain,vote-guarded,vanilla}/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '../test/browser-devnet/build.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PAGES: Record<string, { entry: string; title: string }> = {
  demo: { entry: 'main.tsx', title: 'call-guard demo' },
  'vote-plain': { entry: 'vote/plain.tsx', title: 'vote (plain SDK)' },
  'vote-guarded': { entry: 'vote/guarded.tsx', title: 'vote (call-guard)' },
  vanilla: { entry: 'vanilla.ts', title: 'vote (call-guard, no React)' },
};
// Plain, neutral: browser defaults plus enough layout to put the two devices side by side.
const CSS = 'body{font-family:system-ui,sans-serif;margin:16px;line-height:1.4}.cols{display:flex;gap:16px;align-items:flex-start}.col{flex:1;border:1px solid #999;padding:8px 12px}.knobs{border:1px dashed #999;padding:8px 12px;margin-top:16px}button{margin:2px 4px 2px 0}.cg-status,.cg-decision,.cg-backup{border:1px solid #bbb;padding:6px 10px;margin:8px 0}label{margin-right:8px}@media(max-width:640px){.cols{flex-direction:column}.col{box-sizing:border-box;width:100%}input{max-width:100%;box-sizing:border-box}label{display:block;margin:4px 0}}';

export async function buildAll(only?: string[]) {
  const out = path.join(here, 'dist');
  for (const [name, p] of Object.entries(PAGES)) {
    if (only && !only.includes(name)) continue;
    const dir = path.join(out, name);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(path.join(dir, 'wasm'), { recursive: true });
    const b = await bundle(path.join(here, p.entry));
    fs.writeFileSync(path.join(dir, 'page.js'), b.js);
    // the bundler's loader fetches /wasm/<n> and imports /page.js from the server root: make both relative to the page
    fs.writeFileSync(path.join(dir, 'loader.js'), b.loader.replace("fetch('/wasm/' + n)", "fetch(new URL('./wasm/' + n, import.meta.url))").replace("import('/page.js')", "import(new URL('./page.js', import.meta.url).href)"));
    for (const [n, abs] of b.wasm) fs.copyFileSync(abs, path.join(dir, 'wasm', n));
    fs.writeFileSync(path.join(dir, 'index.html'), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${p.title}</title><link rel="icon" href="data:,"><style>${CSS}</style></head><body><div id="root"></div><script type="module" src="./loader.js"></script></body></html>\n`);
    console.log(`playground: ${name} -> ${path.relative(process.cwd(), dir)} (${(b.js.length / 1e6).toFixed(1)} MB js, ${b.wasm.size} wasm)`);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) await buildAll(process.argv.slice(2).length ? process.argv.slice(2) : undefined);
