// U3 "React 없는 판": the same vote page with call-guard and no React: ui/core's reducer and selectors (callView,
// closeWarning) and the framework-free driver (ui/react/driver.ts imports no React), drawn with plain DOM.
import { callView, closeWarning, text } from '../ui/core/index.ts';
import { createCallDriver, createGuardEvents } from '../ui/react/driver.ts';
import { createCallGuard, IndexedDbJournalStore, keyOf } from '../src/browser.ts';
import { providers, sdk, contract, myVotes, chainVotes, ACCOUNT } from './vote/env.ts';

const events = createGuardEvents();
const guard = createCallGuard(providers, { journal: new IndexedDbJournalStore('vote-journal', 'vote-journal-word-7q'), chain: providers.indexer, sdk, scope: ACCOUNT, onEvent: events.emit });
const driver = createCallDriver({ guard, key: keyOf(contract.contractAddress, contract.privateStateId, ACCOUNT), call: () => guard.callTx(contract), events: events.subscribe });

const root = document.getElementById('root')!;
root.innerHTML = '<main><h1>Vote</h1><p>My votes: <b data-count="mine">0</b> · On chain: <b data-count="chain">0</b></p><div class="cg-status" role="status" aria-live="polite"></div></main>';
const banner = root.querySelector<HTMLDivElement>('.cg-status')!;

function draw() {
  const v = callView(driver.main(), { nowMs: Date.now() });
  banner.dataset.state = v.state; banner.dataset.copy = v.copyKey;
  banner.replaceChildren();
  const p = document.createElement('p'); p.className = 'cg-status-message'; p.textContent = v.message; banner.append(p);
  for (const extra of [v.countdown, v.feeNote]) if (extra) { const e = document.createElement('p'); e.textContent = extra; banner.append(e); }
  for (const a of v.actions.filter((x) => !x.operatorOnly)) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.action = a.id; b.textContent = a.label;
    b.onclick = () => driver.send({ type: 'user', action: a.id }); banner.append(b);
  }
}
// 5.1.1: the close warning only while submitting / waiting
addEventListener('beforeunload', (e) => {
  const k = closeWarning(driver.models());
  if (k) { e.preventDefault(); e.returnValue = text('ko', k); }
});
driver.subscribe(draw);
driver.start();
draw();
setInterval(async () => {
  root.querySelector('[data-count="mine"]')!.textContent = String(await myVotes());
  root.querySelector('[data-count="chain"]')!.textContent = String(chainVotes());
  draw();
}, 400);
console.log('[vanilla] ready');
