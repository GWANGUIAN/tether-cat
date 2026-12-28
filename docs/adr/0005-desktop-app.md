# 0005. PC 앱의 구성과 Claude 로그인

- **상태:** 채택 (2026-12-28, S06)

## 결정

| 주제 | 선택 | 이유 |
|---|---|---|
| 저장 | Electron에 들어 있는 `node:sqlite` | 설치본에서 동작을 확인함. 네이티브 모듈을 따로 빌드하지 않음 |
| 묶기 | Vite로 main, preload, renderer를 각각 한 번에 묶음 | 설치 파일에 `node_modules`가 없어 pnpm 링크 때문에 의존성이 빠질 일이 없음 |
| `claude.exe` | `extraResources`로 asar 밖의 `resources/claude/`에 그대로 복사 | asar 안에서는 실행할 수 없음. 원본과 해시가 같은 것을 확인함 |
| 화면 주소 | `app://tethercat` 전용 주소 | `file://`은 다른 로컬 파일까지 읽을 수 있고 CSP 헤더를 줄 수 없음 |
| 비밀 값 | `safeStorage`로 암호화해 `secrets/`에 파일로 저장 | DB와 DB 백업에 들어가지 않음 |
| 개발용 데이터 | `~/.tethercat-dev`로 분리 | 같은 기기 키로 앱을 두 개 켜면 서로 연결을 끊음 |

## Claude 로그인

버튼을 누르면 전용 `CLAUDE_CONFIG_DIR`로 공식 실행 파일의 `auth login --claudeai`를 실행합니다. 앱은 **출력을 받지 않고** 끝났는지만 보며, 결과는 `auth status`로 확인합니다.

처음 계획은 실행 파일이 알려 준 주소를 앱이 다시 여는 것이었습니다. 확인해 보니 그 주소는 자동으로 열리는 주소와 다르고, 받은 코드를 실행 파일에 붙여 넣는 방식으로 보입니다. 앱이 코드를 받아 넘기면 로그인 값을 중개하게 되므로 다음과 같이 바꿨습니다.

- **브라우저 다시 열기:** 진행 중인 로그인을 끝내고 새로 시작합니다.
- **안 열려요:** 공식 실행 파일을 명령 창에 띄웁니다. 주소와 코드는 사용자와 실행 파일만 주고받습니다.

`--claudeai`는 [CLI 문서](https://code.claude.com/docs/en/cli-reference)에 없지만 2.1.358의 도움말에는 기본값으로 나옵니다. SDK를 올릴 때 확인합니다.

## 조심할 점

- ESM인 main에서 `await app.whenReady()`를 최상위에 쓰면 앱이 켜지지 않습니다. `then`을 씁니다.
- `safeStorage`를 푸는 열쇠는 `userData`(`~/.tethercat/electron`)에 있습니다. 이 폴더만 지우면 기기 키를 풀 수 없어 다시 등록하고 폰도 다시 연결해야 합니다.
- 외부 라이브러리를 더할 때 한 파일로 묶을 수 없으면(`playwright-core` 등) `scripts/package.ts`의 `extraResources`나 `files`에 넣고 설치본에서 확인합니다.
- 코드 서명을 시작하면 electron-builder가 `claude.exe`까지 다시 서명해 원본이 바뀔 수 있습니다. 서명 대상에서 뺍니다(S18).
