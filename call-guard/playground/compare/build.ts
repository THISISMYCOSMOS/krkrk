// Builds the comparison page into playground/dist/compare/ (static files; nothing it needs comes from elsewhere but the
// Pretendard web font). The apps never call the ledger's WASM: its modules come in only because the official Level
// store imports them, so the 24 MB of .wasm are left out and any call into them throws. The two values
// compact-runtime reads from them at load (MAX_FIELD, DUMMY_ADDRESS) are given here.
//   node playground/compare/build.ts [pinned commit] && node playground/serve.ts 8080   -> http://localhost:8080/compare/
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';
import { bundle } from '../../test/browser-devnet/build.ts';

/** The largest element of the BLS12-381 scalar field: what maxField() answers. */
const MAX_FIELD = '52435875175126190479447740508185965837690552500527637822603658699938581184512';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '../dist/compare');
const FONT = '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">';
const read = (f: string) => fs.readFileSync(path.join(here, f), 'utf8');
const css = (f: string) => read(f).replaceAll('Pretendard,', "'Pretendard Variable',Pretendard,");
const git = (...a: string[]) => execFileSync('git', a, { cwd: here, encoding: 'utf8' }).trim();
const version = JSON.parse(fs.readFileSync(path.join(here, '../../package.json'), 'utf8')).version;
// the commit of the library itself (not of this page), marked when its files are changed
const LIB = ['../../src', '../../ui'];
const pin = process.argv[2]; // a pinned commit to name instead: refused when the library here is not that commit's
if (pin && (git('diff', '--stat', pin, '--', ...LIB) || git('status', '--porcelain', '--', ...LIB))) throw new Error(`src/ or ui/ differs from ${pin}`);
const lib = pin ?? git('log', '-1', '--format=%h', '--', ...LIB) + (git('status', '--porcelain', '--', ...LIB) ? '+' : '');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const js = async (entry: string) => {
  const b = await bundle(path.join(here, entry));
  const f = entry.replace(/\.tsx$/, '.js');
  fs.writeFileSync(path.join(out, f), (await transform(b.js, { minify: true, target: 'es2022', format: 'esm' })).code);
  return { f, wasm: [...b.wasm.keys()] };
};
const head = (title: string) => `<!DOCTYPE html>\n<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>`;
for (const side of ['plain', 'guarded']) {
  const { f, wasm } = await js(`${side}.tsx`);
  // wasm-bindgen shapes: maxField -> [externref index, error, failed], dummyContractAddress -> [pointer, length] into memory
  const stub = `globalThis.__wasm={};{const zeros=new TextEncoder().encode('0'.repeat(64)),nop=()=>{};for(const n of ${JSON.stringify(wasm)})__wasm[n]={exports:new Proxy({maxField:()=>[0,0,0],__wbindgen_externrefs:{get:()=>${MAX_FIELD}n},__externref_table_dealloc:nop,dummyContractAddress:()=>[0,64],memory:{buffer:zeros.buffer},__wbindgen_free:nop,__wbindgen_start:nop},{get:(t,k)=>t[k]??(()=>{throw new Error('compare page: ledger wasm is not loaded ('+String(k)+')')})})}}`;
  fs.writeFileSync(path.join(out, `${side}.html`), `${head(side)}${FONT}<style>${css('app.css')}</style></head><body><div id="root"></div><script>${stub}</script><script type="module" src="./${f}"></script></body></html>\n`);
}
const page = await js('page.tsx');
fs.writeFileSync(path.join(out, 'index.html'), read('index.html').replace('/*css*/', () => css('page.css')).replace('<!--font-->', FONT).replace('page.js', page.f).replaceAll('{{version}}', version).replaceAll('{{lib}}', lib));
for (const f of fs.readdirSync(out)) console.log(`${f} ${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} KB`);
