// Same bundling the official midnight-examples UIs use for the Midnight SDK in a browser.
import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
import { nodePolyfills } from 'vite-plugin-node-polyfills';

export default defineConfig({
  root: import.meta.dirname,
  logLevel: 'warn',
  plugins: [wasm(), topLevelAwait(), nodePolyfills({ include: ['buffer', 'process', 'util', 'crypto', 'stream'], globals: { Buffer: true, process: true } })],
  build: { target: 'esnext', outDir: '/tmp/dps-browser-dist', emptyOutDir: true, minify: false },
});
