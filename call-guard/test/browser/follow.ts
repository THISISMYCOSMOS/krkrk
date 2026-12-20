// NEGATIVE CONTROL ONLY. Providers that follow the wallet's CURRENT account (the global `acct` of page.ts) instead of
// being bound to one account. This is how a DApp goes wrong when it keeps one store object / one submitter across an
// account switch: `scope` alone cannot see it (I28). run.ts uses it to show (a) the wrong result without `scopeNow`
// and (b) that `scopeNow` keeps the journal entry instead. Real apps use page.ts `connect(account)`.
import { createCallGuard } from '../../src/browser.ts';
import type { Deps } from './page.ts';

export interface FollowOpts {
  /** pass scopeNow: () => current account (I28). Off: the "scope alone" case. */
  scopeNow?: boolean;
  /** 'follow' (default): the private-state store follows the current account; 'pinned': bound to `account`. */
  store?: 'follow' | 'pinned';
  /** 'follow' (default): the submitter (wallet session) follows the current account; 'pinned': bound to `account`. */
  submitter?: 'follow' | 'pinned';
}

export function connectFollowing(account: string, o: FollowOpts, d: Deps) {
  const cur = () => d.current();
  const store = o.store === 'pinned' ? d.storeFor(account) : {
    get: (k: string) => d.storeFor(cur()).get(k),
    set: (k: string, v: unknown) => d.storeFor(cur()).set(k, v),
  };
  const providers: any = {
    privateStateProvider: { forContract: () => store },
    midnightProvider: d.submitter(o.submitter === 'pinned' ? () => account : cur),
  };
  const guard = createCallGuard(providers, { ...d.guardOptions(), scope: account, ...(o.scopeNow ? { scopeNow: () => cur() ?? '' } : {}) });
  return { providers, guard };
}
