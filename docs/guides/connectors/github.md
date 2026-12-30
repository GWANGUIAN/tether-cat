# GitHub 연결

1.2.0 다음 버전부터 앱을 등록하지 않아도 됩니다. 폰이나 PC의 **연동 > GitHub**에서 바로 연결합니다.

공식 문서: [기기 코드 로그인](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps#device-flow), [GitHub MCP 서버](https://github.com/github/github-mcp-server) (2026-12-31 확인)

## 순서

1. **연결**(폰에서는 **폰에서 연결**)을 누르면 여덟 자리 코드가 나옵니다. 복사 버튼으로 복사합니다.
2. GitHub가 열리면 코드를 넣습니다. 폰에서는 **승인 화면 열기**를 누릅니다.
3. TetherCat이 요청하는 권한을 확인하고 허용합니다. 앱에 저절로 "연결됨"으로 보입니다.

코드는 15분 동안 쓸 수 있습니다. 지났으면 다시 연결합니다.

## 알아 둘 것

- **내가 시작한 연결의 코드만 넣으세요.** 다른 사람이 보낸 코드를 넣으면 그 사람이 내 저장소를 볼 수 있습니다.
- `repo` 권한은 내가 볼 수 있는 **모든 저장소**에 미칩니다. 저장소를 바꾸는 도구는 승인받고 실행하며, 저장소 삭제와 Copilot에 맡기기는 꺼 두었습니다.
- 회사 조직의 저장소는 조직 관리자가 TetherCat을 승인해야 보일 수 있습니다.
- 그만 쓸 때는 앱에서 연결을 해제하고, GitHub의 **Settings > Applications > Authorized OAuth Apps**에서도 지웁니다.
