# 조사 결과와 발견한 문제

확인 날짜: 2026-12-28. 정책은 바뀔 수 있으므로 본 구현 전에 다시 확인해야 합니다.

## Claude Pro로 Agent SDK 사용

- 플랜으로 로그인하면 Agent SDK와 `claude -p` 사용량은 **구독 한도**에서 차감됩니다. Max, Ultra, Team에는 월간 API 크레딧이 있지만 문서에서 Pro는 언급하지 않습니다. ([지원 문서](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan))
- 플랜의 사용 한도는 "ordinary, individual usage"를 전제로 합니다. 제품이나 서비스를 만드는 개발자에게는 API 키 인증을 안내하며, 제3자 앱이 claude.ai 로그인을 제공하는 것은 허용하지 않습니다. ([법률 및 규정 준수](https://code.claude.com/docs/en/legal-and-compliance), [Agent SDK 개요](https://code.claude.com/docs/en/agent-sdk/overview))
- **결론:** 본인만 쓰는 PoC는 수정하지 않은 공식 실행 파일에 사용자가 직접 로그인하는 방식으로 진행합니다. 개인용 자작 앱을 명시적으로 허용하는 문구를 찾은 것은 아닙니다. **다른 사람에게 배포한다면 API 키 방식으로 바꿔야 합니다.**

## 구글 로그인

- 구글은 "software automation"으로 제어되는 브라우저의 로그인을 제한할 수 있다고 안내합니다. ([구글 계정 고객센터](https://support.google.com/accounts/answer/7675428?hl=en))
- 탐지를 우회하는 방식은 불안정하고 정책에도 맞지 않아 시도하지 않았습니다. Gmail 발송은 본 구현에서 **Gmail API와 OAuth**를 먼저 검토합니다.

## 대체 검증 사이트

`practice.expandtesting.com`은 Playwright, Selenium 등의 자동화 연습용으로 공개된 사이트입니다. ([소개](https://practice.expandtesting.com/about)) 노트 앱(로그인, 작성)과 OTP 로그인이 있어 원래 시나리오의 단계를 모두 대신할 수 있습니다. 화면에 캡차는 없었습니다. 구글 광고가 포함되어 있어 화면 구조가 길어질 수 있습니다.

## 개발 중 발견한 문제

| 문제 | 해결 |
|---|---|
| Playwright의 `ariaSnapshot`이 **비밀번호 칸의 값도 평문으로** 반환 | 칸의 종류를 확인해 값을 가리고, 받은 값을 모든 출력에서 제거 |
| 다른 Claude 프로그램에서 실행하면 그쪽 인증 환경 변수가 상속됨 | 하위 프로세스에서 `CLAUDE*`, `ANTHROPIC*` 변수를 제거하고 전용 `CLAUDE_CONFIG_DIR` 사용 |
| 도구 호출 제한 시간 때문에 폰 입력 대기가 끊길 수 있음 | `createSdkMcpServer`의 `timeout`을 11분으로 지정 |
| Pro로 로그인하면 **claude.ai 계정의 커넥터가 에이전트에 자동 추가**됨 (Gmail 31개, Claude Docs 8개 도구. `tools: []`와 `settingSources: []`로는 막히지 않음) | `strictMcpConfig: true`로 차단하고, 시작 시 예상 밖의 도구가 있으면 작업을 중단 |
| Agent SDK가 로그인한 **Claude 계정의 이메일을 대화 맥락에 자동으로 넣음** | 본인 전용이라 그대로 둠. 다른 사람이 쓰게 되면 다시 검토 |
| 설치본에서 `claude.exe`는 asar 안에 있으면 실행할 수 없음 | `asarUnpack`으로 빼고 경로를 직접 지정 |
| 리디렉션은 Playwright의 `route`로 잡히지 않음 | 동작 전후로 실제 주소를 다시 확인 |
| `npm install`만으로는 Electron 45 실행 파일이 받아지지 않음 | `node node_modules/electron/install.js` 실행 |
| `%APPDATA%`는 패키지 앱 안에서 실행하면 가상화될 수 있음 | 데이터를 `%USERPROFILE%\.tethercat-poc`에 저장 |
