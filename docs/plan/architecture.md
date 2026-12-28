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
      adapters/    store-sqlite/ secrets-windows/ link-transport/. Electron이나 이 앱에만 필요한 구현
      ipc/         renderer와 주고받는 API. 채널마다 zod 스키마
    preload/       필요한 함수만 노출
    renderer/      features/{onboarding,status,devices,workspaces,connectors,settings}
  mobile/src/
    app/           라우팅, 화면 틀
    features/      {pairing,rooms,chat,approval,browser,connectors,settings}
    platform/      Capacitor 플러그인을 감싼 코드. 다른 곳에서 플러그인을 직접 쓰지 않음
  relay/src/       worker, hub(Durable Object), pairing(Durable Object), updates(R2)
  storybook/
packages/
  protocol/        메시지·이벤트·카드 스키마, reduceRoom. 중계 서버는 ./relay 진입점만 사용
  link/            페어링, 암호화, 재연결
  core/            채팅방·실행·승인 규칙, 포트, 도구 정의(AgentTool), 폰 요청 처리
  client/          폰의 동기화, 캐시, 미전송함. React와 Capacitor를 모름
  agent/           Agent SDK 실행기, Claude 로그인, 환경 격리
  browser/         Playwright 조작과 브라우저 도구
  connectors/      연동 목록, 인증, 내장 연동 도구
  ui/              디자인 시스템
e2e/               실제 중계 서버를 띄우고 폰과 PC 역할을 연결하는 통합 테스트
docs/adr/          기술 결정 기록
```

빈 폴더는 미리 만들지 않습니다. 해당 세션에서 필요할 때 추가합니다.

## 의존 규칙

- `protocol`과 `ui`는 다른 내부 패키지에 의존하지 않습니다.
- `link`, `core`는 `protocol`에만 의존합니다.
- `client`는 `protocol`, `link`에 의존합니다.
- `agent`, `browser`, `connectors`는 `protocol`, `core`에 의존하며 서로는 참조하지 않습니다.
- `protocol`, `link`, `client`는 Node 내장 모듈, Electron, Capacitor를 쓰지 않습니다.
- 배포되는 코드에서 `@anthropic-ai/*`는 `agent`만, Playwright는 `browser`만 import합니다. 테스트 코드는 예외입니다.
- `relay`는 `protocol/relay`와 `link`의 기기 인증 진입점만 씁니다. 채팅 내용의 형식을 몰라야 합니다.
- `*/testing` 진입점은 테스트와 `e2e`에서만 import합니다.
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
| `Notifier` | 폰 푸시 요청 | 중계 서버 → FCM | 호출 기록 |
| `Clock` | 시간, 제한 시간 | 시스템 시계 | 가짜 시계 |

포트는 이를 사용하는 기능을 만들 때 추가합니다. 예를 들어 `BrowserPort`는 S12에서 만듭니다. 테스트 구현과 규격 테스트는 `@tethercat/core/testing`으로 공개합니다.

### 에이전트 도구

앱이 에이전트에 주는 도구는 `core`의 `AgentTool` 형식으로 정의합니다. 이름, 설명, 입력 스키마(zod), 위험도, 진행 문구, 실행 함수를 담습니다.

```
core(present) · browser · connectors(내장 도구)  → AgentTool 목록
        ↓ bootstrap.ts에서 모음
      agent  → 승인 확인을 거쳐 SDK 도구로 변환
```

이렇게 하면 브라우저와 연동 코드는 Agent SDK를 모르고, 승인도 한곳에서 처리됩니다. 원격 MCP는 `connectors`가 만든 연결 설정과 위험도 분류를 `agent`에 전달합니다.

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
| 읽던 위치 | 방마다 메시지 ID와 화면상 위치 |

- **저장소:** `localStorage`는 쓰지 않습니다. 용량이 작고 읽고 쓰는 동안 화면이 멈춥니다. IndexedDB와 SQLite 플러그인을 S08에서 실기기로 비교해 고릅니다.
- **미리 받기:** `link`는 폰이 처음 보는 방의 이전 기록을 자동으로 보내지 않습니다. 연결되면 최근 방 20개의 마지막 이벤트 50개를 `room.history`로 조용히 받아 둡니다. 사용자가 연 방을 가장 먼저 받습니다.
- **용량:** 방마다 최근 이벤트 500개를 기본으로 보관하고 오래된 것부터 지웁니다. 더 이전 내용은 스크롤할 때 PC에서 받습니다. 중간이 빈 채로 이어 붙이지 않습니다.
- **기준은 PC:** 동기화 뒤 PC에 없는 방은 폰에서도 지웁니다.
- **오래된 상태:** 저장된 승인·질문·입력 요청은 동기화로 유효한지 확인할 때까지 버튼을 누를 수 없습니다. "작업 중" 표시도 확인 전에는 마지막 상태로만 보여 줍니다.
- **복구:** 저장 형식이 바뀌거나 캐시가 손상되면 캐시만 비우고 다시 받습니다.
- **보호:** 앱 전용 저장소에 두고 백업에서 제외합니다. 로그인 입력값은 저장하지 않습니다. 앱 잠금이 켜져 있으면 잠금을 풀기 전에는 표시하지 않습니다.

## 바꾸거나 추가하는 방법

| 하고 싶은 일 | 수정할 곳 |
|---|---|
| 연동 서비스 추가 | `packages/connectors/src/catalog/`에 항목 하나 추가 |
| 응답 카드 추가 | `protocol` 카드 스키마, `ui` 컴포넌트, `mobile`의 카드 등록표 |
| 도구의 진행 문구 변경 | `core`의 도구 라벨 등록표 |
| 승인 규칙 변경 | `core`의 `decideApproval` 순수 함수 |
| 이벤트 종류 추가 | `protocol` 스키마와 `reduceRoom` |
| 에이전트 도구 추가 | `AgentTool` 하나를 정의하고 `bootstrap.ts`에 등록 |
| API 키 방식으로 전환 | `packages/agent`의 인증 설정 |
| 저장소 교체 | `apps/desktop/src/main/adapters/store-sqlite` |

등록표에 없는 카드나 이벤트를 받으면 오류를 내지 않고 텍스트로 표시합니다. PC와 폰의 버전이 달라도 앱이 멈추지 않게 하기 위해서입니다.

## 에이전트 실행

- **방과 세션:** 채팅방 하나가 SDK 세션 하나입니다. 실행 중에는 스트리밍 입력을 쓰는 `query`를 유지하고, 쉬는 방은 일정 시간 뒤 닫았다가 `resume`으로 이어갑니다.
- **상태:** `idle → queued → running ⇄ waiting(승인·질문·입력) → done | failed | interrupted`
- **동시 실행:** 최대 2개 방. 나머지는 대기열에 넣습니다. 브라우저는 잠금을 얻은 작업 하나만 씁니다.
- **중단:** `interrupt()`를 쓰고 응답이 없으면 프로세스를 종료합니다. 대기 중인 승인과 입력도 함께 닫습니다.
- **중간 지시:** SDK 메시지의 `priority`(`now`/`next`/`later`)를 사용합니다. 타입 정의에서만 확인했으므로 S07에서 실제 동작을 먼저 검증합니다.
- **제목:** `getSessionInfo().summary`를 먼저 사용합니다. 첫 문장을 그대로 돌려주면 작은 모델로 한 번 만듭니다. 사용자가 바꾼 제목은 덮어쓰지 않습니다.
- **격리:** 전용 `CLAUDE_CONFIG_DIR`과 `settingSources: []`를 사용합니다. 등록한 폴더의 `CLAUDE.md`를 읽을지는 폴더별 설정으로 두고 기본은 끕니다.
- **비정상 종료:** 앱을 다시 켜면 `running`이던 실행을 `interrupted`로 바꾸고 폰에 이어서 할지 묻습니다. 자동으로 다시 실행하지 않습니다.

## 권한

| 모드 | 읽기 | 폴더 안 편집 | 명령 실행 | 외부에 영향을 주는 동작 |
|---|---|---|---|---|
| 읽기 전용 | 자동 | 거부 | 거부 | 거부 |
| 확인 후 실행 (기본) | 자동 | 승인 | 승인 | 승인 |
| 편집 자동 허용 | 자동 | 자동 | 승인 | 승인 |

- 발송, 결제, 삭제, 게시는 모드와 관계없이 매번 승인받습니다. "항상 허용"을 제공하지 않습니다.
- 등록한 폴더 밖의 파일 접근은 거부합니다. 심볼릭 링크와 `..`을 실제 경로로 바꾼 뒤 검사합니다.
- 명령 실행은 폴더 밖에도 영향을 줄 수 있어 경로 검사만으로 막을 수 없습니다. 승인 카드에 명령 전체를 표시합니다.
- 판단은 `canUseTool`과 각 도구의 코드에서 합니다. 분류하지 못한 도구는 승인 대상으로 처리합니다.
- 승인 결과는 요청 당시의 입력과 묶습니다. 입력이 달라지면 다시 승인받습니다.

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
- 중계 서버가 볼 수 있는 것은 기기 ID, 공개 키, 접속 시간, 메시지 크기, 푸시 토큰입니다.

**보관**
- PC: 토큰과 기기 키는 `safeStorage`로 암호화합니다. 채팅 DB는 사용자 폴더에 저장하며 같은 Windows 계정의 다른 프로그램은 읽을 수 있습니다.
- 폰: 기기 키는 Android Keystore로 보호하고, 백업 대상에서 제외합니다.
- 데이터 위치는 `%USERPROFILE%\.tethercat`입니다. `%APPDATA%`는 PoC에서 가상화 문제가 있었습니다.

**로그인 값:** [PoC의 비밀번호가 지나는 길](../../poc/docs/architecture.md)을 유지합니다. 폰에서 받은 값을 PC가 직접 입력하고 Claude에는 "채웠습니다"만 알립니다.

**Electron:** `contextIsolation`과 `sandbox`를 켜고 `nodeIntegration`을 끕니다. IPC 발신자를 확인하고 외부 링크는 기본 브라우저로 엽니다.

## 중계 서버 사용량

[Durable Objects 무료 한도](https://developers.cloudflare.com/durable-objects/platform/pricing/)는 하루 요청 10만 건, SQLite 쓰기 10만 행입니다(2026-12-28 확인).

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
| 설치본 | Electron 실행, Android 빌드 | 관련 파일 변경 시 |
| 실제 Claude | 핵심 시나리오 몇 개 | 직접 실행 |

테스트 개수나 커버리지 숫자보다 끊김, 중복, 변조, 취소, 시간 초과 같은 실패 상황을 우선합니다.

## CI 캐시

2026-12-28에 실행 기록을 확인한 결과입니다. 바뀐 것이 없으면 약 1분, 전체를 다시 실행하면 약 3분 30초가 걸렸고 그중 Storybook 테스트가 약 2분이었습니다.

| 대상 | 현재 | 할 일 |
|---|---|---|
| pnpm 저장소 | 잠금 파일 기준으로 재사용. 설치 2~6초 | 그대로 둠 |
| Turborepo 결과 | 이전 실행의 결과를 재사용 | lint 설정을 전체 공통 입력에서 빼기, 실패한 실행의 성공한 작업도 저장 (S05) |
| Chromium | 매번 받음. 15~34초 | Storybook 테스트가 캐시에 있으면 설치하지 않기 (S05) |
| Gradle | 아직 없음 | S08에서 추가 |

- **입력은 정확하게:** 작업 결과에 영향을 주는 파일, 환경 변수, 다른 앱은 그 작업의 `inputs`, `env`, `dependsOn`에 적습니다. `globalDependencies`에는 정말 모든 작업에 영향을 주는 것만 둡니다. 빠뜨리면 실행해야 할 테스트를 건너뛰므로, 애매하면 다시 실행되는 쪽을 고릅니다.
- **캐시하지 않는 것:** 배포, 외부 서비스 호출, 실제 Claude 테스트. 비밀 값이나 서명 키가 들어간 파일도 캐시에 넣지 않습니다.
- **배포용 빌드:** 태그로 만드는 설치 파일은 캐시를 복원하지 않고 새로 빌드합니다.
- **`main`의 첫 실행:** GitHub은 PR에서 만든 캐시를 `main`에 넘기지 않습니다. 병합 직후 한 번 전체가 실행되는 것은 정상입니다.
- **효과 확인:** 캐시를 추가하면 전후 시간을 비교합니다. 복원 시간이 절약한 시간보다 길면 넣지 않습니다. 저장소 전체 용량은 `gh cache list`로 확인합니다.
