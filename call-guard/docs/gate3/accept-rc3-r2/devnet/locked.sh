#!/bin/bash
# cut after the node has the bytes, page reopened with a locked wallet; ×2 per way
D=/home/user/acc2/dev; O=$D/runs-extra.txt
export WALLET_URL=http://127.0.0.1:7831 W1=http://127.0.0.1:7831 W2=http://127.0.0.1:7831 ADDR_FILE=$D/tally-addr.txt
for i in 1 2; do for r in guard start; do for t in now wait; do c=cut-sent; d=$D/runs/$r-$c-locked2-$t-$i; mkdir -p $d; cd $d; node $D/acc2.ts $r $c now > out.txt 2>&1; THEN=$t RMODE=locked timeout 400 node $D/acc2.ts $r locked > rec.txt 2>&1; echo "#$i $c then=$t, $(tail -1 rec.txt | cut -c1-600)" >> $O; sleep 5; done; done; done; echo DONE2 >> $O
