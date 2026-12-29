[https://tethercat.app](https://tethercat.app)

<img src="apps/site/public/landing/face-256.webp" width="96" alt="테더캣">

# 테더캣 · TetherCat

폰으로 시키면, 내 PC의 고양이가 일합니다. 밖에서 채팅으로 일을 맡기고 진행 상황을 보거나, 보내기 전에 내용을 확인하고 결과 파일을 받을 수 있습니다.

[한국어 소개](https://tethercat.app/ko/) · [English](https://tethercat.app/en/) · [설치 안내](https://tethercat.app/ko/install/)

## 실제 모습

USB로 연결한 안드로이드 앱에서 시연용 영수증 대화로 녹화했습니다. 받은 사람과 금액, 파일은 모두 예시이며 실제 메일을 발송하지 않습니다.

<img src="apps/site/public/landing/3-approve.webp" alt="시연용 경비표를 보내기 전에 받는 사람과 첨부 파일을 확인하는 화면" width="210">

[지시부터 결과까지 녹화 보기](apps/site/public/landing/demo.mp4)

## 할 수 있는 일

- 작업할 폴더를 고르고 파일 생성·편집과 변경 내역을 확인합니다.
- PC의 Chrome에서 웹사이트를 살펴보고 폰에서 작업 진행을 봅니다.
- 연결한 서비스에서 일정을 찾거나 메일을 준비합니다.
- 반복할 일을 예약하고 결과를 폰에서 확인합니다.

```mermaid
flowchart LR
    phone[폰 · 지시와 승인] <-->|암호화된 메시지| relay[중계 서버]
    relay <-->|암호화된 메시지| pc[내 PC · 작업과 대화 저장]
    pc <--> claude[Claude]
    pc --> files[선택한 폴더 · 브라우저 · 연동]
```

보내기·결제·삭제·게시에는 폰 승인이 필요합니다. 대화 원본은 PC에 저장합니다. 폰과 PC 사이의 내용은 종단 간 암호화되며, PC가 작업에 필요한 지시와 자료를 Claude에 전달합니다. Claude 로그인은 공식 실행 파일에서 진행합니다.

## 지원 기기

| 기기 | 시작 방법 |
| --- | --- |
| Windows 11 | 비공개로 전달받은 PC 설치 파일을 실행합니다. [PC 설치 안내](https://tethercat.app/ko/install/#windows) |
| Android 8 이상 | PC 앱의 ‘폰 연결’에서 QR을 엽니다. APK 설치 링크는 10분간 한 번만 사용할 수 있습니다. |
| iPhone·iPad, iOS 18.4 이상 | [웹 앱](https://app.tethercat.app/)을 Safari로 열고 홈 화면에 추가합니다. |
| macOS | 지원 예정 |

개인용 프로젝트입니다. 앱 설치 파일은 비공개이며 Anthropic의 공식 제품이 아닙니다.

## 개발 시작

Node.js 버전은 [.node-version](.node-version), pnpm 버전은 [package.json](package.json)의 `packageManager`를 따릅니다. 저장소 루트에서 실행합니다.

```sh
pnpm install --frozen-lockfile
pnpm --filter @tethercat/site dev
```

개발 서버에서 `/ko/`, `/en/` 및 각 언어의 `install/`을 열 수 있습니다.

```sh
pnpm check
pnpm build
```

| 위치 | 내용 |
| --- | --- |
| `apps/desktop`, `apps/mobile` | Windows PC 앱, 안드로이드·아이폰 화면 |
| `apps/relay`, `apps/site` | 중계 서버, 랜딩 페이지와 설치 안내 |
| `packages/` | 프로토콜과 연결, 작업 실행, 브라우저·서비스 연동, 디자인 시스템 |
| `e2e/` | 기기 간 통합 검사와 시연 녹화 |
| `docs/` | 설계, 운영 절차, 세션별 계획 |

[문서 목차](docs/README.md) · [구조와 데이터 흐름](docs/plan/architecture.md) · [개발 절차](CLAUDE.md) · [배포와 운영](docs/relay.md)

