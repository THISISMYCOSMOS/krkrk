start: 2026-12-21T14:59:15Z  (date -u)
end:   2026-12-21T15:39:33Z  (date -u)
elapsed by that clock: ~40 min (cap was 4 h)

Rough breakdown: reading midnight-js 6.0.0 d.ts/js (types, contracts, level provider, testkit-js) ~10 min; library + mock tests
~10 min; porting example-counter 4.0.4 -> 6.0.0 + compiling the contract with compactc 0.37.0 ~10 min; devnet runs
(each run re-syncs the wallet, ~40-70 s) ~15 min; Chrome/Vite test ~8 min; docs ~5 min.
