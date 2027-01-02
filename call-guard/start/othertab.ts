// call-guard/start: a press that is turned away because another tab runs a request there (I141, I352). When that one is over, this tab says how: the same request went in ("no need to press again"),
// or it is over and what was pressed here was not sent ("press again if you still need it"). Until somebody here heard that it went in, pressing it again is still the same wish: it goes on with
// the moment of the press that was turned away, so that what was told in the other tab meanwhile holds it (I322).
import type { JournalEntry } from '../src/core/types.ts';
import type { Press, ToldLog } from '../src/told.ts';

export interface Begun {
  /** When the wish began: this press, or the one of it that was turned away before. */ pressed: Press;
  /** The same request is under way on this page already. */ here: boolean; /** This one, or another one in its place. */ beside: boolean; /** end() was called: the first call counts (a press can be stopped while the rest of it still runs: I343). */ readonly over: boolean;
  /** heard: the answer says that it is done; away: another tab was at it, and nothing is known of its end. */ end(how: 'heard' | 'away' | undefined): void;
}
export interface OtherTab {
  /** What waits: the next press there ends it (that one says how it goes on). */ slot: string; id: string; pressed: Press;
  /** The records of what is under way there, by id; landed: over, and only its marker is left. */ open: () => Promise<{ id: string; landed?: unknown; its?: boolean }[]>; // its: false: known to be another request
  /** Ends when the other tab has let go, where a lock says so. */ first?: () => Promise<unknown>;
  /** Is it this very request? undefined: nobody can say. */ same: (e: JournalEntry) => boolean | undefined;
  /** This page looks for itself and tells what it finds; true: that was about one of these; 'open': so far only that it is being checked. */ look: (seen: ReadonlySet<string>) => Promise<boolean | 'open'>;
  /** I866: this same request, landed, whose marker lies aside (a next request took its place): no press heard of it yet, so nothing says that it was told. */ aside?: () => Promise<JournalEntry[]>;
  /** e: what landed and was told in the other tab; undefined: nothing of this request did. heard(): the person says so. */ tell: (e: JournalEntry | undefined, same: boolean | undefined, heard: () => Promise<void>) => void;
}
const KEPT = 64;

export function otherTabs(d: { told: ToldLog; ended: () => boolean; /** This page has said how the request of this record ended. */ spoken: (entry: string) => boolean; tickMs: number; toldMs: number }) {
  const wishes = new Map<string, Press>(), under = new Map<string, number>(), waiting = new Map<string, object>(), of = new Map<string, string>();
  return {
    /** The person said OK to a row about this record: with that they know of it here too. */
    acked(entry: string) { const id = of.get(entry); if (id !== undefined) { of.delete(entry); wishes.delete(id); } },
    begin(id: string, slot: string): Begun {
      let ended = false; const at = [...new Set([id, slot])], here = under.has(id), beside = under.has(slot), pressed = wishes.get(id) ?? d.told.press(); for (const x of at) under.set(x, (under.get(x) ?? 0) + 1); waiting.delete(slot);
      return { pressed, here, beside, get over() { return ended; }, end(how) {
        if (ended) return; ended = true;
        for (const x of at) { const n = under.get(x)! - 1; if (n) under.set(x, n); else under.delete(x); }
        if (how === 'heard') wishes.delete(id); // (the press beside it on this page says it to the same person)
        else if (how === 'away' && !here) { wishes.set(id, pressed); if (wishes.size > KEPT) wishes.delete(wishes.keys().next().value!); }
      } };
    },
    async wait(o: OtherTab): Promise<void> {
      const me = {}, over = () => d.ended() || waiting.get(o.slot) !== me; waiting.set(o.slot, me);
      const tick = () => new Promise<void>((r) => { const x = setTimeout(r, d.tickMs); (x as { unref?: () => void }).unref?.(); });
      /** This device did not answer (I332): asked again until it does. The person was told that this tab says how it ended, and nothing else does. */
      const reads = async <T>(ask: () => Promise<T>): Promise<T | undefined> => { for (;;) { try { return await ask(); } catch { await tick(); if (over()) return undefined; } } };
      try {
        const seen = new Set<string>(); if (o.first) await reads(o.first);
        for (let free = 0, landed = 0, n = 0; free < 2;) { // (twice: its entry may not be written yet)
          await tick(); if (over()) return;
          const open = await reads(o.open); if (!open) return; for (const x of open) { seen.add(x.id); if (x.its !== false) { of.set(x.id, o.id); if (of.size > KEPT) of.delete(of.keys().next().value!); } }
          if (o.first && open.length && ++n > 5) break; // the other tab let go and left it open: this one looks for itself
          if (open.some((x) => x.landed !== undefined)) { landed ||= performance.now(); if (performance.now() - landed > 3 * d.toldMs) break; continue; } // the other tab is gone and it landed: the watch tells it, with its own sentence. (Not at once: a tab that has told it takes it out a moment later, I206)
          free = open.length ? 0 : free + 1;
        }
        for (;;) {
          const said = await reads(() => o.look(seen)); if (said === true || said === undefined || over()) return; if (!said) break;
          // its record is on its way: whichever page takes it out, this one says how it ended (this page's own watch does, or what follows here)
          // I906: or it landed, and the page that found that keeps it until its own person has read it: then this one looks once more, and says it too
          for (let landed = 0; ;) { await tick(); if (over() || [...seen].some(d.spoken)) return; const open = await reads(o.open); if (!open) return; const its = open.filter((x) => seen.has(x.id)); if (!its.length) break; if (its.some((x) => x.landed !== undefined)) { landed ||= performance.now(); if (performance.now() - landed > 3 * d.toldMs) break; } }
        }
        const done = await reads(async () => [...await d.told.since(o.pressed, (e) => o.same(e) !== false), ...await o.aside?.() ?? []]); if (!done) return; const e = done.find((x) => o.same(x) === true) ?? done[0];
        if (!over()) o.tell(e, e && o.same(e), async () => { wishes.delete(o.id); });
      } catch { /* the watch goes on as it does without this */ } finally { if (waiting.get(o.slot) === me) waiting.delete(o.slot); }
    },
  };
}

/** What a press ends with that found the lock of what it is for with another tab (a deployment, a key). */
export const elsewhereError = (message: string, name = 'ElsewhereError') => Object.assign(new Error(`call-guard/start: ${message}`), { name, elsewhere: true as const });
export const isElsewhere = (e: unknown): boolean => (e as { elsewhere?: unknown } | null | undefined)?.elsewhere === true;
