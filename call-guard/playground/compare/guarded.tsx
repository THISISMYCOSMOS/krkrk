// The same app with call-guard: callTx instead of submitCallTx, and its status sentences on the screen.
import { useEffect, useRef, useState } from 'react';
import { createCallGuard, IndexedDbJournalStore, keyOf } from '../../src/browser.ts';
import { createGuardEvents, useCallGuard } from '../../ui/react/index.ts';
import { providers, sdk, spec, RUN, SIDE } from './env.ts';
import { CONTRACT } from './chain.ts';
import { mount, type Act } from './app.tsx';

const events = createGuardEvents();
const guard = createCallGuard(providers, { journal: new IndexedDbJournalStore(`compare-journal-${RUN}`, 'compare-journal-word-7q'), chain: providers.indexer, sdk, scope: 'voter', waitMs: 120_000, pollMs: 300, onEvent: events.emit });

mount(() => {
  const act = useRef<Act>({ do: 'reveal' });
  const cg = useCallGuard({ guard, key: keyOf(CONTRACT, SIDE, 'voter'), call: () => guard.callTx(spec(act.current)), events: events.subscribe, watch: { minMs: 500, maxMs: 1500, offlineMs: 1000 } });
  const [journal, setJournal] = useState(0);
  useEffect(() => { const t = setInterval(() => { guard.pending().then((p) => setJournal(p.entries.length), () => {}); }, 200); return () => clearInterval(t); }, []);
  const v = cg.view, sends = (id: string) => id === 'call' || id === 'retry';
  return {
    message: v.message, state: v.state, journal,
    tone: v.state === 'done' ? 'good' : undefined,
    busy: !['idle', 'done', 'not-sent', 'dropped'].includes(v.state),
    extra: v.actions.filter((a) => !a.operatorOnly && !sends(a.id) && a.id !== 'confirm').map((a) => <button key={a.id} type="button" onClick={() => cg.act(a.id)}>{a.label}</button>),
    press(a) {
      act.current = a;
      const go = v.actions.find((x) => sends(x.id));
      if (go) return cg.act(go.id);
      if (v.actions.some((x) => x.id === 'confirm')) { cg.act('confirm'); cg.act('call'); }
    },
  };
});
