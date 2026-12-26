// For test/wallet-line.browser.ts: one tab that asks a wallet in the line of start/wallet.ts, over the browser's own navigator.locks.
import { walletLine } from '../start/wallet.ts';
import { webLocks } from '../vault/locks.ts';
const g = globalThis as any, line = walletLine(webLocks(), { holdMs: 600, waitMs: g.waitMs ?? 5_000, tellMs: 50 });
/** ms: when the person answers; null: never. */
g.press = (name: string, ms: number | null) => { const say = (what: string) => g.tell(name, what); void line(async () => { say('asked'); await new Promise((r) => { if (ms !== null) setTimeout(r, ms); }); return name; }, { waits: (on) => say(on ? 'waits' : 'waits no more'), passed: () => say('passed'), over: new Promise(() => {}) }).then(() => say('answered'), (e) => say(`failed: ${e}`)); };
g.ready = true;
