#!/bin/bash
# run.sh <run> <mode> <now|rec>: one intent (+1). call with WMODE=mode, then the person presses again; chain delta vs device delta
i=$1; m=$2; gap=$3; A=/home/user/acc2/dev/adv47.ts; W=/home/user/acc2/dev/runs/$m-$gap-$i; mkdir -p $W; cd $W
node $A join | grep -q joined; s0=$(node $A state | grep -o 'total=.*')
WMODE=$m node $A call 1 > 1.txt 2>&1
if [ $gap = rec ]; then for k in 1 2 3 4 5 6 7 8 9 10 11 12; do node $A reconcile > r$k.txt 2>&1; grep -q '"outcome":"stored"' r$k.txt && break; sleep 3; done; fi
node $A call 1 > 2.txt 2>&1
for k in 1 2 3 4 5 6; do node $A reconcile > z$k.txt 2>&1; grep -q 'RECONCILE 0' z$k.txt && break; sleep 5; done; sleep 20
s1=$(node $A state | grep -o 'total=.*')
c0=$(sed 's/total=\([0-9]*\).*/\1/' <<<"$s0"); c1=$(sed 's/total=\([0-9]*\).*/\1/' <<<"$s1"); d0=${s0##*count=}; d1=${s1##*count=}
echo "[$m $gap #$i] chain +$((c1-c0)) device +$((d1-d0)) | 1st: $(grep -oE 'ERR [A-Za-z]+|CALL OK' 1.txt) $(grep -oE 'wasNotSent=[a-z]*|wasRefused=[a-z]*' 1.txt | tr '\n' ' ')| settled: $(cat r*.txt 2>/dev/null | grep -oE '"outcome":"[a-z]*"|"reason":"[a-z-]*"' | uniq | tr '\n' ' ')| 2nd: $(grep -oE 'ERR [A-Za-z]+|CALL OK' 2.txt) in $(grep -o 'END .*' 2.txt | cut -c5-), proved: $(grep -c 'PROVE done' 2.txt) | handed to the node: $(cat 1.txt 2.txt | grep -cE 'WALLET forwarded|WALLET \(late\) forwarded|"ok":')"
