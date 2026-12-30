// I611: an object the app gave (a provider of midnight-js, a wallet), with some of its members replaced. The app's own object is only read, and its methods and getters run on itself:
//   - Object.create(given) runs them on another object: a class with #private fields throws there, and what a frozen object names cannot be assigned;
//   - a Proxy over the object itself must show what a frozen one holds, and so cannot replace it.
// So it is a Proxy over an object of our own. What is written to it stays in it, unless `through` says that it is the app's to write. shown: what is shown for a member of the app's object, read each time
// (I620: the app may put another one there).
export function overlay<T extends object>(given: T | null | undefined, own: { [k in string]?: unknown } = {}, through = false, shown: (k: string | symbol, v: unknown) => unknown = (_, v) => v): T & { [k in string]?: any } {
  const app = (given ?? {}) as any, mine = new Map<string | symbol, unknown>(Object.entries(own));
  const read = (k: string | symbol) => { if (mine.has(k)) return mine.get(k); const v = app[k]; return shown(k, typeof v === 'function' && k !== 'constructor' ? v.bind(app) : v); };
  return new Proxy({}, {
    get: (_, k) => read(k), has: (_, k) => mine.has(k) || k in app,
    set: (_, k, v) => { if (through && !mine.has(k)) return Reflect.set(app, k, v); mine.set(k, v); return true; },
    deleteProperty: (_, k) => (through && !mine.has(k) ? Reflect.deleteProperty(app, k) : (mine.delete(k), true)),
    getPrototypeOf: () => Reflect.getPrototypeOf(app), ownKeys: () => [...new Set([...mine.keys(), ...Reflect.ownKeys(app)])],
    getOwnPropertyDescriptor: (_, k) => { const d = Reflect.getOwnPropertyDescriptor(app, k); return mine.has(k) || d ? { value: read(k), writable: true, enumerable: d?.enumerable ?? true, configurable: true } : undefined; },
  }) as T & { [k in string]?: any };
}
