#!/bin/bash
cd /home/user/wt/accept2/call-guard; M=/home/user/acc2/lab/start-tgz.ts; O=/home/user/acc2/lab
node lab/cli.ts lab --bench --subject-module $M --subjects start-default --runs 10 --out $O/grid-block > $O/grid-block.log 2>&1; echo "grid-block exit $?" >> $O/status
START_WATCHMIN=default node lab/cli.ts lab --bench --subject-module $M --subjects start-default --runs 10 --out $O/grid-block-watch > $O/grid-block-watch.log 2>&1; echo "grid-block-watch exit $?" >> $O/status
node lab/t3/sources.ts --subject-module $M --subjects start-default,start-new,call-guard --runs 10 --out $O/src > $O/src.log 2>&1; echo "sources exit $?" >> $O/status
START_WATCHMIN=default node lab/t3/sources.ts --subject-module $M --subjects start-default --runs 10 --out $O/src-watch > $O/src-watch.log 2>&1; echo "sources-watch exit $?" >> $O/status
timeout 5400 node lab/cli.ts lab --bench --runner kill --subject-module $M --subjects start-default --runs 10 --out $O/grid-kill > $O/grid-kill.log 2>&1; echo "grid-kill exit $?" >> $O/status
echo DONE >> $O/status
