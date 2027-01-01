# 데이터 규격

`packages/protocol/src`에 zod 스키마로 구현했으며 **코드가 기준**입니다. 이 문서는 필드 전체가 아니라 규칙과 이유를 설명합니다. 이름이나 구조가 바뀌면 이 문서도 고칩니다.

## 공통 규칙

- ID는 UUID, 시간은 Unix 밀리초, 금액처럼 표시만 하는 값은 문자열을 씁니다.
- 연결할 때 **핸드셰이크 안에서** `protocolVersion`을 교환합니다. 주 버전이 다르면 다른 메시지를 읽기 전에 멈추고 업데이트 안내를 띄웁니다.
- 모르는 필드는 무시하고, 모르는 이벤트와 카드는 `fallbackText`로 표시합니다. 받을 때는 `received*` 스키마를, 만들 때는 엄격한 스키마를 씁니다.
- 새 이벤트나 카드 종류를 더할 때는 부 버전을, 요청이나 `snapshot`의 선택 값(enum)을 더할 때는 주 버전을 올립니다. 뒤의 경우 이전 버전이 메시지 전체를 읽지 못합니다. 상대가 새 요청을 아는지 `snapshot`의 새 필드로 확인하고 보내면 부 버전만 올려도 됩니다(`pc.rename`, 7.2. `connector.finish`, 7.3). `permissionMode`의 `auto`도 `pc.autoMode`로 확인하며, PC는 7.3 이하의 폰에 `auto`를 `auto_edit`으로 바꿔 보냅니다(7.4).
- 상태를 바꾸는 요청에는 `id`를 넣습니다. 같은 `id`를 다시 받으면 실행하지 않고 이전 결과를 돌려줍니다.

## 1. 바깥 봉투

중계 서버가 보는 유일한 형식입니다.

```ts
type Frame = {
  v: 1;
  from: DeviceId;    // 보낸 기기. 중계 서버가 인증한 기기와 같은지 확인
  to: DeviceId;
  sid: string;       // 연결 세션 ID
  n: number;         // 재전송 방지 번호. 방향마다 0부터 1씩 증가
  ct: Uint8Array;    // 암호화된 내용. 최대 65,535바이트
};
```

- WebSocket에서 봉투는 바이너리(`encodeFrame`), 중계 서버 자체 메시지는 JSON 문자열로 보냅니다.
- PC가 여러 폰을 받으려면 핸드셰이크 전에도 답할 곳을 알아야 해서 `from`을 두었습니다.
- `ct`가 비어 있으면 "이 세션을 더 쓸 수 없으니 다시 연결하라"는 알림입니다. PC 앱이 다시 켜져 키가 없을 때도 보내야 하므로 인증하지 않습니다. 위조해도 연결을 끊는 것 이상은 할 수 없습니다.
- 살아 있는지 확인하는 신호와 큰 메시지 나누기는 암호문 안에서 `link`가 처리합니다. 메시지 하나는 최대 8MB입니다.

**중계 서버 자체 메시지**

| 종류 | 방향 | 내용 |
|---|---|---|
| `auth.challenge` → `auth.proof` → `auth.ok` | 양쪽 | 접속할 때마다 새 임의 값에 서명. 등록되지 않은 폰만 공개 키를 함께 보냄 |
| `presence` | 서버 → 기기 | PC에는 폰의, 폰에는 PC의 접속 상태. PC가 다시 접속하면 이미 접속 중이었어도 다시 보냄 |
| `device.register`, `device.revoke` | PC → 서버 | 폰 등록과 해제. 해제하면 바로 끊음. PC 자신의 ID를 해제하면 등록 정보를 모두 지움 |
| `pairing.open`, `pairing.close` | PC → 서버 | 등록되지 않은 폰이 PC에 닿을 수 있는 5분짜리 창. 코드 연결이면 `code`를 넣음 |
| `ack`, `error` | 서버 → 기기 | PC 요청의 답에는 같은 `id`가 있음. `id`가 없는 `error`는 `PEER_OFFLINE`을 빼고 모두 연결을 끊음 |
| `push.request` | PC → 서버 | 받을 폰, 종류(`attention`/`done`/`failed`), 요청이나 실행의 ID(`ref`), 답을 기다리는 수(`badge`). 보낼 수 없으면 `error`. 서버는 폰에 보낼 때 이 PC의 ID(`pc`)를 더함. FCM은 `data`, 웹 푸시는 여는 주소 |
| `push.register`, `push.unregister` | 폰 → 서버 | 자신의 푸시 주소. FCM 토큰이나 웹 푸시 구독이며, 구독 주소는 `https://*.push.apple.com`만 허용 |

- 앱은 이 규격을 직접 다루지 않고 `link`의 `RelayClient`, `registerPc`, `findPcByCode`를 씁니다.
- 등록되지 않은 폰(손님)은 창이 열린 동안 PC하고만, 작은 봉투만 주고받습니다. 창을 닫으면 바로 끊깁니다.
- 살아 있는지는 문자열 `ping`/`pong`으로 확인합니다. 서버가 잠든 채로 답해 사용량이 들지 않습니다.

**HTTP**

| 주소 | 내용 |
|---|---|
| `GET /health` | 상태와 배포된 버전 ID |
| `POST /v1/pcs` | PC 최초 등록. 등록 키는 `Authorization` 헤더에 넣음 |
| `POST /v1/pairing/lookup` | 8자리 코드로 PC 찾기. 코드마다 5번, IP마다 5분에 10번 |
| `GET /v1/pcs/<PC ID>/connect` | WebSocket 접속 |
| `GET /v1/push` | 보낼 수 있는 푸시(`fcm`)와 웹 푸시 공개 키(`vapidPublicKey`). 이전 서버에는 없음 |
| `POST /v1/releases/latest` | 서명된 최신 버전 정보. 없으면 `null`. 등록된 기기만 |
| `POST /v1/downloads` | 발표한 버전의 설치 파일(`platform`, `version`). 등록된 기기만 |
| `POST /v1/install-links` | 안드로이드 첫 설치용 일회용 링크 만들기. PC만 |
| `POST /v1/install` | 일회용 값(`token`)으로 최신 APK 받기. 등록하지 않아도 됨 |
| `GET /v1/installers` | 최신 버전과 파일 크기, 해시. 발표한 버전이 없으면 404. 누구나 |
| `GET /v1/installers/windows`, `/macos`, `/android` | 최신 설치 파일. 누구나 |

- 업데이트 요청은 WebSocket을 쓰지 않아 프로토콜 주 버전이 달라도 됩니다. 본문에 `pcDeviceId`, `deviceId`, `signedAt`과 기기 키의 서명을 넣고, 앱은 `link`의 `UpdateClient`를 씁니다. 형식은 `packages/protocol/src/release.ts`에 있습니다.
- `401 CLOCK_SKEW`에는 서버 시각(`now`)이 있고, 앱이 그 시각으로 한 번 다시 보냅니다. `403`은 등록되지 않았거나 서명이 틀렸거나 링크를 쓸 수 없는 경우입니다.
- 버전 정보는 업데이트 키로 서명한 문자열입니다. 앱은 서명을 확인하기 전에는 내용을 믿지 않습니다([ADR 0019](../adr/0019-release-and-update.md)).

## 2. 폰 → PC 요청

| 종류 | 주요 필드 |
|---|---|
| `sync.start` | `cursors: { [roomId]: seq }`. `snapshot`으로 답함 |
| `room.create` | `roomId`(폰이 정함), `workspaceId?`, `permissionMode`, `connectorIds`, `model?`. 이미 있는 방이면 새로 만들지 않음 |
| `room.update` | `roomId`, `title?`, `pinned?`, `archived?`, `permissionMode?`, `connectorIds?`, `model?` |
| `room.history` | `roomId`, `beforeSeq`, `limit` |
| `room.delete` | `roomId`. 하던 작업을 멈추고 대화, 첨부 파일, 되돌리기용 원본, Claude의 대화 기록, 방의 전용 폴더를 지움. 사용자가 등록한 폴더는 건드리지 않음. 되돌릴 수 없어 폰에서 확인받고 보냄 |
| `room.fork` | `roomId`, `messageId`(`checkpoint`가 있는 답변), `newRoomId`(폰이 정함). 그 답변까지의 대화로 새 방을 만들고 `{ lastSeq }`로 답함. 파일은 되돌아가지 않고 두 방이 같은 폴더를 씀. 작업 중이면 거부 |
| `room.search` | `query`, `limit`. 모든 방의 내 메시지와 답변, 첨부한 파일의 이름에서 찾아 `{ hits }`로 답함. 최근 것부터이며 항목마다 `roomId`, `seq`, `ts`, `from`, `snippet`(찾은 말의 앞뒤) |
| `usage.read` | 없음. Claude 구독의 한도를 `{ limits }`로 답함. 항목마다 `kind`(`five_hour`, `seven_day`), `percent`, `resetsAt?`. 알 수 없는 한도는 빼므로 비어 있을 수 있음 |
| `message.send` | `roomId`, `text`, `attachments`, `delivery: 'next' \| 'now'` |
| `message.cancel` | `roomId`, `messageId`. 에이전트가 아직 읽지 않은 지시만 취소 |
| `run.interrupt` | `roomId`, `runId?`. 아직 시작하지 않은 대기 중인 작업은 `runId` 없이 중단 |
| `approval.respond` | `requestId`, `decision: 'allow' \| 'deny'`, `note?`(거절하며 남기는 지시, 최대 2,000자), `allowEdits?`(이번 작업의 나머지 편집도 허용. `canAllowEdits`인 요청만), `allowSite?`(다음부터 이 사이트에는 묻지 않고 내 정보를 입력. `canAllowSite`인 요청만), `allowSimilar?`(이번 작업 동안 같은 곳의 같은 일도 허용. `grant`가 있는 요청만. 7.4) |
| `files.undo` | `roomId`, `runId`, `paths`, `overwrite`. 작업 뒤에 바뀐 파일이 있으면 아무것도 바꾸지 않고 `{ status: 'conflict', paths }`로 답함. 사용자에게 확인한 뒤 `overwrite`로 다시 요청 |
| `question.respond` | `requestId`, `answers: { [questionId]: string[] }` |
| `secret.respond` | `requestId`, `response`(`values` 또는 `cancelled`). **저장과 로그 금지.** 로그에는 `describeRequest`만 사용 |
| `browser.watch` | `roomId`, `enabled` |
| `room.view` | `roomId?`. 화면에 보이는 방. 이 방의 알림은 보내지 않음. 연결할 때마다 다시 보냄 |
| `notification.update` | `settings?`. 종류별 켜기, 방해 금지 시간, 끈 방. 없으면 알림을 모두 끔 |
| `notification.open` | `ref`. 알림의 식별자로 방을 찾아 `{ roomId }`로 답함. 지워진 작업이면 `NOT_FOUND` |
| `my_info.read` | 없음. `{ enabled, values, sites, uses }`로 답함. 폰은 화면을 여는 동안만 메모리에 둠 |
| `my_info.save` | `values: { name?, phone?, birthDate? }`. 보낸 항목만 바뀜. `readMyInfo`로 바꾼 형식(`+821012345678`, `1990-05-17`)만 받음. **로그 금지** |
| `my_info.delete` | `items` |
| `my_info.set_enabled` | `enabled` |
| `my_info.forget_site` | `site`. 다음에 입력할 때 다시 물음 |
| `file.read` | `blobId`, `offset`. 조각 하나를 `blob.chunk`로 답함 |
| `file.write` | `blobId`(폰이 정함), `offset`, `totalSize`, `data`(이진 값). 첨부 파일의 조각 하나. PC가 이어서 받을 위치를 `{ received }`로 답함 |
| `template.save` | `template`: `id`, `name`, `text`(`{장소}`처럼 빈칸을 둘 수 있음), `workspaceId?`, `connectorIds`. 같은 `id`면 바꿈. 50개까지 |
| `template.delete` | `templateId` |
| `schedule.save` | `schedule`: `id`, `name`, `prompt`, `timing`, `timeZone`, `workspaceId?`, `connectorIds`, `permissionMode`, `missed: 'skip' \| 'run_late'`. 같은 `id`면 바꿈. 30개까지이며, 모든 예약을 더해 24시간에 10번을 넘으면 `INVALID_INPUT` |
| `schedule.delete` | `scheduleId`. 하고 있는 실행과 결과가 있는 방은 남음 |
| `schedule.set_enabled` | `scheduleId`, `enabled` |
| `schedule.run` | `scheduleId`. 지금 한 번 실행. 다음 실행 시각은 그대로. 이전 실행이 끝나지 않았으면 `INVALID_INPUT` |
| `schedule.history` | `scheduleId`, `limit`. 최근 실행부터 `{ runs }`로 답함 |
| `pc.rename` | `name`. 앞뒤 공백을 빼고 30자까지. 비우면 컴퓨터 이름으로 돌아감. 줄바꿈과 제어 문자는 `INVALID_INPUT`. `snapshot`에 `pc.computerName`이 있을 때만 보냄(7.2) |
| `connector.connect` | `connectorId`, `method?`, `openOn?: 'pc' \| 'phone'`. 연결을 시작하면 답하고 결과는 `snapshot`으로 옴. `phone`은 그 방식의 `openOn`에 있거나 `phoneSignIn`이 있을 때만 보냄. `phoneSignIn`은 `code`(코드를 넣음)나 `redirect`(앱으로 돌아옴. 안드로이드만)이며 7.3에서 더함. 없으면 PC의 브라우저를 엶 |
| `connector.link` | `connectorId`. 폰에서 열 승인 화면을 답함. claude.ai는 `{ url }`이고 `https://claude.ai`만 받음. 직접 로그인은 `{ url, code }`나 `{ url, state }`이고 `https`만 받음. PC에서 열었거나 끝났으면 `REQUEST_EXPIRED` |
| `connector.finish` | `connectorId`, `answer: { state, code?, iss?, error? }`. 폰이 시작한 로그인의 답을 PC에 넘김. 시작하지 않았거나 이미 받은 답이면 `REQUEST_EXPIRED`(7.3) |
| `connector.check` | `connectorId`. 승인이 끝났는지 바로 확인함. PC의 계정에서 찾지 못하면 `CONNECTOR_NOT_FOUND_IN_ACCOUNT` |
| `connector.disconnect` | `connectorId`. 보관한 토큰도 지움 |
| `connector.test` | `connectorId`. 결과는 `ok`, `message` |

- 첨부 파일은 `message.send`보다 먼저 `file.write`로 보냅니다. 한 메시지에 10개, 파일마다 20MB까지입니다. PC는 다 받은 파일만 메시지에 연결합니다. 사진은 Claude에게 바로 보여 주고, 다른 파일은 작업 폴더의 `받은 파일/`에 저장합니다. 끊기면 `received`부터 이어 보내고, 메시지로 이어지지 않은 파일은 7일 뒤 지웁니다.
- `sync.start`, `room.history`, `room.search`, `usage.read`, `file.read`, `file.write`, `my_info.read`, `schedule.history`, `connector.link`, `connector.check`는 상태를 바꾸지 않아 중복 실행을 기록하지 않습니다. 기록에는 결과가 남으므로 값을 돌려주는 요청은 꼭 여기에 넣습니다.
- PC는 요청을 실행하기 전에 `id`를 기록합니다(`RequestLedger`). 실행 중에 앱이 꺼진 요청은 다시 실행하지 않고 `RUN_FAILED`로 답합니다.

- `timing`은 `once`(`date`), `daily`, `weekdays`, `weekly`(`days`, 0은 일요일), `monthly`(`day`)이고 모두 `time`(자정부터의 분)이 있습니다. 시각은 예약의 `timeZone`을 따릅니다. 매월 예약은 그날이 없는 달이면 마지막 날에 실행합니다.
- 백업과 복원은 PC에서만 하므로 요청이 없습니다. 대화 내보내기는 폰이 `room.history`로 전체를 받아 만듭니다.

폴더와 기기의 요청은 해당 세션에서 같은 규칙으로 추가합니다.

## 3. PC → 폰 메시지

| 종류 | 내용 |
|---|---|
| `response` | 요청 `id`와 성공 결과 또는 `AppError` |
| `snapshot` | 방 목록, 폴더(이름과 기본 권한), 연동(이름, 상태, 계정, 권한 설명, 연결 방식과 열 수 있는 기기, 기다리는 승인의 기기와 일부를 가린 계정), 자주 쓰는 지시, 예약(다음 실행 시각, 마지막 실행, 저절로 멈췄는지), 대기 중인 요청, PC 상태(이름, 새 작업을 받지 않는 중이면 `paused`). `sync.start`의 답이면 `syncId`가 있음 |
| `room.event` | 저장되는 `RoomEvent` |
| `ephemeral` | `text.delta`(`messageId`, `offset`, `text`), `browser.frame`, `activity`를 약 80ms 단위로 묶은 `items`. 저장하지 않음 |
| `blob.chunk` | 이미지와 파일 조각. 마지막에 SHA-256으로 확인. 실패하면 대신 `response`로 오류를 보냄 |

**이어받기**
- `text.delta`의 `messageId`는 완성된 `message.assistant`의 `id`와 같습니다. 답변을 쓰는 중에 다시 연결되면 `offset` 0부터 다시 보냅니다.
- 방 요약의 `lastMessage`는 목록에 보일 마지막 글의 앞부분입니다.
- 방 요약의 `contextPercent`는 Claude가 기억할 수 있는 양 중에서 이 대화가 쓰는 비율입니다. 작업이 끝날 때마다 바뀌고, 읽지 못했으면 없습니다.
- 방 요약에는 `lastSeq`가 있습니다. 폰이 아는 방은 `cursors` 다음부터, 모르는 방은 `lastSeq` 다음부터 이벤트를 보냅니다. 그 이전 기록은 `room.history`로 받습니다.
- 폰은 모르는 방의 시작 순번(`onRoomStart`)도 저장합니다. 저장하지 않으면 첫 이벤트를 받기 전에 앱이 다시 켜졌을 때 이벤트가 빠집니다.
- `cursors`가 `lastSeq`보다 크면 PC의 기록이 이전으로 돌아간 것입니다. 폰은 그 방의 저장된 이벤트를 버립니다.
- 파일은 폰이 조각을 하나씩 요청합니다. 큰 파일을 받는 동안에도 채팅이 막히지 않고, 끊기면 받은 곳부터 이어집니다.
- `browser.frame`은 그림 대신 `blobId`만 보냅니다. 폰이 준비됐을 때만 받아 가므로 느린 연결에서 화면이 쌓이지 않습니다.

## 4. RoomEvent

공통 필드는 `roomId`, `seq`, `id`, `runId?`, `ts`, `fallbackText?`입니다. `seq`는 방마다 1부터 빈 번호 없이 늘어납니다. `run.*`, `step.*`, `plan.updated`에는 `runId`가 꼭 있습니다.

| 종류 | 주요 필드 |
|---|---|
| `message.user` | `text`, `attachments`, `clientMessageId` |
| `message.received` | `messageId`. 에이전트가 지시를 읽음 |
| `message.cancelled` | `messageId`. 읽기 전에 사용자가 취소함 |
| `message.assistant` | `markdown`, `checkpoint?`(있으면 이 답변부터 대화를 나눌 수 있음) |
| `run.started` | `trigger: 'user' \| 'schedule'` |
| `run.finished` | `status: 'done' \| 'failed' \| 'interrupted'`, `durationMs`, `stepCount`, `error?` |
| `step.started` | `stepId`, `parentId?`, `kind`, `label` |
| `step.finished` | `stepId`, `status`, `detail?` |
| `plan.updated` | `items: { text, status }[]` |
| `card.presented` | `card` |
| `approval.requested` | `requestId`, `risk`, `title`, `preview`(`facts`, `body?`, `diff?`), `canAllowEdits?`, `canAllowSite?`, `grant?: { label }`(묶어 허용할 곳. 7.4), `canSwitchToAuto?`(권한이 `auto`면 묻지 않았을 일. 7.4), `expiresAt` |
| `question.requested` | `requestId`, `questions`, `expiresAt?` |
| `secret.requested` | `requestId`, `host`, `reason`, `fields`, `expiresAt` |
| `request.resolved` | `requestId`, `outcome: 'allowed' \| 'denied' \| 'answered' \| 'submitted' \| 'cancelled' \| 'expired'`, `answers?`(질문의 답), `note?`(거절하며 남긴 지시), `allowedEdits?`, `allowedSite?`, `allowedSimilar?` |
| `files.changed` | `runId`, `files: { path, change, additions, deletions, hunks, omitted?, canUndo }[]`. 편집 도구로 바꾼 파일만. 실행이 끝날 때 한 번 |
| `files.undone` | `runId`, `paths`. 사용자가 되돌린 파일 |
| `image.captured` | `blobId`, `alt` |
| `room.renamed` | `title`, `source: 'auto' \| 'user'` |

- `step.kind`: `think`, `browser`, `file`, `command`, `connector`, `web`, `agent`, `other`
- `label`은 "Gmail에서 메일을 찾는 중"처럼 사람이 읽는 문장입니다. 도구의 원래 이름과 입력은 진단 로그에만 가려서 남깁니다.
- `hunks`는 앞뒤 세 줄을 포함한 바뀐 부분입니다. `omitted`가 `secret`(비밀 값이 있을 수 있는 이름), `binary`면 내용을 담지 않고, `too_large`면 앞부분만 담습니다.
- `risk`: `edit`, `command`, `interact`(웹페이지의 평범한 버튼. 7.4), `send`, `payment`, `delete`, `publish`, `personal`(내 정보가 들어 있음), `change`(외부 서비스의 내용 변경), `schedule`(예약 만들기), `unknown`

## 5. 응답 카드

에이전트는 앱 전용 도구 `present`로 카드를 보냅니다. 일반 답변은 마크다운 그대로 씁니다.

```ts
type Card =
  | { kind: 'report'; status: 'success' | 'partial' | 'failed'; title: string;
      sections: { heading?: string; status?: string; facts: Fact[]; notes?: string[] }[] }
  | { kind: 'facts'; title?: string; facts: Fact[] }
  | { kind: 'table'; title?: string; columns: { label: string; align?: 'start' | 'end' }[];
      rows: string[][]; highlightRow?: number }
  | { kind: 'notice'; tone: 'info' | 'warning' | 'danger'; title: string; body: string }
  | { kind: 'files'; files: { name: string; blobId: string; size: number; mime: string }[] }
  | { kind: 'links'; links: { title: string; url: string; description?: string }[] }
  | { kind: 'choices'; prompt: string; options: { label: string; message: string }[] };

type Fact = { label: string; value: string; emphasis?: boolean; copyable?: boolean };
```

`present`에 넘기는 형식은 위와 같고, `files`만 `blobId` 대신 `paths`를 받습니다. 모든 카드에 `fallbackText`가 있습니다. 앱이 카드 내용으로 만들며 에이전트에게 요구하지 않습니다.

| 상황 | 사용할 형식 |
|---|---|
| 대화, 설명 | 마크다운 |
| 여러 단계 작업의 결과 | `report` |
| 접수번호, 금액처럼 확인하거나 복사할 값 | `facts` |
| 두 개 이상을 비교 | `table` (폰에서는 열 3개 이하) |
| 놓치면 손해가 생기는 주의점 | `notice` |
| 다음 행동 제안 | `choices` (3개 이하). 누르면 해당 메시지를 전송. 폰은 답변이 끝난 뒤 맨 아래에 표시 |

- 검증에 실패하면 이유를 도구 오류로 돌려줘 에이전트가 고치게 합니다. 두 번 실패하면 텍스트로 답하게 합니다.
- 파일 카드의 경로는 PC가 허용된 폴더인지 확인한 뒤 `blobId`로 바꿉니다. 에이전트가 `blobId`를 직접 만들 수 없습니다. 파일은 20MB까지 보내며, 원본이 바뀌거나 지워져도 보여 준 내용이 남도록 사본을 보관합니다.
- 링크는 `https`만 허용하고 실제 도메인을 함께 표시합니다. 마크다운의 HTML과 원격 이미지는 렌더링하지 않습니다.
- SDK의 `outputFormat`은 최종 응답을 JSON으로 고정해 스트리밍 채팅과 맞지 않으므로 사용하지 않습니다.

## 6. 오류

```ts
type AppError = { code: ErrorCode; message: string; retryable: boolean; action?: ErrorAction };
```

| 코드 | 사용자에게 보여 줄 행동 |
|---|---|
| `PC_OFFLINE` | 메시지를 보관했다가 연결되면 전송 |
| `CLAUDE_LOGIN_REQUIRED` | PC에서 로그인하도록 안내 |
| `USAGE_LIMIT` | 초기화 시각이 있으면 표시하고 다시 시도 제공 |
| `RUN_FAILED`, `RUN_TIMEOUT` | 다시 시도 |
| `REQUEST_EXPIRED` | 다시 요청 |
| `PAIRING_FAILED` | PC에서 QR이나 코드를 새로 만들기 |
| `PERMISSION_DENIED`, `PATH_NOT_ALLOWED` | 권한이나 폴더 설정으로 이동 |
| `CONNECTOR_AUTH_REQUIRED` | 연동 다시 연결 |
| `CONNECTOR_NOT_FOUND_IN_ACCOUNT` | 연동 다시 연결. 승인을 마치지 않았거나 다른 Claude 계정에 연결함 |
| `BROWSER_UNAVAILABLE` | PC의 Chrome 상태 확인 |
| `VERSION_MISMATCH` | 업데이트 |
| `SCHEDULE_SKIPPED`, `SCHEDULE_STOPPED` | 놓쳐서 건너뛰었거나 연달아 실패해 멈춘 예약. 예약 화면으로 이동 |
| `INVALID_INPUT`, `NOT_FOUND`, `INTERNAL` | 내용 설명. 내부 오류에는 진단 ID 표시 |
