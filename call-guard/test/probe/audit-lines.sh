#!/bin/bash
# C1 (4): print the fixed audit-target lines at DAPP-SCAN's pinned commits. Needs the 12 repos cloned (read only)
# under $THIRDPARTY (default /tmp/p0-thirdparty), each checked out at its pinned commit. Writes test/logs/probe-W0-4-audit-lines.txt.
set -e
T=${THIRDPARTY:-/tmp/p0-thirdparty}; L="$(dirname "$0")/../logs/probe-W0-4-audit-lines.txt"; L=$(realpath -m "$L")
cd "$T"
{ echo "# C1 (4) audit target lines: each row printed from 'git show <commit>:<file>' at the DAPP-SCAN pinned commit"; echo "# generated $(date -u +%FT%TZ) by test/probe/audit-lines.sh"; } > "$L"
while IFS='|' read -r n repo file line cat; do [ -z "$n" ] && continue; c=$(git -C "$repo" rev-parse --short HEAD); txt=$(git -C "$repo" show "HEAD:$file" 2>/dev/null | sed -n "${line}p" | sed -E 's/^\s+//' | cut -c1-120); printf '%-3s %-32s %s %s:%s [%s]\n      %s\n' "$n" "$repo" "$c" "$file" "$line" "$cat" "${txt:-<<MISSING>>}" >> "$L"; done <<'EOF'
1|midnight-passport-sdk|packages/adapter-browser/src/index.ts|27|H
2|midnight-passport-sdk|packages/adapter-waas/src/metadata.ts|48|H
3|capacity-exchange|packages/midnight-core/src/inMemoryPrivateStateProvider.ts|34|B
4|capacity-exchange|packages/midnight-core/src/inMemoryPrivateStateProvider.ts|37|B
5|capacity-exchange|packages/midnight-core/src/contractProviders.ts|40|A
6|example-bboard|bboard-ui/src/contexts/BrowserDeployedBoardManager.ts|226|A
7|example-bboard|bboard-ui/src/in-memory-private-state-provider.ts|147|B
8|example-bboard|bboard-ui/src/in-memory-private-state-provider.ts|159|B
9|blindcartel|web/src/lib/BrowserBlindCartelManager.ts|63|A B
10|blindcartel|web/src/lib/BrowserBlindCartelManager.ts|137|A
11|blindcartel|web/src/in-memory-private-state-provider.ts|77|B
12|blindcartel|web/src/in-memory-private-state-provider.ts|88|B
13|midnight-sealed-bid-marketplace|frontend/src/lib/midnight.ts|84|B
14|midnight-sealed-bid-marketplace|frontend/src/lib/contract.ts|110|A H
15|midnight-sealed-bid-marketplace|frontend/src/lib/secret.ts|14|A H
16|midnight-sealed-bid-marketplace|frontend/src/app/create/page.tsx|118|H
17|midnight-sealed-bid-marketplace|frontend/src/components/AuctionDashboard.tsx|103|H
18|sotto|ui/src/keys.ts|20|A B
19|sotto|ui/src/App.tsx|635|B
20|sotto|ui/src/chain.ts|84|A
21|sotto|ui/src/App.tsx|444|H
22|midnight-seabattle|battleship-ui/src/MyBattles.tsx|157|H
23|midnight-sea-battle-hackathon|src/services/private-state-provider.ts|27|A B
24|midnight-sea-battle-hackathon|src/services/private-state-provider.ts|40|A
x1|example-bboard|api/src/index.ts|69|A excluded: TODO comment, no storage code
x2|sotto|ui/src/App.tsx|531|B excluded: UI copy (the backup itself is row 19)
x3|midnight-sea-battle-hackathon|src/services/game-service.ts|66|H A excluded: consequence (throw on missing state), not a storage site
EOF
