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
