# G3 과제문 (official-best-real에 준 글 그대로, T2 직접 구현 5개에도 글자 그대로 씀)

아래 인용 블록은 2026-12-21 11:50 UTC쯤 격리 세션에 준 지시문 원문이에요(경로만 그 세션 기준). T2에서는 작업 폴더 경로(`/home/user/g3`)만 각자 폴더로 바꾸고, 나머지는 한 글자도 바꾸지 않아요.

> You are an experienced Midnight developer doing a timed, isolated engineering task. Report in Korean 해요체 at the end.
>
> ISOLATION RULES (important, this is a fair-comparison control): work only in /home/user/g3. Do NOT read, list, grep, or import anything under /home/user/krkrk, /home/user/wt, /home/user/krnightforce, /mnt/project-files, or any package named call-guard or @proof-kit/*. Do not search the web for "call-guard". Use only official Midnight material: npm packages @midnightntwrk/* (midnight-js 6.0.x), github.com/midnightntwrk/* repos, docs.midnight.network. Time cap: 4 hours of your work. Record your start time and end time (date -u) in /home/user/g3/official-best-real/TIMELOG.md.
>
> Task: "Using official midnight-js 6.x tools, make a browser DApp keep its private state across page reload, a cut connection or a crash right after submitting a transaction, and moving to another device/profile." Allowed: the official Level private state provider, exportPrivateStates/importPrivateStates, the private state carried in TxFailedError, retry, a journal you write yourself, regenerating state from keys. Build it as a small reusable library at /home/user/g3/official-best-real/ (TypeScript, Node 22+ with type stripping is fine), with a short README describing the API and what it guarantees, plus its own tests. Integrate it into the official example counter app (github.com/midnightntwrk/example-counter or the counter in github.com/midnightntwrk/midnight-examples — pick one, record the commit) so that it is used on every circuit call.
>
> Testing: a local devnet compose is at /home/user/g3/devnet (devnet.yml: node, indexer-standalone 4.4, proof-server; start dockerd yourself as root if needed: `dockerd > /tmp/dockerd-g3.log 2>&1 &`, then `docker compose -f devnet.yml -f devnet.override.yml up -d`). If the devnet can't run, test against mocks of the providers and say so. Minimum self-check: a normal call and a page-reload during a pending call do not lose state.
>
> Deliver: the library, the integration diff (git diff --numstat), line count of the library (wc -l of non-test source), TIMELOG.md, and a LIMITS.md of what it does not handle. Don't commit anywhere; just leave files in /home/user/g3. Report: where files are, line counts, time spent, what you tested and real output lines, known limits.
