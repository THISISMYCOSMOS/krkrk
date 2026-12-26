# 백업을 올려 둘 저장소: `backupStore`

[English](BACKUP-STORE.en.md) · [시작하기로 돌아가기](START.md#백업)

앱에 서버가 있으면 이 길을 권해요. 잠근 백업이 저절로 올라가서 사람은 **복구 코드만** 적어 두면 되고, 파일을 고르거나 받을 일이 없어요. 모든 브라우저에서 돼요. 서버가 없으면 이 문서는 필요 없어요: Chrome과 Edge에서는 브라우저가 파일 하나에 저절로 쓰고, 나머지에서는 사람이 파일을 받아요.

## 앱에 붙이기

```ts
import { startCallGuard, type BackupStore } from '@proof-kit/call-guard/start';
const at = (id: string) => `/backup/${id}`; // 앱과 같은 주소에 두세요. 다른 주소면 쓸 때마다 두 번 오가요
const answer = (r: Response) => { if (!r.ok) throw new Error(`backup store: ${r.status}`); return r; }; // 던지면 "닿지 못했다"로 봐요
const backupStore: BackupStore = {
  async get(id) {
    const r = await fetch(at(id), { cache: 'no-store' });
    if (r.status === 404) return null; // 이 코드로 올라온 것이 없어요
    return { text: await answer(r).text(), version: r.headers.get('etag') ?? undefined };
  },
  async put(id, text, { ifVersion } = {}) {
    const r = await fetch(at(id), { method: 'PUT', body: text, headers: ifVersion ? { 'If-Match': ifVersion } : { 'If-None-Match': '*' } });
    if (r.status === 412) return { ok: false, conflict: true }; // 그사이에 다른 기기가 썼어요
    return { ok: true, version: answer(r).headers.get('etag') ?? undefined };
  },
  async delete(id) { answer(await fetch(at(id), { method: 'DELETE' })); },
};
const cg = await startCallGuard({ providers, name: 'my-dapp', indexerUri: INDEXER_GRAPHQL_URL, backupStore, onBackupNeeded, onBackup });
```

`onBackupNeeded`와 백업 버튼은 [시작하기](START.md)의 것을 그대로 써요. 나머지는 call-guard가 해요: 언제 올릴지, 무엇을 담을지, 다른 기기가 썼는지.

## 서버

[`examples/backup-store.mjs`](../examples/backup-store.mjs)를 복사해 쓰세요. Node만 있으면 되고 48줄이에요.

```sh
DIR=./backups PORT=8787 ORIGIN=https://my-dapp.example node backup-store.mjs
```

직접 만들 때 지킬 것이에요.

| 지킬 것 | 까닭 |
|---|---|
| `If-Match`가 다르면 412를 주고 **아무것도 쓰지 않아요**. 비교와 쓰기 사이에 다른 쓰기가 끼면 안 돼요 | 두 기기가 같은 때에 쓰면 늦은 쪽이 새 백업을 지워요 |
| `If-None-Match: *`이면 아무것도 없을 때만 써요 | 위와 같아요 |
| id는 `0-9a-hjkmnp-tv-z` 52자만 받아요 | 아무 이름이나 받는 파일 창고가 되지 않게 해요 |
| 목록 보기를 만들지 않아요. 접속 기록에도 id를 남기지 마세요 | id를 아는 사람은 그 자리의 백업을 받고, 덮어쓰고, 지울 수 있어요 |
| 크기(예시는 256KB)와 주소별 횟수(1분 120번)를 제한해요 | 디스크를 채우는 사람을 늦춰요. 상태가 큰 앱은 크기를 늘리세요 |
| 답은 `Cache-Control: no-store`로 줘요 | 옛 백업이 중간에서 나오지 않게 해요 |

요청 하나에 두 번 올려요. 보내기 바로 전에 한 번, 결과를 알리고 1초쯤 뒤에 한 번이에요. 두 번째는 끝난 요청을 빼려는 것이라, 못 올려도 사람에게 알리지 않고 다시 해요.

`version`을 안 주는 저장소도 돼요. 그때는 call-guard가 쓰기 바로 전에 읽어서 비교해요. **두 기기가 바로 그 사이에 함께 쓰면 하나가 지워질 수 있어요.**

## 이 코드 하나가 전부예요

- **복구 코드만 알면 백업을 받아서 열 수 있어요.** 데이터와 서명 키를 다 쓸 수 있다는 뜻이에요. 사람에게 코드를 다른 사이트에 넣지 말라고 알려 주세요. `setUpBackup()`이 주는 문장에 이 말이 들어 있어요.
- 파일로 하는 백업은 파일과 코드가 둘 다 있어야 열려요. 그래서 그때는 둘을 다른 곳에 두라고 말해요. 저장소를 쓰면 "다른 곳"이 없어요.
- 코드가 새면 데이터도 이미 샌 것으로 보세요. 새 코드로 바꾸는 기능은 없어요.

## 서버가 보는 것과 못 보는 것

- **내용은 못 봐요.** 코드, 지갑 계정, 계약 주소, 앱의 비공개 데이터는 올라가지 않거나 잠긴 채로만 올라가요. id는 코드에서 한쪽으로만 계산해서, id로 코드를 찾을 수 없어요.
- **언제, 어느 인터넷 주소에서 썼는지는 봐요.** 요청을 보내기 바로 전에 쓰니까, 그 시각을 체인에 올라간 거래와 맞춰 볼 수 있어요. 누가 무엇을 했는지 짐작할 수 있다는 뜻이에요.
- **그래서 비공개가 가장 중요한 앱에는 저장소보다 브라우저 파일(`setUpBackup({ with: 'window' })`, Chrome과 Edge)을 권해요.** 그 파일은 기기를 떠나지 않아요.
- **저장소는 내용에는 믿음이 필요 없고, 새것인지에는 믿음이 필요해요.** 저장소가 옛 백업을 주면 새 기기는 그것이 옛것인지 알 수 없어요. 쓰던 기기는 알아보고 다시 써요.
- 저장소가 백업을 지우거나 안 줄 수도 있어요. 이 기기의 데이터는 그대로이고, 다음 요청 때 다시 올려요.

## 저장소에 닿지 못할 때

| 때 | 되는 일 | 사람이 듣는 말 |
|---|---|---|
| 백업을 준비할 때 | 준비가 안 돼요. 다른 길로 저절로 넘어가지 않아요 | "저장소에 닿지 못해서 백업을 준비하지 못했어요. 다시 하거나 파일로 저장해 주세요." |
| 그 계약의 첫 요청, 배포, 서명 키 바꾸기 | 10초 기다리고 **보내지 않아요** | "백업을 먼저 두지 못해서 보내지 않았어요. 다시 눌러 주세요." |
| 그 뒤의 요청 | 3초 기다리고 보내요. 결과에 `backup: 'behind'`가 있어요. 저절로 다시 올려요: 30초 뒤부터 점점 늦게, 인터넷이 돌아올 때, 화면을 다시 볼 때 | 알림이 남아요: "마지막 변경이 아직 백업에 없어요. …" |
| 그 뒤의 요청, `strict: true` | 보내지 않아요 | 둘째 줄과 같아요 |
| 복구할 때 | 아무것도 바꾸지 않아요 | 닿지 못했을 때와 이 코드로 올라온 것이 없을 때의 문장이 달라요 |

값이 큰 데이터를 다루면 `strict: true`를 켜세요. 기본은 저장소 하나가 멈췄다고 앱이 함께 멈추지 않는 쪽이에요.

"파일로 저장해 주세요"를 위한 버튼은 `cg.setUpBackup({ with: 'file' })`을 부르면 돼요.

## 기기가 둘일 때

- **마지막에 복구한 기기가 이어 써요.** 새 기기에서 `cg.restoreBackup(null, 코드)`로 복구하면 그 기기가 바로 자기 백업을 올려요.
- 옛 기기는 시작할 때와 요청을 보내기 전에 그것을 알아보고 보내지 않아요: `changed-elsewhere`, "다른 기기에서 이어 쓰고 있어서 이 기기에서는 보내지 않아요. …" 백업 버튼(`setUpBackup()`)이나 `cg.takeOver()`가 새 데이터를 가져와서 이 기기가 다시 이어 써요.
- 옛 기기가 저장소에 닿지 못하면 이것을 모르고 보낼 수 있어요. `strict: true`면 그때도 보내지 않아요.
- 두 기기의 데이터를 합치지는 않아요. 이미 갈라졌으면 `backup-parted`예요.

## 지우기

`cg.forgetBackup()`은 올려 둔 백업을 지워요(저장소에 `delete`가 있어야 해요). 기기의 데이터는 그대로이고, 다음 요청 전에 백업을 다시 준비하라고 해요.
