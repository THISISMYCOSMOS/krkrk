#!/bin/bash
# after the guard lane: same scenes with a fresh page per press (round 1's own drivers), duplicates, wallet locked when the page reopens
D=/home/user/acc2/dev; O=$D/runs-extra.txt; : > $O; until grep -q DONE $D/runs2-guard.txt; do sleep 3; done
export WALLET_URL=http://127.0.0.1:7831 W1=http://127.0.0.1:7831 W2=http://127.0.0.1:7831 ADDR_FILE=$D/tally-addr.txt; cd $D
for i in 1 2 3 4 5; do timeout 420 $D/dup.sh $i >> $O 2>&1; sleep 10; done
for i in 1 2 3 4 5 6 7 8; do timeout 420 $D/run.sh new-page-$i race now >> $O 2>&1; sleep 15; done
for i in 1 2 3; do timeout 420 $D/run.sh new-page-$i raw-twice now >> $O 2>&1; sleep 10; done
for r in guard start; do for c in cut cut-sent; do for t in now wait; do for i in 1 2 3; do d=$D/runs/$r-$c-locked-$t-$i; mkdir -p $d; cd $d; node $D/acc2.ts $r $c now > out.txt 2>&1; THEN=$t RMODE=locked timeout 500 node $D/acc2.ts $r locked > rec.txt 2>&1; echo "#$i $c, $(tail -1 rec.txt | cut -c1-700)" >> $O; sleep 5; done; done; done; done
mkdir -p $D/runs/start-wrong; cd $D/runs/start-wrong; timeout 200 node $D/startdev.ts wrong > out.txt 2>&1; grep nobody out.txt >> $O
echo DONE >> $O
