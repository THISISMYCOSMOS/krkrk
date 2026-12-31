// call-guard/start/node: a program makes several requests on one private state at the same moment (I761). One goes at a time, for each is made from what the one before it left. In a browser the second press
// is turned away with a sentence, and somebody reads it. A program has nobody who does: so there the others stand in line, in the order they came. Of one process: another process is told by `sendAgain`.
/** n: how many presses of this very request; since: when it came to the front. */
interface Place { id: string; n: number; since?: number }

/** limitMs: how long the request at the front may take before nobody waits for it any more. closed: the session ended: then turn() throws, and nothing of that press was begun. */
export function turnLine(d: { limitMs: number; closed: () => boolean }) {
  const lines = new Map<string, Place[]>(), wakes = new Set<() => void>(), wake = () => { for (const up of [...wakes]) up(); };
  const nap = (ms: number) => new Promise<void>((r) => { const up = () => { clearTimeout(t); wakes.delete(up); r(); }, t = setTimeout(up, ms); wakes.add(up); });
  return {
    /** Comes back when it is this one's turn, or when the one at the front takes too long (then the guard says how it stands); gives what lets the next one go. A request that is in the line already shares that place: the guard has one of the two go, as it always did. */
    async turn(at: string, id: string): Promise<() => void> {
      let line = lines.get(at); if (!line) lines.set(at, (line = []));
      let me = line.find((x) => x.id === id); if (me) me.n++; else line.push((me = { id, n: 1 }));
      const its = me, all = line, leave = () => { if (--its.n) return; all.splice(all.indexOf(its), 1); if (all.length) all[0].since ??= performance.now(); else if (lines.get(at) === all) lines.delete(at); wake(); };
      for (let waited = false; ; waited = true) {
        if (d.closed()) { if (!waited) return leave; /* I820: pressed after the close: there is no line any more, and the guard says how it stands, as in a browser */ leave(); throw new Error('the session was closed while this request waited for the ones before it'); }
        if (all[0] === its) { its.since ??= performance.now(); return leave; }
        const left = all[0].since! + d.limitMs - performance.now(); if (left <= 0) return leave;
        await nap(left + 1);
      }
    },
    wake,
  };
}
