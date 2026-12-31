<div align="center">

### [https://tethercat.app](https://tethercat.app)

<a href="https://tethercat.app"><img src="docs/images/readme/banner.webp" width="100%" alt="테더캣. 폰으로 시키면, 내 PC의 고양이가 일합니다"></a>

# 테더캣 · TetherCat

밖에서도 채팅 한 줄이면 됩니다.<br>
테더캣이 집에 있는 PC에서 파일을 정리하고 웹사이트를 살펴본 뒤, 결과를 폰으로 보여 줍니다.

**[소개](https://tethercat.app/ko/)** · **[English](https://tethercat.app/en/)** · **[설치 안내](https://tethercat.app/ko/install/)** · **[개발 문서](docs/README.md)**

<sub>개인 프로젝트이며 Anthropic의 공식 제품이 아닙니다.</sub>

</div>

<br>

## 영수증을 맡겨 봤습니다

<img src="docs/images/readme/screens.webp" width="100%" alt="앱 화면 네 장. 영수증 정리를 부탁하는 화면, 작업 진행 상황, 메일을 보내기 전 확인, 합계와 엑셀 파일이 담긴 결과">

<div align="center">
<sub>실제 앱 화면입니다. 대화와 숫자는 시연용이며 메일은 실제로 보내지 않았습니다. <a href="apps/site/public/landing/demo.mp4">녹화 영상 보기</a></sub>
</div>

<br>

## 이런 일을 맡길 수 있습니다

<table>
  <tr>
    <td align="center" valign="top" width="50%">
      <img src="docs/images/readme/cat-folder.webp" width="120" alt=""><br>
      <b>폴더 작업</b><br>
      <sub>고른 폴더의 파일을 읽고, 만들고, 고칩니다. 바뀐 부분을 비교하고 되돌릴 수 있습니다.</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <img src="docs/images/readme/cat-thinking.webp" width="120" alt=""><br>
      <b>웹사이트</b><br>
      <sub>PC의 Chrome을 열어 찾아보고 입력합니다. 그 화면을 폰에서 볼 수 있습니다.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%">
      <img src="docs/images/readme/cat-connectors.webp" width="120" alt=""><br>
      <b>연동</b><br>
      <sub>Gmail, Google Calendar, Notion, Slack 같은 서비스를 연결해 함께 씁니다.</sub>
    </td>
    <td align="center" valign="top" width="50%">
      <img src="docs/images/readme/cat-notification.webp" width="120" alt=""><br>
      <b>예약</b><br>
      <sub>정한 시각에 혼자 시작하고, 끝나면 폰으로 알려 줍니다.</sub>
    </td>
  </tr>
</table>

<br>

## 말은 폰에서, 일은 PC에서

<div align="center"><img src="docs/images/readme/cat-connect.webp" width="240" alt="PC와 폰을 케이블로 잇는 고양이"></div>

```mermaid
flowchart LR
    phone["📱 폰<br>지시와 승인"] <-->|암호화된 내용| relay["중계 서버<br>읽을 수 없음"]
    relay <-->|암호화된 내용| pc["🖥️ 내 PC<br>작업과 대화 저장"]
    pc <--> claude["Claude"]
    pc --> work["폴더 · Chrome · 연동"]
```

- **PC 앞에서는 PC 앱으로 이어 씁니다.** 폰과 같은 대화를 PC에서도 보고, 지시하고, 승인합니다.
- **되돌리기 어려운 일은 먼저 물어봅니다.** 메일 보내기, 결제, 삭제, 게시는 폰이나 PC 앱에서 허용해야 실행합니다.
- **대화는 내 PC에 저장합니다.** 폰과 PC가 주고받는 내용은 종단 간 암호화합니다. 지시와 작업에 필요한 내용은 Claude에 전달됩니다.
- **비밀번호는 Claude에 보내지 않습니다.** 웹사이트 비밀번호는 폰이나 PC 앱에 입력하면 PC가 직접 채웁니다.
- **Claude 로그인은 공식 실행 파일에서 합니다.** 앱이 로그인 토큰을 읽거나 전달하지 않습니다.

<br>

## 지원 기기

| 기기 | 필요한 버전 | 시작하는 방법 |
| :-- | :-- | :-- |
| **Windows PC** | Windows 11 | [설치 페이지](https://tethercat.app/ko/install/#windows)에서 설치 파일을 받아 실행합니다. PC를 등록할 때 등록 키가 필요합니다. |
| **맥** | macOS 13 이상, Apple 칩(M1 이상) | [설치 페이지](https://tethercat.app/ko/install/#macos)에서 DMG를 받아 설치하고, 처음 열 때 시스템 설정에서 허용합니다. 등록 키가 필요합니다. |
| **안드로이드** | Android 8 이상 | [설치 페이지](https://tethercat.app/ko/install/#android)나 PC 앱의 ‘폰 연결’에 나온 QR로 APK를 받습니다. |
| **아이폰, 아이패드** | iOS 18.4 이상 | Safari에서 [웹 앱](https://app.tethercat.app/)을 열어 홈 화면에 추가합니다. |

<br>

## 개발

Node.js 버전은 [.node-version](.node-version), pnpm 버전은 [package.json](package.json)의 `packageManager`를 따릅니다.

```sh
pnpm install --frozen-lockfile
pnpm --filter @tethercat/site dev   # 랜딩 페이지: http://localhost:5175/ko/
pnpm check                          # 형식, lint, 타입, 단위 테스트
pnpm build                          # 전체 빌드
```

PC 앱은 Windows와 맥에서 개발할 수 있습니다. `pnpm dist:desktop`은 실행한 운영체제의 설치 파일을 만듭니다. 앱과 중계 서버를 실행하는 명령은 [CLAUDE.md](CLAUDE.md#명령)에 있습니다.

<details>
<summary><b>폴더 구조</b></summary>

| 위치 | 내용 |
| :-- | :-- |
| `apps/desktop` | Windows와 맥의 PC 앱 (Electron) |
| `apps/mobile` | 안드로이드 앱과 아이폰 웹 앱 |
| `apps/relay` | 폰과 PC를 잇는 중계 서버 |
| `apps/site` | 랜딩 페이지와 설치 안내 |
| `apps/storybook` | 디자인 시스템 보기 |
| `packages/` | 언어, 프로토콜, 연결과 암호화, 작업 실행, 브라우저, 연동, 채팅 화면, 디자인 시스템 |
| `e2e/` | 폰, 중계 서버, PC를 함께 돌리는 통합 테스트와 시연 녹화 |
| `docs/` | 설계, 운영 절차, 세션별 계획 |

</details>

**더 읽기:** [문서 목차](docs/README.md) · [구조와 데이터 흐름](docs/plan/architecture.md) · [중계 서버 운영](docs/relay.md) · [배포](docs/release.md)

## 사용과 권리

혼자 쓰려고 만든 프로젝트라 **지원을 제공하지 않고 외부 기여도 받지 않습니다.** 코드는 살펴볼 수 있도록 공개하며, 라이선스를 정하지 않아 모든 권리를 보유합니다. 글꼴과 외부 코드는 각자의 라이선스를 따릅니다. 취약점은 [SECURITY.md](SECURITY.md)의 방법으로 알려 주세요.

<sub>글꼴: 제목 [학교안심 둥근미소](https://cdn.jsdelivr.net/gh/projectnoonnu/2408-5@1.0/HakgyoansimDunggeunmisoTTF-B.woff2) © KERIS, 본문 [Pretendard](apps/site/public/landing/Pretendard-LICENSE.txt)</sub>
