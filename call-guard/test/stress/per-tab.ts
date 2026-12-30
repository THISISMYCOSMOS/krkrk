// What a module of the product (or of midnight-js) keeps in a variable of its own belongs to one page. Here all tabs of all devices are in one process, so those variables are
// given to each tab by itself: a tab that is dead, or stands still in the middle of a store operation, must not hold up the queue of another one. Import it before the product is loaded
// (with a static import, and the product with import()).
import { AsyncLocalStorage } from 'node:async_hooks';
import { registerHooks } from 'node:module';

/** Which tab, and which press in it, is at work. */
export const here = new AsyncLocalStorage<{ tab?: any; press?: any }>();
const all: { of: WeakMap<object, Map<any, any>>; none: Map<any, any> }[] = [];
/** A Map which is another one in each tab. */
class PerTab {
  private at = all.push({ of: new WeakMap(), none: new Map() }) - 1;
  private get map(): Map<any, any> { const t = here.getStore()?.tab, s = all[this.at]; if (!t) return s.none; let m = s.of.get(t); if (!m) s.of.set(t, m = new Map()); return m; }
  get size() { return this.map.size; } get(k: any) { return this.map.get(k); } set(k: any, v: any) { this.map.set(k, v); return this; } has(k: any) { return this.map.has(k); } delete(k: any) { return this.map.delete(k); } clear() { this.map.clear(); }
  keys() { return this.map.keys(); } values() { return this.map.values(); } entries() { return this.map.entries(); } forEach(f: any) { this.map.forEach(f); } [Symbol.iterator]() { return this.map[Symbol.iterator](); }
}
(globalThis as any).__PerTabMap = PerTab;
/** The start path has no coinCheck (it is an option of createCallGuard on Node), so its guards are given one here where the story says so (Story.coins, world.ts): registry(tab), or false. */
(globalThis as any).__coinCheck = () => { const t = here.getStore()?.tab; return t?.world.coinCheck?.(t) ?? false; };
const WHERE: [RegExp, RegExp][] = [
  [/\/src\/browser\.ts$/, /coinCheck: (false)(?=, liveness)/g],
  [/midnight-js-level-private-state-provider\/dist\/index\.js$/, /const (dbAccessQueues|encryptionCache) = new Map(?=\()/g],
  [/\/src\/guard\.ts$/, /const (REFUSED_AT) = new Map(?:<string, \{[^}]*\}>)?(?=\()/g],
];
export const found: string[] = [];
registerHooks({
  load(url, context, next) {
    const r = next(url, context), w = WHERE.find(([u]) => u.test(url.split('?')[0])); if (!w || r.source == null) return r;
    const text = typeof r.source === 'string' ? r.source : Buffer.from(r.source as Uint8Array).toString();
    return { ...r, source: text.replace(w[1], (_, name) => { found.push(name); return name === 'false' ? 'coinCheck: globalThis.__coinCheck()' : `const ${name} = new globalThis.__PerTabMap`; }) };
  },
});
