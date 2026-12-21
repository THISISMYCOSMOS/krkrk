// U3: one vote page twice: plain.tsx as a plain DApp writes it (midnight-js submitCallTx, the official Level store); guarded.tsx the same page with call-guard and its screen (the diff is the integration).
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { providers, sdk, contract, myVotes, chainVotes, ACCOUNT } from './env.ts';
import { createCallGuard, IndexedDbJournalStore, keyOf } from '../../src/browser.ts';
import { useCallGuard, StatusBanner, useCloseWarning, createGuardEvents } from '../../ui/react/index.ts';
const events = createGuardEvents(), guard = createCallGuard(providers, { journal: new IndexedDbJournalStore('vote-journal', 'vote-journal-word-7q'), chain: providers.indexer, sdk, scope: ACCOUNT, onEvent: events.emit });

function VotePage() {
  const [counts, setCounts] = useState({ mine: 0, chain: 0 });
  const cg = useCallGuard({ guard, key: keyOf(contract.contractAddress, contract.privateStateId, ACCOUNT), call: () => guard.callTx(contract), events: events.subscribe });
  useCloseWarning(cg.models);
  useEffect(() => { const t = setInterval(() => myVotes().then((mine) => setCounts({ mine, chain: chainVotes() })), 400); return () => clearInterval(t); }, []);
  return (
    <main>
      <h1>Vote</h1>
      <p>My votes: <b data-count="mine">{counts.mine}</b> · On chain: <b data-count="chain">{counts.chain}</b></p>
      <StatusBanner view={cg.view} onAction={(id) => cg.act(id)} />
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<VotePage />);
console.log('[vote] ready');
