#!/bin/bash
# run1.sh <script rel to after/, no .mjs> [args]
s=$1; shift; cd /home/user/acc2/after/$(dirname $s); mkdir -p /home/user/acc2/logs/one
n=$(echo "$s" | tr / _)$( [ -n "$1" ] && echo "-$1"); timeout ${TO:-240} node $(basename $s).mjs "$@" > /home/user/acc2/logs/one/$n${SUF}.log 2>&1; echo "exit=$?" >> /home/user/acc2/logs/one/$n${SUF}.log
