// Bundles the browser test page the way the official midnight-examples UIs do.
import path from 'node:path';
import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
import { nodePolyfills } from 'vite-plugin-node-polyfills';
const here = path.dirname(new URL(import.meta.url).pathname);
export default defineConfig({
  root: here,
  logLevel: 'warn',
  plugins: [wasm(), topLevelAwait(), nodePolyfills({ include: ['buffer', 'process', 'util', 'crypto', 'stream'], globals: { Buffer: true, process: true } })],
  build: { target: 'esnext', outDir: path.join(here, '..', '..', '.browser-dist'), emptyOutDir: true },
});
