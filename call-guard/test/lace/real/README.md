# 실제 Lace로 본 것 (I170–I173)

스토어 배포판 Lace를 고치지 않고 Chromium에 얹어, 사람 대신 창을 눌러요. 자기만 쓰는 로컬 devnet이 필요해요. 결과는 [`lace-real-2026-12-26.txt`](../../logs/lace-real-2026-12-26.txt)와 [`lace-real-2026-12-27.txt`](../../logs/lace-real-2026-12-27.txt)에 있어요.

준비:

1. devnet(노드, 인덱서, 증명 서버). Lace의 `undeployed` 주소는 9944·8088·6300으로 정해져 있어요. 다른 포트면 Chrome의 `--host-resolver-rules="MAP localhost:9944 127.0.0.1:<포트>, …"`로 돌려요.
2. 풀어 둔 Lace 확장으로 Chrome을 띄워요: `--headless=new --remote-debugging-port=9335 --load-extension=<폴더> --disable-extensions-except=<폴더>`. 새 지갑을 만들고(버리는 비밀번호, `LACE_PW`), 네트워크를 Undeployed로 바꿔요.
3. `node daemon.ts`: 시험 지갑. `/fund?to=<Lace 주소>&n=<양>`으로 NIGHT를 보내고, Lace에서 DUST 만들기를 켜요. `overlap.cjs`와 `refuse.cjs`는 `/deploy`도 필요해요.
4. `node serve.ts`: 시작 길을 쓰는 페이지(`page.ts`, 이 폴더의 `src/`·`start/` 그대로), http://localhost:3100.

| 명령 | 보는 것 |
|---|---|
| `node overlap.cjs 0 100 1000` | call-guard 없이 승인 둘을 겹쳐 물으면 누가 답을 듣나 |
| `node refuse.cjs 20` | 승인 창에서 거절: 어느 단계의 답인가, 2분 안에 들어가는 것이 있나 |
| `DAPP=http://localhost:3100 node start.cjs overlap 5` | 두 탭, 두 계약을 0.1초 안에 눌러도 둘 다 들어가나 (I171) |
| `STEP=balance\|submit … start.cjs errors 10` | 연결 규격의 오류 다섯을 단계마다 끼워 넣기 (I172) |
| `… start.cjs again 8` | 제출 때 거절된 것을 다시 누르기, 새로 고침 뒤 포함 (I170) |
| `… start.cjs check 10`, `nodust 10`, `prover 10` | 증명 전 점검 (I173) |
| `LAUNCH=… PID=… node cold.cjs 20` | 막 켠 Lace가 있는 DUST를 0이라고 하나 |
| `DAPP=http://localhost:3100 node scenes.cjs <장면> 3` | y-real이 찾은 것이 고쳐졌나(I250–I254). 장면: `worker`(뒷일꾼을 멈춤), `picked`(다른 계정을 고름), `next`(배포 뒤 바로 호출), `steps`(백업 저장소 필요), `refused`(노드가 거절), `nodust`(`LACE_ACCOUNT=1`, 빈 계정) |
| `DAPP=http://localhost:3100 node last.cjs <장면> 5` | 넘긴 뒤 저장까지의 시간(`time`), 승인한 뒤의 거절(`midproof`), 막 켜서 정말 조금뿐인 DUST(`little`, 빈 지갑의 브라우저에서) |
| `node nodesays.cjs 3` | 노드가 진짜 거래의 바이트를 물으면 무엇이라고 하나 (I253) |
| `node shapes.cjs <장면> 3` | Lace가 정말 하는 답과 오류, 글자 그대로. 장면: `balance`, `worker`, `submit`, `connect`, `proving`, `removed`, `moved`, `accounts` |
| `node shapes.make.cjs` | 그것을 `shapes.json`으로. `test/lace-shapes.unit.ts`가 써요 |

끼워 넣은 오류는 페이지의 어댑터가 던지는 것이지 Lace가 한 답이 아니에요.
