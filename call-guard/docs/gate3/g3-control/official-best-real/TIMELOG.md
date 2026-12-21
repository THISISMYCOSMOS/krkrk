# TIMELOG

- Start: Mon Dec 21 11:50:17 UTC 2026 (`date -u`)
- End:   Mon Dec 21 12:27:59 UTC 2026 (`date -u`)
- Elapsed: 37 min 42 s wall clock (11:50:17 → 12:27:59), well under the 4 h cap.

## Steps (UTC)
- 11:50 start; dockerd was already running; devnet brought up with `docker compose -f devnet.yml -f devnet.override.yml up -d --force-recreate`
  (this replaced stale, exited containers with the same names left by other compose projects).
- 11:51 cloned example-counter @ 273f083 (archived, midnight-js 4.0.4) and midnight-examples @ 1cfc18e (no counter, used as the 6.0 reference).
- 11:52 compact CLI 0.5.3 installer (sha256 checked against midnight-examples toolchain.json) and compactc 0.37.0 from the official GitHub release.
- 11:55-12:05 read the midnight-js 6.0.0 type declarations; library written; 15 unit tests, then 3 multi-process SIGKILL tests.
- 12:00-12:08 example-counter ported to 6.0.0, witness added, contract compiled, cli/api ported.
- 12:10-12:15 devnet runs: deploy, normal call, crash after send, crash before send, device move in mid-call, official-only control.
- 12:16-12:20 browser harness (vite like the official UIs) on real Chrome; send-time deadline plus indexer-time expiry gate; tests rerun.
- 12:20-12:23 final devnet rerun with the final build (normal, lost reply, crash and recover).
- 12:23-12:27 two-tab scenario, docs, diff, line counts.
