#!/bin/bash
# lane.sh <guard|start> <main wallet url> <addr file> : every devnet scene of round 2 on one contract, one after another
r=$1; export W1=$2 W2=http://127.0.0.1:7832 ADDR_FILE=$3; D=/home/user/acc2/dev; O=$D/runs-$r.txt; : > $O
one() { m=$1; w=$2; i=$3; d=$D/runs/$r-$m-$w-$i; mkdir -p $d; cd $d; case $m-$w in race-now|lace-wrap-now|refuse-now|late-now|lace-own-now) exec 9>$D/payer.lock; flock 9; $D/payer.sh;; esac; timeout 600 node $D/acc2.ts $r $m $w > out.txt 2>&1 9>&-; exec 9>&-; echo "#$i $(tail -1 out.txt | cut -c1-900)" >> $O; }
for i in 1 2 3 4 5; do one race now $i; one race settled $i; done
for i in 1 2 3 4 5; do one landed now $i; one landed settled $i; done
for i in 1 2 3 4 5; do one lace-wrap now $i; one lace-own obey $i; done
for i in 1 2 3; do one lace-wrap settled $i; one lace-own now $i; done
for i in 1 2 3 4 5; do one normal now $i; one refuse now $i; done
for i in 1 2 3 4 5; do d=$D/runs/$r-cut-now-$i; mkdir -p $d; cd $d; node $D/acc2.ts $r cut now > out.txt 2>&1; t0=$(date +%s.%N); HANG_S=200 timeout 500 node $D/acc2.ts $r recover > rec.txt 2>&1; echo "#$i cut before a byte left, then: $(tail -1 rec.txt | cut -c1-700)" >> $O; sleep 5; done
for i in 1 2 3 4 5; do HANG_S=150 one hang now $i; HANG_S=150 timeout 500 node $D/acc2.ts $r recover > rec.txt 2>&1; echo "#$i after hang, page reopened: $(tail -1 rec.txt | cut -c1-500)" >> $O; done
for i in 1 2 3; do d=$D/runs/$r-cut-resendhang-$i; mkdir -p $d; cd $d; node $D/acc2.ts $r cut now > out.txt 2>&1; RMODE=hang HANG_S=150 timeout 500 node $D/acc2.ts $r recover > rec.txt 2>&1; echo "#$i cut, the resend is relayed but never answered: $(tail -1 rec.txt | cut -c1-700)" >> $O; HANG_S=150 timeout 500 node $D/acc2.ts $r recover > rec2.txt 2>&1; echo "#$i   page reopened: $(tail -1 rec2.txt | cut -c1-500)" >> $O; done
for i in 1 2 3; do one late now $i; done
echo DONE >> $O
