# 데이터 규격

`packages/protocol`의 출발점입니다. S04에서 zod 스키마로 만들며, 그 뒤에는 **코드가 기준**입니다. 이름이나 구조가 바뀌면 이 문서도 고칩니다.

## 공통 규칙

- ID는 UUID, 시간은 Unix 밀리초, 금액처럼 표시만 하는 값은 문자열을 씁니다.
- 연결할 때 `protocolVersion`을 교환합니다. 주 버전이 다르면 업데이트 안내를 띄웁니다.
- 모르는 필드는 무시하고, 모르는 이벤트와 카드는 `fallbackText`로 표시합니다.
- 상태를 바꾸는 요청에는 `id`를 넣습니다. 같은 `id`를 다시 받으면 실행하지 않고 이전 결과를 돌려줍니다.

## 1. 바깥 봉투

중계 서버가 보는 유일한 형식입니다.

```ts
type Frame = {
  v: 1;
  to: DeviceId;
  sid: string;       // 연결 세션 ID
  n: number;         // 재전송 방지 번호
  ct: Uint8Array;    // 암호화된 내용
};
```

중계 서버 자체 메시지는 `auth.challenge`, `auth.proof`, `presence`, `push.request`, `error`뿐입니다. `push.request`에는 종류(`attention`/`done`)와 임의의 식별자만 넣습니다.

## 2. 폰 → PC 요청

| 종류 | 주요 필드 |
|---|---|
| `sync.start` | `protocolVersion`, `cursors: { [roomId]: seq }` |
| `room.create` | `workspaceId?`, `permissionMode`, `connectorIds` |
| `room.update` | `roomId`, `title?`, `pinned?`, `archived?`, `permissionMode?`, `connectorIds?`, `model?` |
| `room.history` | `roomId`, `beforeSeq`, `limit` |
| `message.send` | `roomId`, `text`, `attachments`, `delivery: 'next' \| 'now'` |
| `run.interrupt` | `roomId`, `runId` |
| `approval.respond` | `requestId`, `decision: 'allow' \| 'deny'`, `note?` |
| `question.respond` | `requestId`, `answers` |
| `secret.respond` | `requestId`, `values` 또는 `cancelled`. **저장과 로그 금지** |
| `browser.watch` | `roomId`, `enabled` |
| `file.read` | `blobId`, `offset` |

폴더, 연동, 기기, 예약 작업의 요청은 해당 세션에서 같은 규칙으로 추가합니다.

## 3. PC → 폰 메시지

| 종류 | 내용 |
|---|---|
| `response` | 요청 `id`와 성공 결과 또는 `AppError` |
| `snapshot` | 방 목록, 폴더, 연동 상태, 대기 중인 요청, PC 상태 |
| `room.event` | 저장되는 `RoomEvent` |
| `ephemeral` | `text.delta`, `browser.frame`, `activity`. 저장하지 않음 |
| `blob.chunk` | 이미지와 파일 조각. 마지막에 SHA-256으로 확인 |

## 4. RoomEvent

공통 필드는 `roomId`, `seq`, `id`, `runId?`, `ts`입니다.

| 종류 | 주요 필드 |
|---|---|
| `message.user` | `text`, `attachments`, `clientMessageId` |
| `message.assistant` | `markdown` |
| `run.started` | `trigger: 'user' \| 'schedule'` |
| `run.finished` | `status: 'done' \| 'failed' \| 'interrupted'`, `durationMs`, `stepCount`, `error?` |
| `step.started` | `stepId`, `parentId?`, `kind`, `label` |
| `step.finished` | `stepId`, `status`, `detail?` |
| `plan.updated` | `items: { text, status }[]` |
| `card.presented` | `card` |
| `approval.requested` | `requestId`, `risk`, `title`, `preview`, `expiresAt` |
| `question.requested` | `requestId`, `questions` |
| `secret.requested` | `requestId`, `host`, `reason`, `fields`, `expiresAt` |
| `request.resolved` | `requestId`, `outcome: 'allowed' \| 'denied' \| 'answered' \| 'submitted' \| 'cancelled' \| 'expired'` |
| `files.changed` | `files: { path, change, additions, deletions }[]` |
| `image.captured` | `blobId`, `alt` |
| `room.renamed` | `title`, `source: 'auto' \| 'user'` |

- `step.kind`: `think`, `browser`, `file`, `command`, `connector`, `web`, `agent`, `other`
- `label`은 "Gmail에서 메일을 찾는 중"처럼 사람이 읽는 문장입니다. 도구의 원래 이름과 입력은 진단 로그에만 가려서 남깁니다.
- `risk`: `edit`, `command`, `send`, `payment`, `delete`, `publish`, `unknown`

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

모든 카드에 `fallbackText`가 있습니다. 앱이 카드 내용으로 만들며 에이전트에게 요구하지 않습니다.

| 상황 | 사용할 형식 |
|---|---|
| 대화, 설명 | 마크다운 |
| 여러 단계 작업의 결과 | `report` |
| 접수번호, 금액처럼 확인하거나 복사할 값 | `facts` |
| 두 개 이상을 비교 | `table` (폰에서는 열 3개 이하) |
| 놓치면 손해가 생기는 주의점 | `notice` |
| 다음 행동 제안 | `choices` (3개 이하). 누르면 해당 메시지를 전송 |

- 검증에 실패하면 이유를 도구 오류로 돌려줘 에이전트가 고치게 합니다. 두 번 실패하면 텍스트로 답하게 합니다.
- 파일 카드의 경로는 PC가 허용된 폴더인지 확인한 뒤 `blobId`로 바꿉니다. 에이전트가 `blobId`를 직접 만들 수 없습니다.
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
| `PERMISSION_DENIED`, `PATH_NOT_ALLOWED` | 권한이나 폴더 설정으로 이동 |
| `CONNECTOR_AUTH_REQUIRED` | 연동 다시 연결 |
| `BROWSER_UNAVAILABLE` | PC의 Chrome 상태 확인 |
| `VERSION_MISMATCH` | 업데이트 |
| `INVALID_INPUT`, `NOT_FOUND`, `INTERNAL` | 내용 설명. 내부 오류에는 진단 ID 표시 |
