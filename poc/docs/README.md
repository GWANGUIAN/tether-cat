# TetherCat PoC 문서

내 PC, Claude Pro, 안드로이드 폰만으로 "폰 채팅 → PC 에이전트가 브라우저 작업 → 폰에 결과"가 가능한지 확인하는 실험입니다. 본 구현과 분리하려고 `poc/` 아래에만 코드를 둡니다.

| 문서 | 내용 |
|---|---|
| [result.md](result.md) | 검증 결과, 아직 확인하지 못한 것, 본 구현 권장 사항 |
| [setup.md](setup.md) | 설치, 로그인, 실행, 문제 해결 |
| [architecture.md](architecture.md) | 구조, 메시지 규격, 보안 설계와 한계 |
| [findings.md](findings.md) | Claude 인증 정책, 구글 로그인 제약, 개발 중 발견한 문제 |

| 폴더 | 내용 |
|---|---|
| `desktop/` | 윈도우 트레이 앱 (Electron, TypeScript, Claude Agent SDK, Playwright) |
| `mobile/` | 안드로이드 채팅 앱 (Flutter) |
| `mock-site/` | 자동 테스트용 로컬 사이트 |
