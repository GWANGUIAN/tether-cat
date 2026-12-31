# 아키텍처

## 전체 흐름

```
폰 앱 (React + Capacitor)
  │  암호화된 메시지 (WebSocket)
Cloudflare Worker → Durable Object   내용을 볼 수 없고 전달만 함
  │  암호화된 메시지 (WebSocket)
PC 앱 (Electron main)
  ├ core        채팅방, 실행, 승인 규칙
  ├ SQLite      대화와 이벤트의 원본
  ├ Agent SDK   → claude.exe (사용자가 로그인한 Pro)
  ├ Playwright  → 전용 Chrome 프로필
  └ 연동        → claude.ai 커넥터, 원격 MCP, 공식 API
```

폰과 PC 모두 중계 서버로 먼저 연결하므로 공유기나 방화벽 설정이 필요 없습니다.

## 폴더 구조

```
apps/
  desktop/src/
    main/          시작과 조립만 담당 (bootstrap.ts)
      adapters/    store-sqlite/ secrets/. Electron이나 이 앱에만 필요한 구현
      platform/    windows/ macos/. 운영체제마다 다른 코드. 시작할 때 한 번 고름
      ipc/         renderer의 요청을 검증하고 담당 서비스로 넘김
      backup/      암호화한 백업과 복원
      relay/       중계 서버 등록과 연결
      shell/       창, 트레이, 폴더 선택처럼 Electron과 닿는 부분
    shared/        IPC 규격(zod)과 화면 상태. main과 renderer가 함께 씀
    preload/       필요한 함수만 노출
    renderer/      features/{chat,rooms,search,onboarding,status,devices,workspaces,connectors,schedules,templates,settings}
  mobile/src/
    app/           라우팅, 화면 틀
    features/      {pairing,rooms,chat,approval,browser,connectors,schedules,templates,settings}
    platform/      Capacitor 플러그인을 감싼 코드. 다른 곳에서 플러그인을 직접 쓰지 않음
  relay/src/       worker, hub(Durable Object), pairing(Durable Object), updates(R2)
  storybook/
packages/
  i18n/            언어 설정, 문구를 찾는 함수. 문구는 쓰는 곳의 src/messages/에 있음
  protocol/        메시지·이벤트·카드 스키마, reduceRoom. 중계 서버는 ./relay 진입점만 사용
  link/            페어링, 암호화, 재연결, 중계 서버 접속(RelayClient)
  core/            채팅방·실행·승인 규칙, 포트, 도구 정의(AgentTool), 폰 요청 처리
  client/          폰의 동기화, 캐시, 미전송함. React와 Capacitor를 모름
  chat/            폰과 PC가 함께 쓰는 채팅 화면. Capacitor와 Electron을 모름
  agent/           Agent SDK 실행기, Claude 로그인, 환경 격리
  browser/         Playwright 조작과 브라우저 도구
  connectors/      연동 목록, 인증, 내장 연동 도구
  ui/              디자인 시스템
e2e/               실제 중계 서버를 띄우고 폰과 PC 역할을 연결하는 통합 테스트
docs/adr/          기술 결정 기록
```

빈 폴더는 미리 만들지 않습니다. 해당 세션에서 필요할 때 추가합니다.

## 의존 규칙

- `i18n`과 `ui`는 다른 내부 패키지에 의존하지 않습니다.
- `protocol`은 `i18n`에만 의존합니다. 아래 패키지와 PC·폰 앱도 `i18n`을 쓸 수 있습니다.
- `link`, `core`는 `protocol`에 의존합니다.
- `client`는 `protocol`, `link`에 의존합니다.
- `chat`은 `protocol`, `client`, `ui`에 의존합니다. 플랫폼 기능은 앱이 `ChatActions`로 넘깁니다.
- `agent`, `browser`, `connectors`는 `protocol`, `core`에 의존하며 서로는 참조하지 않습니다.
- `i18n`, `protocol`, `link`, `client`, `chat`은 Node 내장 모듈, Electron, Capacitor를 쓰지 않습니다.
- 배포되는 코드에서 `@anthropic-ai/*`는 `agent`만, Playwright는 `browser`만 import합니다. 테스트 코드는 예외입니다.
- `relay`는 `protocol/relay`와 `link`의 기기 인증 진입점만 씁니다. 채팅 내용의 형식을 몰라야 합니다.
- `*/testing` 진입점은 테스트와 `e2e`에서만 import합니다.
- `agent`, `browser`, `connectors`는 Electron을 쓰지 않습니다. PC 앱의 renderer는 Node, Electron, main을 import하지 않습니다.
- 앱은 패키지를 사용할 수 있지만 다른 앱을 참조할 수 없습니다.
- 순환 의존과 패키지 내부 경로 import를 금지합니다. 공개 API는 `package.json`의 `exports`로 정합니다.

규칙은 `.dependency-cruiser.mjs`에 있으며 어기면 `pnpm check`와 CI가 실패합니다. 도구 선택과 주의점은 [ADR 0001](../adr/0001-monorepo-and-boundaries.md), 패키지를 나눈 이유와 기준은 [ADR 0002](../adr/0002-package-split.md)에 있습니다. 규칙을 바꾸면 `scripts/check-deps-rules.mjs`에 위반 예시도 추가합니다.

## 포트와 어댑터

`core`는 아래 인터페이스만 알고 구현은 `apps/desktop/src/main/bootstrap.ts`에서 연결합니다.

| 포트 | 역할 | 실제 구현 | 테스트 구현 |
|---|---|---|---|
| `AgentRunner` | 방의 대화 실행, 중단, 중간 지시 | Agent SDK | 정해진 이벤트를 재생하는 가짜 실행기 |
| `BrowserPort` | 화면 조작, 비밀 값 입력 | Playwright | 메모리 구현 |
| `Store` | 방, 이벤트, 설정 저장 | SQLite | 메모리 구현 |
| `SecretStore` | 토큰, 기기 키 암호화 보관 | Electron `safeStorage` | 메모리 구현 |
| `Clock` | 시간, 제한 시간 | 시스템 시계 | 가짜 시계 |

폰 알림은 포트가 아니라 `core`의 `Notifier`가 보낼지 정하고, 받은 `send` 함수로 중계 서버에 요청합니다.

포트는 이를 사용하는 기능을 만들 때 추가합니다. 예를 들어 `BrowserPort`는 S12에서 만듭니다. 테스트 구현과 규격 테스트는 `@tethercat/core/testing`으로 공개합니다.

### 에이전트 도구

앱이 에이전트에 주는 도구는 `core`의 `AgentTool` 형식으로 정의합니다. 이름, 설명, 입력 스키마(zod), 위험도, 진행 문구, 실행 함수를 담습니다.

```
core(present) · browser · connectors(내장 도구)  → AgentTool 목록
        ↓ bootstrap.ts에서 모음
      agent  → 승인 확인을 거쳐 SDK 도구로 변환
```

이렇게 하면 브라우저와 연동 코드는 Agent SDK를 모르고, 승인도 한곳에서 처리됩니다. 원격 MCP도 `connectors`가 직접 연결해 `AgentTool`로 만들므로 토큰이 Agent SDK에 가지 않습니다. claude.ai 커넥터만 `agent`가 연결하며, `connectors`가 넘긴 위험도 분류로 확인합니다([ADR 0013](../adr/0013-connectors.md)).

## 상태와 이벤트

1. 방에서 일어난 일은 순번(`seq`)이 있는 `RoomEvent`로 **추가만** 합니다.
2. 화면 상태는 `reduceRoom(events)` 같은 순수 함수로 계산합니다. PC와 폰이 같은 함수를 쓰도록 `protocol`에 둡니다.
3. 폰은 방마다 마지막 `seq`를 기억하고 재연결할 때 그 이후만 받습니다.
4. 글자 단위 스트리밍과 브라우저 화면은 저장하지 않는 임시 이벤트입니다. 완성된 답변만 저장합니다.
5. SDK 메시지는 어댑터에서 `RoomEvent`로 바꿉니다. SDK 타입은 어댑터 밖으로 나가지 않습니다.

재연결, 앱 재시작, 화면 테스트가 모두 같은 이벤트를 재생하는 방식이라 새 기능을 더하기 쉽습니다.

## 폰의 로컬 저장

채팅방 목록과 대화는 **폰에 저장된 내용을 먼저 그리고, 연결되면 달라진 부분만 반영**합니다. 네트워크 응답을 기다리느라 빈 화면을 보여 주지 않습니다.

| 저장하는 것 | 규칙 |
|---|---|
| 방 목록, PC·폴더 상태 | 마지막 `snapshot`을 저장하고 새로 받으면 교체 |
| 방별 최근 이벤트와 마지막 순번 | **한 트랜잭션**으로 저장. 순번만 앞서면 메시지가 영구히 빠짐 |
| 미전송함, 작성 중인 글 | 캐시와 분리해 보관. 캐시를 비워도 지우지 않음 |
| 읽던 위치 | 방마다 메시지와 화면상 위치. 맨 아래면 저장하지 않음 |

- **저장소:** `localStorage`는 쓰지 않습니다. 용량이 작고 읽고 쓰는 동안 화면이 멈춥니다. 실기기에서 비교해 IndexedDB를 골랐습니다([ADR 0007](../adr/0007-mobile-app.md)).
- **여러 PC:** 저장소를 PC마다 하나씩 둡니다. 연결한 PC 목록은 보관함에 있습니다([ADR 0026](../adr/0026-multiple-pcs.md)).
- **미리 받기:** `link`는 폰이 처음 보는 방의 이전 기록을 자동으로 보내지 않습니다. 연결되면 최근 방 20개의 마지막 이벤트 50개를 `room.history`로 조용히 받아 둡니다. 사용자가 연 방을 가장 먼저 받습니다.
- **용량:** 방마다 최근 이벤트 500개를 기본으로 보관하고 오래된 것부터 지웁니다. 더 이전 내용은 스크롤할 때 PC에서 받습니다. 중간이 빈 채로 이어 붙이지 않습니다.
- **기준은 PC:** 동기화 뒤 PC에 없는 방은 폰에서도 지웁니다.
- **오래된 상태:** 저장된 승인·질문·입력 요청은 동기화로 유효한지 확인할 때까지 버튼을 누를 수 없습니다. "작업 중" 표시도 확인 전에는 마지막 상태로만 보여 줍니다.
- **복구:** 저장 형식이나 이벤트 형식이 바뀌거나 캐시가 손상되면 캐시만 비우고 다시 받습니다.
- **보호:** 앱 전용 저장소에 두고 백업에서 제외합니다. 로그인 입력값은 저장하지 않습니다. 앱 잠금이 켜져 있으면 잠금을 풀기 전에는 표시하지 않습니다.

## 바꾸거나 추가하는 방법

| 하고 싶은 일 | 수정할 곳 |
|---|---|
| 문구 추가·수정 | 쓰는 패키지나 앱의 `src/messages/ko.json`과 `en.json`([ADR 0029](../adr/0029-app-language.md)) |
| 연동 서비스 추가 | `packages/connectors/src/catalog/`에 항목 하나 추가 |
| 응답 카드 추가 | `protocol`의 `cards/`에 파일을 만들어 `cardDefinitions`에 추가. 이후 `core`의 `card-guides.ts`(쓰임새)와 `mobile`의 `card-view.tsx`(화면)에 빠진 것을 타입 검사가 알려 줌 |
| 도구의 진행 문구 변경 | 앱 도구는 `AgentTool`의 `label`, SDK 내장 도구는 `packages/agent/src/runner/builtin-tools.ts` |
| 승인 규칙 변경 | `core`의 `decideApproval` 순수 함수 |
| 이벤트 종류 추가 | `protocol` 스키마와 `reduceRoom` |
| 에이전트 도구 추가 | `AgentTool` 하나를 정의하고 `bootstrap.ts`에 등록 |
| API 키 방식으로 전환 | `packages/agent`의 인증 설정 |
| 저장소 교체 | `apps/desktop/src/main/adapters/store-sqlite` |

등록표에 없는 카드나 이벤트를 받으면 오류를 내지 않고 텍스트로 표시합니다. PC와 폰의 버전이 달라도 앱이 멈추지 않게 하기 위해서입니다.

## 에이전트 실행

- **방과 세션:** 채팅방 하나가 SDK 세션 하나입니다. 실행마다 프로세스를 새로 띄우고 끝나면 닫습니다. 다음 메시지는 `resume`으로 이어갑니다. 실제 동작과 이유는 [ADR 0006](../adr/0006-agent-engine.md)에 있습니다.
- **상태:** `idle → queued → running ⇄ waiting(승인·질문·입력) → done | failed | interrupted`
- **동시 실행:** 최대 2개 방. 나머지는 대기열에 넣습니다. 브라우저는 잠금을 얻은 작업 하나만 씁니다.
- **시간 제한:** 실행 하나에 30분입니다. 승인을 기다리는 시간은 빼고, 승인은 10분 뒤 닫습니다.
- **중단:** `interrupt()` 뒤 바로 닫고, 10초 동안 응답이 없으면 프로세스를 종료합니다. 대기 중인 승인과 입력도 함께 닫습니다. Claude에 전달되지 못한 지시는 방에 보관했다가 다음 메시지와 함께 보냅니다.
- **중간 지시:** "다음에 반영"은 SDK의 `priority: 'next'`로 하던 도구가 끝난 뒤, "지금 바로 반영"은 `now`로 하던 도구를 끊고 반영합니다.
- **제목:** SDK가 만든 제목을 먼저 사용합니다. 실행이 끝날 때까지 없으면 작은 모델로 한 번 만듭니다. 사용자가 바꾼 제목은 덮어쓰지 않습니다.
- **격리:** 전용 `CLAUDE_CONFIG_DIR`과 `settingSources: []`를 사용합니다. 등록한 폴더의 `CLAUDE.md`를 읽을지는 폴더별 설정으로 두고 기본은 끕니다.
- **비정상 종료:** 앱을 다시 켜면 `running`이던 실행을 `interrupted`로 바꾸고 폰에 이어서 할지 묻습니다. 자동으로 다시 실행하지 않습니다.
- **예약 (S17):** `core`의 `ScheduleService`가 회차를 먼저 기록하고 `RoomService.send`로 시작합니다. 승인, 동시 실행, 새 작업 받지 않기가 일반 작업과 같습니다. 예약마다 방 하나에 결과를 모으고 Claude 세션은 실행할 때마다 새로 시작합니다([ADR 0018](../adr/0018-automation-and-backup.md)).
- **절전 방지:** 작업 중에만 막습니다. 예약을 위해 계속 깨워 두는 설정은 기본으로 끕니다.

## 권한

| 모드 | 읽기 | 폴더 안 편집 | 명령 실행 | 외부에 영향을 주는 동작 |
|---|---|---|---|---|
| 읽기 전용 | 자동 | 거부 | 거부 | 거부 |
| 확인 후 실행 (기본) | 자동 | 승인 | 승인 | 승인 |
| 편집 자동 허용 | 자동 | 자동 | 승인 | 승인 |

- 발송, 결제, 삭제, 게시는 모드와 관계없이 매번 승인받습니다. "항상 허용"을 제공하지 않습니다.
- 등록한 폴더 밖의 파일 접근은 거부합니다. 심볼릭 링크와 `..`을 실제 경로로 바꾼 뒤 검사합니다.
- 명령 실행은 폴더 밖에도 영향을 줄 수 있어 경로 검사만으로 막을 수 없습니다. 승인 카드에 명령 전체를 표시합니다.
- 규칙은 `core`의 `decideApproval` 하나에 있고, 모든 도구 호출이 실행 직전에 `authorize`를 거칩니다. SDK 도구는 `agent`의 `ToolGuard`(`PreToolUse` 훅)가, 앱 도구는 `runAgentTool`이 부릅니다. 분류하지 못한 도구는 승인 대상입니다. SDK에서 확인한 우회 경로와 막은 방법은 [ADR 0009](../adr/0009-approvals.md)에 있습니다.
- 권한을 바꾸면 하던 작업의 다음 도구부터 적용합니다. "이번 작업 동안 편집 허용"은 그 실행의 폴더 안 편집에만 쓰고 저장하지 않습니다.
- 나중에 실행되는 파일(`.git`, `.claude`, `.vscode` 등), 비밀 값이 있을 파일, 다른 위치와 이어진 파일(하드링크)은 편집 자동 허용이어도 매번 묻습니다.
- 승인 결과는 요청 당시의 입력과 묶습니다. 입력이 다르면 실행하지 않고, 기다리는 동안 파일이 바뀌면 거부해 다시 시도하게 합니다.
- **되돌리기:** 편집 도구로 바꾸기 전의 내용을 PC의 `~/.tethercat/changes`에 보관합니다. 명령이 바꾼 파일, 비밀 값이 있을 파일, 20MB보다 큰 파일은 되돌릴 수 없고 화면에 알립니다.

## 보안

**최초 연결**

| 방식 | 과정 |
|---|---|
| QR | QR에 중계 주소, PC 공개 키, 임의로 만든 비밀 값을 담습니다. 비밀 값은 중계 서버로 보내지 않고 양쪽이 서로를 확인하는 데만 씁니다 |
| 8자리 코드 | 코드는 PC를 찾는 용도입니다. 키를 교환한 뒤 양쪽에 같은 확인 숫자 6자리를 표시하고, 사용자가 **PC와 폰 모두에서** 같다고 확인합니다. 숫자를 맞출 때까지 키를 바꿔 보는 공격을 막기 위해 숫자를 정하는 값을 공개하기 전에 해시로 먼저 약속합니다 |

폰에서도 확인하는 이유는, PC만 확인하면 중간자가 폰에 "승인됨"을 보내 자신을 PC로 등록할 수 있기 때문입니다.

- 5분, 1회용이며 5번 틀리면 폐기합니다. 중계 서버에서도 IP와 코드별로 시도 횟수를 제한합니다.
- PC를 중계 서버에 등록할 때는 최초 1회 등록 키가 필요합니다. 다른 사람이 내 서버를 쓰는 것을 막습니다.

**연결 후**
- 기기의 고정 키로 서로 확인하고, 연결할 때마다 새 임시 키를 교환합니다. 직접 암호 규격을 만들지 않고 Noise 패턴과 검증된 라이브러리를 씁니다. 선택과 이유는 [ADR 0004](../adr/0004-link-encryption.md)에 있습니다.
- 메시지 번호로 재전송과 순서 변경을 막습니다.
- 중계 서버가 볼 수 있는 것은 기기 ID, 서명용 공개 키, 접속 시간과 IP, 메시지 크기, 8자리 코드, 푸시 토큰이나 웹 푸시 구독 정보, 업데이트를 확인하고 받은 기록입니다. 이 중 저장하는 것은 기기 ID, 서명용 공개 키, 5분짜리 코드와 IP별 횟수, 푸시 토큰이나 구독 정보, 설치용 링크의 해시와 만료 시각입니다. 푸시 정보는 알림을 끄거나 기기를 해제하거나 만료되면 지웁니다. 푸시에는 종류와 임의 식별자만 넣습니다([ADR 0015](../adr/0015-push-and-app-lock.md)).

**보관**
- PC: 토큰과 기기 키는 `safeStorage`로 암호화합니다. 채팅 DB는 사용자 폴더에 저장하며 같은 Windows 계정의 다른 프로그램은 읽을 수 있습니다.
- 폰: 기기 키는 Android Keystore로 보호하고, 백업 대상에서 제외합니다.
- 방을 지우면 대화, 첨부, 되돌리기용 원본, Claude의 대화 기록을 PC에서 함께 지웁니다. 지우는 순서와 남는 것은 [ADR 0017](../adr/0017-chat-extras.md)에 있습니다.
- 백업은 암호로 잠근 파일 하나입니다. 토큰, 기기 키, 내 정보, 연동과 중계 서버 설정은 넣지 않습니다. 대화에 직접 적은 개인 정보는 들어갑니다([ADR 0018](../adr/0018-automation-and-backup.md)).
- 데이터 위치는 `%USERPROFILE%\.tethercat`입니다. 개발 실행은 `.tethercat-dev`를 씁니다. `%APPDATA%`는 PoC에서 가상화 문제가 있었습니다.

**로그인 값:** [PoC의 비밀번호가 지나는 길](../../poc/docs/architecture.md)을 유지합니다. 폰에서 받은 값을 PC가 직접 입력하고 Claude에는 "채웠습니다"만 알립니다.

**내 정보 (S12c):** 이름, 전화번호, 생년월일은 로그인 값과 다르게 다룹니다. 에이전트가 필요할 때 쓸 수 있지만, 나가는 곳은 코드에서 확인합니다.

| 구분 | 로그인 값 | 내 정보 |
|---|---|---|
| 저장 | 하지 않음 | PC에만 암호화해 저장. 폰에는 저장하지 않음 |
| Claude에 전달 | 하지 않음 | 웹 양식은 PC가 직접 입력해 전달하지 않음. 글에 필요할 때만 해당 항목을 전달 |
| 승인 | 매번 폰이나 PC 앱에서 입력 | 처음 쓰는 사이트, 제출할 때, 주소·검색어·명령·연동 입력에 값이 들어 있을 때 |

규칙은 `core`의 `my-info/`와 `ActiveRun`에, 웹 양식을 채우는 도구는 `packages/browser/src/my-info/`에 있습니다. 막지 못하는 경우는 [ADR 0014](../adr/0014-my-info.md)에 적었습니다.

**macOS (S21):** 화면과 `core`는 Windows와 함께 쓰고, 운영체제마다 다른 부분만 `apps/desktop/src/main/platform/`에서 나눕니다. `core`는 운영체제의 이름을 모르고 경로 규칙(`PathRules`)과 막을 폴더(`ProtectedFolders`)만 받습니다. 비밀 값은 키체인으로 보호하고, 키체인이 막히면 저장하지 않고 등록 전체를 멈춥니다. 이유와 남는 위험은 [ADR 0022](../adr/0022-macos.md)에 있습니다.

**PC에서 승인 (S23):** PC 앱의 승인도 폰과 같은 `core`의 길을 지나며, 먼저 온 답만 적용합니다. 실수로 허용하지 않게 Enter, 방금 나타난 카드, 창으로 막 돌아온 클릭을 받지 않습니다. 이미 승인한 명령이 화면을 조작해 다음 승인을 누르는 것은 막지 못합니다. 이유는 [ADR 0024](../adr/0024-desktop-chat.md)에 있습니다.

**배포와 업데이트 (S18):** 설치 파일은 비공개 R2에 두고 중계 서버가 전달합니다. 최신 버전은 설치 페이지에서 누구나 받습니다([ADR 0021](../adr/0021-public-installers.md)). 앱은 별도 키로 서명한 버전 정보와 해시를 확인한 뒤에만 설치합니다. 안드로이드 첫 설치는 PC 앱이 만든 일회용 링크로도 합니다. 맥은 인증서가 없어 앱이 DMG를 열어 주고 사용자가 바꿉니다([ADR 0023](../adr/0023-macos-release.md)). 이유와 남는 위험은 [ADR 0019](../adr/0019-release-and-update.md)에 있습니다.

**Electron:** `contextIsolation`과 `sandbox`를 켜고 `nodeIntegration`을 끕니다. IPC 발신자를 확인하고 외부 링크는 기본 브라우저로 엽니다.

## PC 채팅

폰과 PC는 같은 화면 코드와 `SyncClient`를 쓰고, 연결만 다릅니다.

```
폰 화면 ┐                       ┌ PhoneLink → 중계 서버 → PcLink ┐
        ├ packages/chat → client ┤                                ├→ 같은 요청 처리 → core
PC 화면 ┘                       └ IPC용 ClientLink ──────────────┘
```

- **`packages/chat`:** 메시지 목록, 카드, 승인처럼 양쪽이 함께 쓰는 React 화면입니다. `protocol`, `client`, `ui`에만 의존하고 Capacitor와 Electron을 모릅니다. 링크 열기, 복사, 파일 열기는 앱이 넘깁니다. 시트, 옆 패널, 뒤로 가기, 단축키처럼 조작이 다른 것은 각 앱에 둡니다. 나누는 기준은 [S22b](sessions/S22b.md#나누는-기준)에 있습니다.
- **중계 서버를 거치지 않음:** PC 화면은 main과 IPC로 바로 이어져 인터넷이 끊겨도 대화를 볼 수 있습니다.
- **다시 저장하지 않음:** 원본이 같은 PC의 SQLite에 있으므로 PC 화면은 대화를 캐시하지 않습니다. 작성 중인 글, 미전송함, 읽은 위치만 보관합니다.

## 도메인과 아이폰 웹 앱

| 주소 | 내용 | 코드 |
|---|---|---|
| `tethercat.app` | 랜딩 페이지와 기기별 설치 안내(`/install`). 한국어 `/ko/`, 영어 `/en/` | `apps/site` (S12b, S19) |
| `app.tethercat.app` | 아이폰용 웹 앱 | `apps/mobile`의 웹용 빌드 (S12b) |
| `relay.tethercat.app` | production 중계 서버 | `apps/relay` |

staging은 `workers.dev` 주소를 씁니다. 세 주소는 Worker를 따로 배포해 하나를 되돌려도 다른 것에 영향이 없게 합니다.

- **화면은 하나:** 안드로이드와 아이폰은 같은 화면 코드를 씁니다. 차이는 `platform/`에만 둡니다. S12b 이후에 폰 기능을 추가하면 두 구현을 함께 만들고, 아이폰에서 안 되면 버튼을 숨기거나 다른 방법을 안내합니다.
- **최소 버전:** 아이폰은 iOS 18.4 이상입니다. 서비스 워커에 의존하지 않는 [선언형 웹 푸시](https://webkit.org/blog/16535/meet-declarative-web-push/)를 쓰기 위해서입니다.
- **저장:** 홈 화면 앱의 저장 공간은 Safari와 나뉘고, 7일 동안 쓰지 않으면 지우는 규칙에서 [제외됩니다](https://webkit.org/tracking-prevention/). 그래도 지워질 수 있으므로 원본은 항상 PC에 둡니다.
- **남는 위험:** 웹 앱은 화면 코드를 서버에서 받습니다. Cloudflare 계정이나 배포 과정이 뚫리면 바뀐 코드가 그 아이폰의 대화를 읽고 승인을 대신할 수 있습니다. 종단 간 암호화로는 막지 못합니다. 그래서 외부 스크립트를 금지하고, production 배포를 직접 실행이나 태그로 제한하고, 로그인 입력을 기본으로 끕니다. 안드로이드 앱은 계속 화면을 APK에 포함합니다.
- **설치 파일은 중계 서버로만 공개:** 발표한 최신 버전만 `/v1/installers`로 받습니다. R2 버킷은 비공개이고, GitHub Release와 Actions 결과물에는 올리지 않습니다([ADR 0021](../adr/0021-public-installers.md)).

## 중계 서버 사용량

[Durable Objects 무료 한도](https://developers.cloudflare.com/durable-objects/platform/pricing/)는 하루 요청 10만 건, SQLite 쓰기 10만 행입니다(2026-12-28 확인).

**하루 사용량 추정** (폰 1대로 2시간 접속하고 그중 1시간은 답변이 계속 스트리밍되는 경우)

| 항목 | 추정 | 한도 |
|---|---|---|
| 요청 | 받은 메시지 약 45,000개 ÷ 20 + 접속 수십 번 = 약 2,300건 | 10만 건 |
| 실행 시간 | 깨어 있는 2시간 약 920GB-초. 24시간 내내 깨어 있어도 약 11,000GB-초 | 13,000GB-초 |
| 쓰기 | 기기 등록과 연결 창에서만 발생. 수십 행 | 10만 행 |

보내는 메시지와 `ping`은 세지 않습니다. 한도를 넘으면 다음 날 00:00 UTC까지 요청이 실패합니다. 20:1 비율이 무료 요금제에도 적용된다는 설명은 문서에 분명하지 않습니다. 적용되지 않으면 위의 예는 한도의 절반 정도입니다.

- PC를 여러 대 연결하면 PC마다 Durable Object가 하나씩 깨어 있습니다. 연결할 때 PC마다 메시지 7개를 보내고 가만히 있으면 0개입니다(2026-12-30 측정). 5대를 하루 100번 연결해도 약 3,500개 ÷ 20 = 175건입니다. 5대를 2시간 깨워 두면 실행 시간은 약 4,600GB-초입니다.
- 유휴 연결에는 WebSocket Hibernation을 사용합니다.
- 스트리밍 조각은 약 80ms 단위로 묶습니다.
- 메시지마다 저장소에 쓰지 않습니다.
- 브라우저 실시간 화면은 폰에서 보고 있을 때만 보냅니다.

## 테스트

| 종류 | 대상 | 실행 시점 |
|---|---|---|
| 단위 | `protocol`, `link`, `core`, `client`, `connectors` | PR마다 |
| 브라우저 | `browser`를 로컬 테스트 사이트에서 실행 | 관련 파일 변경 시 |
| 규격 | 모든 `AgentRunner`·`Store` 구현이 같은 테스트를 통과 | PR마다 |
| 통합 | `e2e`에서 가짜 실행기를 쓰는 `core` + 로컬 중계 서버 + `client` | PR마다 |
| 화면 | Storybook 상호작용, 접근성, 라이트·다크 | PR마다 |
| PC 앱 | `test:app`이 실제 Electron과 로컬 중계 서버로 최초 설정, 끊김, 재시작을 확인 | 직접 실행 |
| 안드로이드 | 디버그 앱 빌드(`android.yml`) | 관련 파일 변경 시 |
| 설치본 | Electron 실행 | 직접 실행 |
| 실제 Claude | 핵심 시나리오 몇 개 | 직접 실행 |

테스트 개수나 커버리지 숫자보다 끊김, 중복, 변조, 취소, 시간 초과 같은 실패 상황을 우선합니다.

## CI 캐시

2026-12-28에 실행 기록을 확인한 결과입니다. 바뀐 것이 없으면 약 1분, 전체를 다시 실행하면 약 3분 30초가 걸렸고 그중 Storybook 테스트가 약 2분이었습니다.

| 대상 | 현재 | 할 일 |
|---|---|---|
| pnpm 저장소 | 잠금 파일 기준으로 재사용. 설치 2~6초 | 그대로 둠 |
| Turborepo 결과 | 이전 실행의 결과를 재사용. 검사가 실패해도 성공한 작업은 저장 | 그대로 둠 |
| Chromium | 브라우저 테스트(`playwright`를 쓰는 패키지)가 실제로 실행될 때만 받음. 15~34초 | 그대로 둠 |
| Gradle | `android.yml`에서 받은 라이브러리와 빌드 결과를 재사용. 캐시가 없으면 전체 261초(빌드 200초), 있으면 100초(복원 24초, 빌드 34초). 용량 약 756MB. 쓰기는 `main`만 | 그대로 둠 |

- **입력은 정확하게:** 작업 결과에 영향을 주는 파일, 환경 변수, 다른 앱은 그 작업의 `inputs`, `env`, `dependsOn`에 적습니다. `globalDependencies`에는 정말 모든 작업에 영향을 주는 것만 둡니다. 빠뜨리면 실행해야 할 테스트를 건너뛰므로, 애매하면 다시 실행되는 쪽을 고릅니다.
- **`--affected`를 쓰지 않음:** `.oxlintrc.json`처럼 패키지 밖의 파일만 바꾸면 lint를 건너뜁니다. 항상 전체를 대상으로 하고 캐시로 건너뜁니다.
- **캐시하지 않는 것:** 배포, 외부 서비스 호출, 실제 Claude 테스트. 비밀 값이나 서명 키가 들어간 파일도 캐시에 넣지 않습니다.
- **배포용 빌드:** `release.yml`과 production 배포는 캐시를 복원하지 않고 새로 빌드합니다.
- **`main`의 첫 실행:** GitHub은 PR에서 만든 캐시를 `main`에 넘기지 않습니다. 병합 직후 한 번 전체가 실행되는 것은 정상입니다.
- **효과 확인:** 캐시를 추가하면 전후 시간을 비교합니다. 복원 시간이 절약한 시간보다 길면 넣지 않습니다. 저장소 전체 용량은 `gh cache list`로 확인합니다.
