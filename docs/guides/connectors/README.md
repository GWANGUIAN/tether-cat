# 연동 서비스

연동마다 공식 문서에서 확인한 내용입니다. **확인한 날짜는 모두 2026-12-29**이고, 요금과 권한은 바뀔 수 있습니다. 주소와 로그인 정보는 `pnpm smoke:connectors`로 다시 점검합니다.

앱을 직접 등록해야 하는 것은 구글을 직접 로그인으로 쓸 때의 [Google](google.md)뿐입니다. [GitHub](github.md)는 화면에 나온 코드를 넣어 연결합니다. 나머지는 연동 화면에서 **연결**을 누르고 로그인하면 됩니다.

## 목록에 넣은 것

연결 방식의 "직접"은 PC의 브라우저에서 바로 로그인하는 방식이고, "claude.ai"는 claude.ai의 커넥터를 쓰는 방식입니다. 연결하지 않았으면 그 서비스의 승인 화면을 엽니다([ADR 0025](../../adr/0025-connector-approval.md)). PC는 앞에 적은 방식을, 폰은 폰에서 끝낼 수 있는 claude.ai를 먼저 권합니다.

| 서비스 | 공식 제공 | 주소 | 연결 방식 | 개인 계정 | 비용과 제한 | 문서 |
|---|---|---|---|---|---|---|
| Gmail, Google Calendar, Google Drive | 원격 MCP | `https://{gmail,calendar,drive}mcp.googleapis.com/mcp/v1` | claude.ai, 직접(앱 등록 필요) | 가능 | 직접 방식은 동의 화면이 "테스트"면 7일마다 다시 로그인 | [문서](https://developers.google.com/workspace/guides/configure-mcp-servers) |
| Notion | 원격 MCP | `https://mcp.notion.com/mcp` | 직접, claude.ai | 가능 | 일부 기능은 Business 이상 | [문서](https://developers.notion.com/guides/mcp/mcp-supported-tools) |
| Slack | 원격 MCP | `https://mcp.slack.com/mcp` | claude.ai | 워크스페이스 필요 | 관리자 승인이 필요할 수 있음 | [문서](https://docs.slack.dev/ai/slack-mcp-server) |
| Linear | 원격 MCP | `https://mcp.linear.app/mcp` | 직접, claude.ai | 가능 | 문서에 따로 적힌 요금 없음 | [문서](https://linear.app/docs/mcp) |
| Jira·Confluence | 원격 MCP | `https://mcp.atlassian.com/v2/mcp` | 직접, claude.ai | 가능 | 일부 도구는 Rovo 크레딧을 씀. 그런 도구는 끔 | [문서](https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/) |
| Asana | 원격 MCP | `https://mcp.asana.com/v2/mcp` | claude.ai | 가능 | 직접 방식은 앱 등록과 고정 포트가 필요해 넣지 않음 | [문서](https://developers.asana.com/docs/mcp-tools-reference) |
| Todoist | 원격 MCP | `https://ai.todoist.net/mcp` | 직접, claude.ai | 가능 | 문서에 따로 적힌 요금 없음 | [문서](https://github.com/todoist/todoist-mcp) |
| Airtable | 원격 MCP | `https://mcp.airtable.com/mcp` | 직접, claude.ai | 가능 | 무료를 포함한 모든 요금제 | [문서](https://airtable.com/developers/agents/mcp/tools) |
| GitHub | 원격 MCP | `https://api.githubcopilot.com/mcp/` | 직접(코드 입력) | 가능 | Copilot 도구는 유료 사용량을 써서 끔. 알림과 Actions는 헤더로 켬 | [문서](https://github.com/github/github-mcp-server) |
| Sentry | 원격 MCP | `https://mcp.sentry.dev/mcp` | 직접, claude.ai | 가능 | Seer 분석은 유료 사용량을 쓸 수 있어 끔 | [문서](https://docs.sentry.io/product/mcp-servers/) |
| Vercel | 원격 MCP | `https://mcp.vercel.com` | 직접, claude.ai | 가능 | 모든 요금제. `offline_access`를 요청해야 갱신 토큰을 줌 | [문서](https://vercel.com/docs/agent-resources/vercel-mcp/tools) |
| Cloudflare | 원격 MCP | `https://mcp.cloudflare.com/mcp` | 직접 | 가능 | API 사용은 무료, 만든 자원의 요금은 별도 | [문서](https://github.com/cloudflare/mcp) |
| Supabase | 원격 MCP | `https://mcp.supabase.com/mcp` | 직접, claude.ai | 가능 | 프로젝트와 브랜치를 만들면 요금이 생길 수 있어 끔 | [문서](https://supabase.com/docs/guides/ai-tools/mcp) |
| Figma | 원격 MCP | `https://mcp.figma.com/mcp` | claude.ai | 가능 | Figma 목록에 있는 클라이언트만 직접 연결 가능. Weave는 크레딧을 써서 끔. 이미지 만들기는 AI 크레딧을 쓴다고 알리고 승인받음 | [문서](https://developers.figma.com/docs/figma-mcp-server/tools-and-prompts/) |
| Canva | 원격 MCP | `https://mcp.canva.com/mcp` | 직접, claude.ai | 가능 | 자동 채우기, 크기 변경, 브랜드 기능은 Pro 이상 | [문서](https://www.canva.dev/docs/apps/mcp/tools/) |
| Stripe (조회만) | 원격 MCP | `https://mcp.stripe.com` | 직접, claude.ai | 가능 | 14일마다 다시 로그인 | [문서](https://docs.stripe.com/mcp) |
| 카카오톡 나에게 보내기 | 원격 MCP(PlayMCP) | `https://playmcp.kakao.com/mcp` | 직접, claude.ai | 가능 | PlayMCP 도구함에 "카카오톡 나챗방"을 먼저 담아야 함 | [문서](https://playmcp.kakao.com/llms.txt) |

직접 방식은 모두 OAuth 2.1과 PKCE(S256)를 씁니다. Slack, Asana, Figma는 앱이 스스로 등록할 수 없어 claude.ai 커넥터로만 연결합니다.

## 공식 아이콘

각 서비스가 배포한 원본을 `packages/ui/assets/connectors/`에 넣었습니다. **받은 날짜는 모두 2026-12-30**입니다. 사용자가 사용 허락을 받았다고 확인했습니다(2026-12-29). 테더캣은 아래 서비스와 제휴하거나 보증을 받은 앱이 아니며, 상표는 각 회사의 것입니다.

- 연동을 나타낼 때만 쓰고 이름을 함께 적습니다. 모양, 비율, 색을 바꾸지 않습니다. 어두운 화면에서도 밝은 바탕에 둡니다.
- 바탕이 없는 아이콘은 둘레에 여백을 둡니다. 화면에 맞춰 모서리만 둥글게 잘라 보여 줍니다.

| 서비스 | 받은 곳 | 사용 조건 |
|---|---|---|
| Gmail, Google Calendar, Google Drive | [Google Workspace](https://workspace.google.com/products/gmail/)의 제품 아이콘 | 공개된 조건을 찾지 못함. 받은 허락에 따름 |
| Notion | [notion.com](https://www.notion.com/)의 앱 아이콘 | 공개된 조건을 확인하지 못함. 받은 허락에 따름 |
| Slack | App Store의 공식 앱 아이콘 | [미디어 키트](https://slack.com/media-kit) |
| 카카오톡 | App Store의 공식 앱 아이콘 | [상표 정책](https://www.kakao.com/policy/brand/trademark?lang=ko). 받은 허락에 따름 |
| Linear | [브랜드 파일](https://linear.app/brand)의 `linear-icon.svg` | 같은 페이지 |
| Jira·Confluence | [Atlassian 로고](https://atlassian.design/foundations/logos)의 회사 마크 | 같은 페이지 |
| Asana | asana.com의 사이트 아이콘. 파일 형식만 PNG로 바꿈 | [브랜드 규칙](https://asana.com/brand)은 심볼만 쓰는 것을 금지함. 받은 허락에 따름 |
| Todoist | [브랜드 파일](https://www.todoist.com/press)의 `Icon/Color.svg` | 같은 페이지 |
| Airtable | airtable.com의 사이트 아이콘 | [보도 자료](https://airtable.com/press) |
| GitHub | [로고 파일](https://brand.github.com/foundations/logo)의 여백 있는 Invertocat | 연동 표시에 쓸 수 있음. 변형 금지 |
| Vercel | [브랜드 파일](https://vercel.com/geist/brands)의 밝은 화면용 아이콘 | 허락 필요. 받은 허락에 따름 |
| Cloudflare | cloudflare.com의 사이트 아이콘 | [프레스 키트](https://www.cloudflare.com/press-kit/) |
| Supabase | [브랜드 파일](https://supabase.com/brand-assets)의 초록 아이콘 | 연동 표시에 쓸 수 있음. 변형 금지 |
| Sentry | [로고 도구](https://sentry.io/branding/)의 어두운 글리프 | 같은 페이지 |
| Figma | [브랜드 파일](https://www.figma.com/using-the-figma-brand/)의 색 있는 아이콘 | 연동 표시에 쓸 수 있음. 변형 금지 |
| Canva | canva.dev의 사이트 아이콘 | 공개된 조건을 확인하지 못함. 받은 허락에 따름 |
| Stripe | stripe.com의 사이트 아이콘 | [상표 사용](https://stripe.com/marks/legal). 연동 표시에 쓸 수 있음 |

## 꺼 둔 도구

계정, 권한, 결제, 비밀 키에 영향을 주는 도구는 연결해도 에이전트가 쓸 수 없습니다. 목록은 `packages/connectors/src/catalog/`의 각 항목에 있는 `off`이며, 켜는 화면은 없습니다.

| 서비스 | 끈 도구 |
|---|---|
| Stripe, Vercel, Cloudflare, 카카오톡 | 앱이 확인한 도구만 켜고 **나머지는 모두 끔**. 송금, 결제, 도메인 구매, 서버가 나중에 더하는 도구가 여기에 해당 |
| Cloudflare | 로그인할 때 결제, 도메인 등록, API 토큰, 멤버 권한을 요청하지 않음 |
| Canva | 영상 만들기, 사용 기록 보내기 |
| Supabase | 의견 보내기, 프로젝트 만들기·멈추기·되살리기, 비용 확인, 브랜치 변경, API 키 보기, 비밀 값 만들기, 노트북 실행(저장된 SQL이 승인 화면에 보이지 않음) |
| GitHub | 저장소 삭제, 저장소 규칙과 속성 변경, Copilot에 맡기기 |
| Sentry | 팀과 프로젝트 권한 변경, DSN(키) 보기와 변경, Seer 분석 |
| Atlassian | 권한·공개 범위·프로젝트 설정·크레딧을 쓰는 작업 |
| Notion | 에이전트 세션 시작과 조작, 스킬 설정 변경 |
| Figma | Weave(크레딧 사용), 작업 세션과 의견 보내기, 스킬 만들기 |

## 후보 중 뺀 것

| 후보 | 이유 |
|---|---|
| 네이버 검색 | [NAVER API 서비스 이용약관](https://developers.naver.com/products/intro/terms/terms.md/)의 검색 API 특약 2.3항이 **받은 데이터를 AI에 입력하는 것을 금지**합니다. 공식 MCP도 찾지 못했습니다. 약관이 바뀌거나 AI 사용을 허용하는 공식 상품이 나오면 다시 봅니다 |
| 카카오톡 메시지 API | 같은 일을 하는 공식 MCP(PlayMCP)가 있어 앱 등록이 필요한 API 대신 MCP를 씁니다 |
| 비공식 MCP | 사용자가 만든 네이버·카카오 MCP 등은 만든 곳을 보증할 수 없어 넣지 않습니다. 필요하면 연동 화면의 "직접 추가"를 씁니다 |

## 실제로 확인한 것

"확인함"은 실제 계정으로 연결해 조회까지 해 본 것입니다. 나머지는 공식 문서와 로그인 없는 연결 시험만 확인했고, 화면에 **확인 전**으로 보입니다.

| 서비스 | 연결 | 조회 | 승인 후 변경 | 방식 |
|---|---|---|---|---|
| Gmail | 확인함 | 확인함 | 확인함(본인에게 시험 메일) | claude.ai |
| Google Calendar, Google Drive | 확인함 | 확인함 | 확인 전 | claude.ai |
| Notion, Slack, Supabase, Figma, Canva | 확인함 | 확인함 | 확인함(거절하면 실행되지 않는 것도 확인) | claude.ai |
| Vercel | 확인함 | 확인함 | 변경 도구를 모두 꺼서 해당 없음 | claude.ai |
| Todoist | 확인함 | 확인함 | 확인 전 | claude.ai(폰에서 승인) |
| 나머지 9개 | 확인 전 | 확인 전 | 확인 전 | - |
