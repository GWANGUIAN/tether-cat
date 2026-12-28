# GitHub 연결 준비

GitHub의 공식 MCP 서버는 앱이 스스로 등록하는 것을 받지 않습니다. 그래서 내 GitHub 계정에 OAuth 앱을 한 번 만들어야 합니다. 비용은 없습니다.

공식 문서: [OAuth 앱 만들기](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app), [GitHub MCP 서버](https://github.com/github/github-mcp-server) (2026-12-29 확인)

## 순서

1. GitHub에서 프로필 사진 > **Settings** > **Developer settings** > **OAuth apps**를 열고 **New OAuth App**을 누릅니다. 앱을 만든 적이 없으면 **Register a new application**으로 보입니다.
2. 다음처럼 넣습니다.

   | 칸 | 값 |
   |---|---|
   | Application name | 알아볼 수 있는 이름. 로그인 화면에 보입니다 |
   | Homepage URL | 내 GitHub 프로필 주소처럼 아무 주소 |
   | Authorization callback URL | `http://127.0.0.1/callback` |

3. **Expire user access tokens**가 보이면 켜진 그대로 둡니다. **Enable Device Flow**는 켜지 않습니다.
4. **Register application**을 누르고, 다음 화면에서 **Generate a new client secret**을 누릅니다. 비밀번호는 이때 한 번만 보입니다.
5. PC 앱의 **연동 > GitHub**에서 **직접 로그인해서 연결 (준비 필요)** 를 누르고 Client ID와 비밀번호를 넣습니다.
6. 브라우저에 GitHub 화면이 열리면 권한을 확인하고 허용합니다.

콜백 주소에 포트를 적지 않아도 됩니다. GitHub는 `127.0.0.1`로 돌아오는 주소의 포트를 따지지 않습니다.

## 알아 둘 것

- 비밀번호는 PC 앱에만 넣습니다. 채팅에 적지 않습니다. 이 PC에만 암호화해 보관합니다.
- OAuth 앱의 `repo` 권한은 내가 볼 수 있는 **모든 저장소**에 미칩니다. 저장소를 바꾸는 도구는 폰에서 승인받고, 저장소 삭제와 Copilot에 맡기기는 꺼 두었습니다.
- 회사 조직의 저장소는 조직 관리자가 이 앱을 승인해야 보일 수 있습니다.
- 값을 잘못 넣었으면 연동 화면의 **등록한 값 바꾸기**로 다시 넣습니다.
- 그만 쓸 때는 앱에서 연결을 해제하고, GitHub의 **Settings > Applications > Authorized OAuth Apps**에서도 지웁니다.
