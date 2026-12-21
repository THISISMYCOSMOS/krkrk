#!/bin/bash
# Same contract as run-all.sh; repeats crash-before-node -> reload -> call.
cd /home/user/diy1/example-counter/counter-cli
R=/home/user/diy1/e2e-run/seq
export TTL_SECONDS=${TTL_SECONDS:-180}
run() { timeout 400 npx tsx src/test/durable.e2e.ts "$@" > $R/$1-${3:-profileA}-2.log 2>&1; echo "[$1 ${3:-profileA}] exit=$?"; grep -E "^E2E|durable-state: (applied|failed|expired|resubmitted|rejected|discarded|submit-error)|recovery:|retrying" $R/$1-${3:-profileA}-2.log | sed -E 's/.*"msg":"([^"]*)".*/  log: \1/' ; }
run reload $R
run call $R
