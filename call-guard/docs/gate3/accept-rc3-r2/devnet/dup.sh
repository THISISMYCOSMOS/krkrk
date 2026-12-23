#!/bin/bash
# dup.sh <run>: the submitter hands the same bytes to the node again after they are in a block (GAP=25 s); nobody presses again
i=$1; A=/home/user/acc2/dev/adv47.ts; W=/home/user/acc2/dev/runs/dup-after-inclusion-$i; mkdir -p $W; cd $W
node $A join | grep -q joined; s0=$(node $A state | grep -o 'total=.*')
GAP=${GAP:-25000} WMODE=raw-twice node $A call 1 > 1.txt 2>&1
for k in 1 2 3 4 5 6 7 8; do node $A reconcile > z$k.txt 2>&1; grep -q 'RECONCILE 0' z$k.txt && break; sleep 5; done; sleep 10
s1=$(node $A state | grep -o 'total=.*')
c0=$(sed 's/total=\([0-9]*\).*/\1/' <<<"$s0"); c1=$(sed 's/total=\([0-9]*\).*/\1/' <<<"$s1"); d0=${s0##*count=}; d1=${s1##*count=}
echo "[duplicate after inclusion #$i] chain +$((c1-c0)) device +$((d1-d0)) | node: $(grep -o 'NODE 1st answer {"ok"' 1.txt | cut -c1-15) ok, $(grep -oE 'NODE 2nd answer .*' 1.txt | grep -oE '10[0-9][0-9]: [^"]*' | head -1) | callTx: $(grep -oE 'ERR [A-Za-z]+|CALL OK' 1.txt) $(grep -o 'wasNotSent=[a-z]*' 1.txt) $(grep -oE 'outcome=[a-z]*' 1.txt) | then: $(cat z*.txt | grep -oE '"outcome":"[a-z]*"' | uniq | tr '\n' ' ')"
