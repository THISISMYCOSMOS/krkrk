#!/bin/bash
cd /home/user/acc2/clean/repo/call-guard; mkdir -p /home/user/acc2/logs/a5; S=/home/user/acc2/logs/a5/summary.txt; : > $S; git checkout -q test/logs
r() { n=$1; shift; s=$(date +%s); timeout 5400 "$@" > /home/user/acc2/logs/a5/$n.log 2>&1; echo "$n exit $? $(( $(date +%s)-s ))s" >> $S; }
r portable npm run -s test:portable; r upgrade npm run -s test:upgrade; r twoproc npm run -s test:twoproc; r pack npm run -s test:pack; r browser npm run -s test:browser; r browser-plaintext npm run -s test:browser-plaintext; r vault-browser npm run -s test:vault-browser; r ui-react npm run -s test:ui-react; r fc30000 env FC_RUNS=30000 node test/invariants.prop.ts; r flow-mutants node test/flow.mutants.ts; r mutants node test/mutants.ts --ref HEAD
echo DONE >> $S
