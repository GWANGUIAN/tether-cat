# Google을 직접 로그인으로 연결할 준비

Gmail, Google Calendar, Google Drive는 **claude.ai 커넥터로 연결하면 이 준비가 필요 없습니다.** claude.ai에 연결하지 않고 이 PC에서 바로 로그인하고 싶을 때만 따라 하세요.

공식 문서: [Google Workspace MCP 서버 설정](https://developers.google.com/workspace/guides/configure-mcp-servers) (2026-12-29 확인)

## 순서

1. 위 문서의 **Quick setup for personal use**에서 개인용 설정 화면을 엽니다. 내 계정에서만 쓰는 방식이라 앱 심사와 동의 화면 설정이 필요 없습니다.
2. 프로젝트를 고르거나 새로 만듭니다.
3. 클라이언트의 종류를 **Desktop app**으로 바꾸고 이름을 넣습니다.
4. **Use this client for an AI-powered agent**가 골라져 있는지 확인하고, 약관을 읽고 동의한 뒤 **Continue**를 누릅니다. 필요한 API와 MCP 서비스는 저절로 켜집니다.
5. PC 앱의 **연동 > Gmail**에서 **직접 로그인해서 연결 (준비 필요)** 를 누르고 Client ID와 Client Secret을 넣습니다. 한 번 넣으면 Calendar와 Drive에도 씁니다.
6. 브라우저에서 구글에 로그인하고 권한을 허용합니다.

## 알아 둘 것

- Client Secret은 PC 앱에만 넣습니다. 채팅에 적지 않습니다.
- 개인용 설정을 쓰지 않고 프로젝트를 손수 만들었을 때 동의 화면이 "테스트" 상태면 7일마다 다시 로그인해야 합니다.
- 회사 계정은 관리자가 프로젝트 만들기나 외부 앱을 막았을 수 있습니다.
- 이 방식은 문서로만 확인했습니다. 실제 계정으로는 claude.ai 커넥터 방식을 확인했습니다.
