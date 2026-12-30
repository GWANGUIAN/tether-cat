# 0027. 폰에서 끝내는 직접 로그인과 GitHub

- **상태:** 채택 (2026-12-31, S24b)
- **앞선 결정:** [0013](0013-connectors.md), [0016](0016-connector-catalog.md), [0025](0025-connector-approval.md)

## 결정

**GitHub는 기기 코드(RFC 8628)로 로그인합니다.** 테더캣의 공개 클라이언트 ID를 목록에 넣었고 비밀번호는 만들지 않았습니다. 사용자는 앱을 등록하지 않고, 화면에 보인 코드를 GitHub에 넣습니다. 폰, PC, 아이폰 웹 앱에서 모두 됩니다.

**안드로이드의 직접 로그인은 App Links로 앱에 돌아옵니다.** 돌아오는 주소는 `https://app.tethercat.app/connect`입니다. 안드로이드가 `assetlinks.json`으로 앱의 서명을 확인하므로 다른 앱이 가로챌 수 없습니다.

- 승인 화면은 Chrome으로 엽니다. 삼성 인터넷(31.0)은 돌아오는 주소를 앱에 넘기지 않고 직접 열었고, Chrome(159)은 서버의 이동과 스크립트의 이동 모두 앱으로 넘겼습니다(Galaxy S20+). Chrome이 없으면 기본 브라우저로 엽니다.
- PC가 `state`와 PKCE를 만듭니다. 검증 값은 PC 밖으로 나가지 않아, 코드만으로는 토큰을 받을 수 없습니다.
- 폰은 자신이 시작한 `state`의 답만 한 번, 로그인을 시작한 PC로만 보냅니다. `state`는 메모리에만 있어, 그사이 앱이 종료되면 다시 연결해야 합니다.
- PC도 `state`, `iss`, 한 번만 받기, 5분 제한을 다시 확인합니다.

**코드와 주소는 이벤트와 `snapshot`에 넣지 않습니다.** 폰은 `connector.link`로, PC 화면은 IPC로 따로 읽습니다.

**이전 폰에는 새 방식을 보이지 않습니다.** `openOn`은 그대로 두고 `phoneSignIn`을 더해 알립니다(7.3).

## 폰에서 직접 로그인할 수 있는 서비스

돌아오는 주소로 실제 자동 등록을 시험했습니다(2026-12-31).

| 결과 | 서비스 |
|---|---|
| 받음 | Notion, Linear, Atlassian, Todoist, Airtable, Cloudflare, Supabase, Sentry, Stripe |
| 거부함 | 카카오톡, Vercel, Canva. 폰에서는 claude.ai로 연결하고, 직접 로그인은 PC에서 함 |

## 쓰지 않은 방법

| 방법 | 이유 |
|---|---|
| 앱 전용 주소(`tethercat://`) | 다른 앱이 같은 주소를 등록해 가로챌 수 있음 |
| 웹페이지가 코드를 받아 넘기기 | [ADR 0025](0025-connector-approval.md)와 같은 이유. 앱이 받지 못해 열린 `/connect`에는 스크립트가 없고 PC에서 연결하라고 안내만 함 |
| 아이폰 웹 앱의 직접 로그인 | 웹 앱은 주소를 받을 수 없음. 코드 로그인은 됨 |

## 남은 한계

- 기기 코드는 다른 사람이 보낸 코드를 넣게 속일 수 있습니다. 화면에 내가 시작한 연결의 코드만 넣으라고 적습니다.
- Chrome에 로그인해 두지 않은 서비스는 다시 로그인해야 합니다. Chrome이 없는 폰에서는 앱으로 돌아오지 못할 수 있습니다.
- 디버그 서명은 `assetlinks.json`에 없습니다. 디버그 앱은 `adb shell pm set-app-links --package com.tethercat.app.debug 1 app.tethercat.app`으로 시험합니다.
- 안드로이드는 설치할 때 `assetlinks.json`을 확인합니다. 웹 앱보다 폰 앱이 먼저 배포되면 확인에 실패합니다. 지금의 `release.yml`은 웹 앱을 배포한 뒤 새 버전을 발표하므로 이 순서를 바꾸지 않습니다.
