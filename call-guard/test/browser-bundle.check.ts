// The browser entries (./browser, ./start) bundle with no node: modules. node test/browser-bundle.check.ts
import { build } from 'esbuild';
for (const entry of ['src/browser.ts', 'start/index.ts']) {
const r = await build({ entryPoints: [entry], bundle: true, platform: 'browser', format: 'esm', write: false, external: ['@midnightntwrk/*'], logLevel: 'silent', metafile: true });
const inputs = Object.keys(r.metafile!.inputs);
const bad = inputs.filter((i) => i.startsWith('node:') || /src\/(journal\/file|lock\/owner|lock\/lockfile|inflight)\.ts$|start\/(node|files|filelocks|terminal)\.ts$|classic-level/.test(i));
if (bad.length) { console.error(`browser bundle ${entry} pulls Node-only code:`, bad); process.exit(1); }
console.log(`ok browser bundle ${entry}: ${inputs.length} files, no node: modules (${(r.outputFiles[0].contents.length / 1024).toFixed(1)} KB)`);
}
