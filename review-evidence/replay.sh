#!/usr/bin/env bash
# Run from a disposable copy of packages/call-guard after npm install and npm pack.
set -eu
E=$(cd "$(dirname "$0")" && pwd)
export PLAYWRIGHT_PATH="$PWD/review-pw.cjs"
cp "$E/pw.cjs" "$PLAYWRIGHT_PATH"
mkdir -p node_modules/@proof-kit/call-guard
tar -xzf proof-kit-call-guard-0.1.0.tgz -C node_modules/@proof-kit/call-guard --strip-components=1
sed '/^async function trial/,$d' test/browser/run.ts >test/browser/extra.ts
cat "$E/extra-browser.txt" >>test/browser/extra.ts
echo 'server.close();' >>test/browser/extra.ts
sed 's|../../src/browser.ts|@proof-kit/call-guard/browser|' test/browser/page.ts >test/browser/packed.ts
sed 's/page\.ts/packed.ts/' test/browser/extra.ts >test/browser/pack-extra.ts
patch -o test/browser/bound.ts test/browser/page.ts <"$E/bound.patch"
sed "s/page\.ts/bound.ts/;s/\['next-call', 'legacy', 'live-switch'\]/['next-call', 'live-switch']/" test/browser/extra.ts >test/browser/control.ts
result=0
for test in extra pack-extra control; do
  echo "=== $test ==="
  timeout 240 node "test/browser/$test.ts" || result=1
done
exit "$result"
