#!/bin/bash
# keeps the second wallet (seed 02, pays press 2) with at least 2 free dust coins: a balanced-but-never-sent tx keeps its coin booked, so the daemon is restarted
cd /home/user/acc2/dev; d=$(curl -s -m 5 localhost:7832/state | grep -oE '"dust":"[0-9]+"' | grep -oE '[0-9]+'); [ ${#d} -ge 24 ] && [ "${d:0:3}" -ge 500 -o ${#d} -ge 25 ] && exit 0
kill $(cat logs/daemon2.pid) 2>/dev/null; sleep 1; cat logs/daemon2.log >> logs/daemon2.old.log; SEED=2 PORT=7832 LOGLEVEL=warn nohup node daemon.ts > logs/daemon2.log 2>&1 9>&- & echo $! > logs/daemon2.pid
for i in $(seq 90); do grep -q "wallet daemon on" logs/daemon2.log && exit 0; sleep 1; done
