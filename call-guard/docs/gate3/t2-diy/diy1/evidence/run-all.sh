#!/bin/bash
# Devnet e2e sequence; each step is its own process (= one page load).
cd /home/user/diy1/example-counter/counter-cli
R=/home/user/diy1/e2e-run/seq
rm -rf $R; mkdir -p $R
export TTL_SECONDS=${TTL_SECONDS:-180}
run() { timeout 400 npx tsx src/test/durable.e2e.ts "$@" > $R/$1-${3:-profileA}.log 2>&1; echo "[$1 ${3:-profileA}] exit=$?"; grep -E "^E2E|durable-state: (applied|failed|expired|resubmitted|rejected|discarded|submit-error)|recovery:" $R/$1-${3:-profileA}.log | sed -E 's/.*"msg":"([^"]*)".*/  log: \1/' ; }
run deploy $R
run call $R
run crash-after-submit $R
run reload $R
run crash-before-node $R
run reload $R
run call $R
run export $R
run import $R profileB
