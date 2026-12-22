#!/bin/bash
# i47.sh <cutmode> <resend wallet mode ''|raw> <run>: cut, then a fresh process recovers at once (reconcile loop); seconds from the cut to stored
m=$1; w=$2; i=$3; A=/home/user/acc/dev/after/adv47.ts; W=/home/user/acc/dev/after/i47-$m-${w:-facade}-$i; mkdir -p $W; cd $W; node $A join >/dev/null; s0=$(node $A state | grep -o 'total=.*')
WMODE=$m node $A call 1 > 1.txt 2>&1; t0=$(date +%s.%N); : > rec.txt
for k in $(seq 12); do WMODE=$w node $A reconcile >> rec.txt 2>&1; grep -q '"outcome":"stored"' rec.txt && break; grep -q 'RECONCILE 0' rec.txt && break; sleep 1; done; t1=$(date +%s.%N); sleep 6
echo "[$m resend-by=${w:-facade} #$i] {$s0} -> {$(node $A state | grep -o 'total=.*')} | cut->stored $(echo "$t1-$t0" | bc | cut -c1-5)s in $k reconcile(s) | resend answers: $(grep -o 'NODE raw answer.*\|WALLET forwarded' rec.txt | tr '\n' ';' | cut -c1-200) | $(grep -o '"outcome":"[a-z]*","detail":"[^"]*' rec.txt | cut -c1-330 | tr '\n' '|')"
