# G3 대조군 official-best-real 봉인

- 작성: 맥락 없는 Opus 1명, /home/user/g3에서 격리(call-guard·이 저장소·프로젝트 파일 읽지 않기 규칙). 2026-12-21 11:50:17–12:27:59 UTC(37분 42초, 상한 4시간).
- 라이브러리 소스 465줄(빈 줄 빼면 427), 시험 749줄. 공식 example-counter 273f083에 붙임(6.0 이관 포함).
- 방식: 증명 전 prepared 기록, submitTx 감싸서 노드 전에 txId·바이트·마감 기록, 같은 바이트 재제출, 체인 시각+벽시계 둘 다 마감 지나야 만료, 결과 모를 때 새 호출 거부, Web Locks.
- 적격 확인(작성자 증거, evidence/): devnet 정상 호출 SucceedEntirely, 제출 직후 SIGKILL 뒤 복구 applied, 브라우저 page.reload 중 대기 뒤 applied(가짜 망), 공식 경로만 쓴 대조는 영구 분실. **독립 적격 확인(정상·새로고침, 실제 devnet, 다른 세션)은 G3 격자 전에 따로 돌려요.** 그 결과로 이 봉인을 바꾸지 않아요(부적격이면 사용자 카드).
- 봉인 해시(find official-best-real -type f | sort | xargs sha256sum | sha256sum): `13e1658389fa4f9fc7af54fe7022f4d189bc565214118a5aa523f43112922a50`
- 봉인 뒤 이 폴더는 고치지 않아요. 격자 어댑터는 lab/subjects 쪽에 따로 써요.
- 조정자 메모: 이 대조군은 강해요(같은 바이트 재제출, 계정·잠금 포함). 멈추는 선 4(G3 미통과)에 걸릴 위험이 실제로 있어요.
