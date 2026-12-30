// I432: a database of the browser that does not open. Another page that deletes it, or a browser whose storage stands still, answers an open() with nothing at all, no error either, and whoever waits for
// it waits until a reload. So it is given up on after a while. Counted in steps of a second: a page that slept has not waited.
const STEPS = 10;
export function inTime<T>(open: Promise<T>, name: string, late: (it: T) => void, never: () => void = () => {}, stepMs = 1_000): Promise<T> {
  return new Promise<T>((ok, bad) => {
    let timer: ReturnType<typeof setTimeout> | undefined, over = false, n = 0;
    const step = () => { timer = setTimeout(() => { if (++n < STEPS) return step(); over = true; never(); bad(Object.assign(new Error(`call-guard: the database ${name} did not open within ${(STEPS * stepMs) / 1000} s; close the other tabs of this app, or reload this page`), { name: 'UnknownError', silent: true })); }, stepMs); };
    step(); open.then((it) => { clearTimeout(timer); if (over) late(it); else ok(it); }, (e) => { clearTimeout(timer); bad(e); });
  });
}
/** I622, I644: what was in the place of a salt and is none goes under a name of its own: an earlier damaged one stays. Inside the transaction that puts the new one. */
export async function putAside(meta: IDBObjectStore, salt: unknown): Promise<string> {
  const there = (n: string) => new Promise<boolean>((ok, bad) => { const r = meta.getKey(n); r.onsuccess = () => ok(r.result !== undefined); r.onerror = () => bad(r.error); });
  let n = 'salt.damaged'; for (let i = 2; await there(n); i++) n = `salt.damaged.${i}`; meta.put(salt, n); return n;
}
