// call-guard/start: a new beginning beside data that this device can never open again (I245). Three starts used to end in "tell the team", for ever: the key that opens
// the stores has changed, a record of them is damaged and has no copy, and the network was made anew under the same name (a devnet, a testnet that was reset).
//  - Never by itself: the start is refused, and StartError carries setAside(). A wrong indexerUri or half a minute of trouble must not begin anybody anew.
//  - Nothing is removed or written over: one small record outside the vault says which set of stores counts for this account, and the next set has names of its
//    own (`<name>-call-guard@<network>@1-journal`). Without that record the first set counts again.
//  - Is there a set of the network the app is on now among those that were left (the wrong indexerUri is right again), setAside() goes back to that one.
// The backup's place and its code do not depend on the set: a restore finds them.
import type { KnownNetwork } from '../vault/errors.ts';

/** now: the number of the set that counts. nets: the network of each set, where that was known when it was left or begun. */
export interface Aside { id: string; v: 1; now: number; nets: Record<string, string> }
/** how: what the reader does where there is no button "OK" (./node); after the sentence that says what is so. entry: all that is said of a request whose record is damaged. */
export interface AsideStore { get(): Promise<Aside | null>; set(r: Aside): Promise<unknown>; how?: Record<'aside' | 'asideReset' | 'asideBack' | 'entry', Record<'ko' | 'en', string>> }
/** What the names of a set begin with. I281: each network has its own from the first day (its name written so that it cannot be mistaken for another one's, in a file's name too). */
export const baseOf = (name: string, networkId: string, n = 0): string => `${name}-call-guard@${encodeURIComponent(networkId.toLowerCase())}${n > 0 ? `@${n}` : ''}`;
const nameOf = (n: KnownNetwork | undefined): string | undefined => (n?.genesis === undefined ? undefined : `${n.networkId} ${n.genesis} ${(n as { origin?: string }).origin ?? ''}`);
/** The same network; an origin counts where both have one, as in the vault. */
const same = (a: string, b: string) => { const [x, y] = [a.split(' '), b.split(' ')]; return x[0] === y[0] && x[1] === y[1] && (!x[2] || !y[2] || x[2] === y[2]); };

/** The set that counts was begun for another chain under this name, and nothing in it says so yet (it is empty). */
export const strayed = (was: Aside | null, current?: KnownNetwork): boolean => { const mine = was?.nets[was.now], here = nameOf(current); return mine !== undefined && here !== undefined && mine.split(' ')[0] === here.split(' ')[0] && !same(mine, here); };

/** was: the record as it is. stored, current: the network of the set that is left, and the one the app is on now, where they are known. back: there is a set for that one. */
export function leave(store: AsideStore, was: Aside | null, stored?: KnownNetwork, current?: KnownNetwork): { back: boolean; go: () => Promise<void> } {
  const from = was?.now ?? 0, left = nameOf(stored), here = nameOf(current), nets: Record<string, string> = { ...was?.nets, ...(left ? { [from]: left } : {}) };
  const old = here === undefined ? undefined : Object.keys(nets).find((n) => Number(n) !== from && same(nets[n], here)), next = Math.max(from, ...Object.keys(nets).map(Number)) + 1;
  return { back: old !== undefined, go: async () => {
    const now = await store.get(); if ((now?.now ?? 0) === from) await store.set({ id: 'aside', v: 1, now: old === undefined ? next : Number(old), nets: old === undefined && here ? { ...nets, [next]: here } : nets }); // (another tab did it already: once is enough)
    (globalThis as { location?: { reload?: () => void } }).location?.reload?.(); // a page begins again; a program is started again
  } };
}
