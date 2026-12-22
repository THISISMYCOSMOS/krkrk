#!/bin/bash
# a1.sh <v> <run> <mode> <gap: now|rec> : one intent (+1). call with WMODE=mode, then the person presses again; prints chain delta vs device count
v=$1; i=$2; m=$3; gap=$4; A=/home/user/acc/dev/$v/adv.ts; W=/home/user/acc/dev/$v/d-$m-$gap-$i; mkdir -p $W; cd $W
node $A join | grep -q joined; s0=$(node $A state | grep -o 'total=.*')
WMODE=$m node $A call 1 > 1.txt 2>&1
if [ $gap = rec ]; then for k in 1 2 3 4 5 6 7 8; do node $A reconcile > r$k.txt 2>&1; grep -q '"outcome":"stored"' r$k.txt && break; sleep 3; done; [ $v = before ] && sleep 12; fi
node $A call 1 > 2.txt 2>&1
for k in 1 2 3 4; do node $A reconcile > z$k.txt 2>&1; grep -q 'RECONCILE 0' z$k.txt && break; sleep 5; done; sleep 7
s1=$(node $A state | grep -o 'total=.*')
echo "[$v $m $gap #$i] before {$s0} after {$s1} | 1st: $(grep -oE 'ERR [A-Za-z]+|CALL OK' 1.txt) $(grep -o 'wasNotSent=[a-z]*' 1.txt) | 2nd: $(grep -oE 'ERR [A-Za-z]+|CALL OK' 2.txt) | handed to node: $(cat 1.txt 2.txt | grep -c 'WALLET forwarded') | left $(node $A doctor | grep -o 'PENDING.*')"
