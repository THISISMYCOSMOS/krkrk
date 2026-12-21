import { defineConfig } from 'vite';
import wasm from 'vite-plugin-wasm';
import topLevelAwait from 'vite-plugin-top-level-await';
export default defineConfig({
  resolve: { alias: { events: new URL('./node_modules/events/events.js', import.meta.url).pathname, buffer: new URL('./node_modules/buffer/index.js', import.meta.url).pathname } },
  plugins: [wasm(), topLevelAwait()],
  server: { fs: { strict: false } },
  optimizeDeps: { force: true, exclude: ['@midnightntwrk/ledger-v8', '@midnightntwrk/ledger-v9', '@midnightntwrk/onchain-runtime-v4'] },
  build: { target: 'esnext' },
});
