# 구조와 보안 설계

```
Flutter 앱 ──WSS(같은 네트워크)── Electron 메인 프로세스 ── Agent SDK → claude.exe (Pro 로그인)
 채팅, 입력 카드                   core.ts: 작업·입력 관리      │ 커스텀 도구 6개
                                                              └ Playwright → 전용 Chrome 프로필
```

| 파일 (`desktop/src`) | 역할 |
|---|---|
| `main.ts` | 트레이, 창, 화면 연결 |
| `core.ts` | Electron과 무관한 본체. 작업 1개, 입력 대기, 채팅 기록 관리 |
| `agent.ts` | Agent SDK 호출, 도구 정의, 환경 격리 |
| `browser.ts` | Chrome 조작, 도메인 제한, 민감한 값 가리기 |
| `secrets.ts` | 비밀 값을 메모리에 보관하고 텍스트에서 제거 |
| `server.ts`, `pairing.ts`, `protocol.ts` | WSS 서버, 페어링, 메시지 형식 |

## 비밀번호가 지나는 길

1. 에이전트가 `request_user_input`에 **라벨과 입력 칸 ref만** 넘깁니다.
2. PC 앱이 브라우저의 실제 주소를 붙여 폰에 입력 카드를 보냅니다.
3. 폰이 값을 TLS로 PC에 보냅니다.
4. PC 앱은 도메인이 그대로인지 다시 확인하고 칸에 직접 입력합니다.
5. 에이전트에게는 "칸에 채웠습니다"만 돌아갑니다.

이후 화면 구조, 도구 오류, 로그, 채팅에서도 값을 제거합니다. 스크린샷은 폰으로만 보내고 Claude에는 전달하지 않습니다.

## 메시지 규격

JSON 메시지를 WebSocket으로 주고받습니다. 첫 메시지는 5초 안에 `hello`여야 합니다.

| 방향 | 메시지 | 주요 필드 |
|---|---|---|
| 폰→PC | `hello` | `code`(최초) 또는 `token`(재연결), `deviceName` |
| 폰→PC | `chat` | `id`(중복 실행 방지), `text` |
| 폰→PC | `input_response` | `id`, `values` 또는 `cancelled` |
| 폰→PC | `cancel` | |
| PC→폰 | `hello_ok` / `hello_error` | `pcName`, `token`(최초) / `reason` |
| PC→폰 | `status` | `running`, `history`, `pendingInput`. 연결할 때마다 전송 |
| PC→폰 | `running` | `running` |
| PC→폰 | `input_request` / `input_closed` | `host`, `reason`, `fields`, `expiresAt` / `id`, `reason` |
| PC→폰 | `chat`, `progress`, `screenshot`, `task_done`, `task_error` | 채팅 기록 항목 |

종료 코드: 4001 인증 순서 오류, 4002 형식 오류, 4003 인증 실패·해제, 4004 다른 연결로 대체.

## 보호 장치

- **연결:** 자체 서명 인증서의 SHA-256 지문을 QR로 전달하고 앱은 일치할 때만 연결합니다. 페어링 코드는 5분, 1회용이며 5번 틀리면 폐기됩니다. 폰 토큰은 PC에 해시로만 저장합니다.
- **에이전트 권한:** 내장 도구(파일, 셸, 웹)를 모두 끄고 브라우저 도구 6개만 허용합니다. claude.ai 계정의 커넥터도 차단하며, 다른 도구가 보이면 작업을 시작하지 않습니다. 사용자의 Claude Code 설정, 훅, 플러그인은 읽지 않습니다.
- **도메인:** 허용 목록 밖으로 최상위 화면이 이동하면 차단하고, 동작 전후로 실제 주소를 다시 확인합니다.
- **과금:** 하위 프로세스에서 `ANTHROPIC_*`, `CLAUDE_*` 환경 변수를 제거해 의도치 않은 API 키 사용을 막습니다.

## 알려진 한계

- 이메일처럼 로그인 후 화면에 계속 표시되는 값은 작업이 끝나면 제거 대상에서 빠집니다. 다음 작업에서 Claude가 화면을 통해 볼 수 있습니다.
- 4자보다 짧은 값은 텍스트 치환을 하지 않고 입력 칸 단위로만 가립니다.
- 도메인 제한은 최상위 화면 이동에만 적용됩니다. 페이지가 포함한 광고나 외부 요청은 막지 않습니다.
- PC의 인증서 개인 키와 Chrome 로그인 세션은 사용자 폴더에 저장됩니다. 같은 윈도우 계정의 다른 프로그램은 접근할 수 있습니다.
- 발송, 결제처럼 되돌릴 수 없는 작업 전에 폰에서 승인받는 단계가 없습니다. 본 구현에는 필요합니다.
