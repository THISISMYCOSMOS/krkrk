#!/bin/bash
# run20.sh: 20 runs each, round 1's list, against the round 2 tgz
cd /home/user/acc2; mkdir -p logs/r20
for s in "newsurf/d1-rejected-after-relay" "regress/side/s4-retrying-submitter" "regress/side/s1-foreign-dropped-resend" "regress/side/s1-shared-store-two-resumes" "regress/side/s2-false-done" "regress/side/s2-false-done shared-guard-call"; do set -- $s; b=$(basename $1)${2:+-$2}; o=/home/user/acc2/logs/r20/$b.txt; : > $o
for i in $(seq 20); do echo "## run $i" >> $o; (cd after/$(dirname $1) && timeout 120 node $(basename $1).mjs $2 2>&1; echo "exit=$?") >> $o; done; done; echo done > logs/r20/DONE
