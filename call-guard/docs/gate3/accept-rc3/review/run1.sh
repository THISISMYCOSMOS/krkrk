#!/bin/bash
# run1.sh <v> <script rel> [args]: one run, timeout, log to logs/<v>/<name>.log
v=$1; s=$2; shift 2; cd /home/user/acc/$v/$(dirname $s); mkdir -p /home/user/acc/logs/$v
n=$(echo "${s%.mjs}" | tr / _)$( [ -n "$1" ] && echo "-$1"); timeout ${TO:-240} node $(basename $s) "$@" > /home/user/acc/logs/$v/$n${SUF}.log 2>&1; rc=$?; echo "exit=$rc" >> /home/user/acc/logs/$v/$n${SUF}.log
