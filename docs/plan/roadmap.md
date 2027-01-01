# 로드맵

## 세션 순서

상태: `대기` → `진행` → `PR` → `완료`(병합됨). 일부 항목이 남으면 `완료*`로 쓰고 미확인 항목에 적습니다.

| 세션 | 제목 | 선행 | 상태 | PR |
|---|---|---|---|---|
| [S01](sessions/S01.md) | 기반 | - | 완료 | [1](https://github.com/GWANGUIAN/tether-cat/pull/1) |
| [S02](sessions/S02.md) | 디자인 시스템 1 | S01 | 완료 | [4](https://github.com/GWANGUIAN/tether-cat/pull/4) |
| [S03](sessions/S03.md) | 디자인 시스템 2 | S02 | 완료 | [12](https://github.com/GWANGUIAN/tether-cat/pull/12) |
| [S04](sessions/S04.md) | 프로토콜·암호화 | S01 | 완료 | [5](https://github.com/GWANGUIAN/tether-cat/pull/5) |
| [S05](sessions/S05.md) | 중계 서버 | S04 | 완료 | [8](https://github.com/GWANGUIAN/tether-cat/pull/8) |
| [S06](sessions/S06.md) | PC 앱 기반 | S03, S05 | 완료 | [13](https://github.com/GWANGUIAN/tether-cat/pull/13) |
| [S07](sessions/S07.md) | 에이전트 엔진 | S06 | 완료 | [14](https://github.com/GWANGUIAN/tether-cat/pull/14) |
| [S08](sessions/S08.md) | 앱 기반·페어링 | S05, S07 | 완료 | [15](https://github.com/GWANGUIAN/tether-cat/pull/15) |
| [S09](sessions/S09.md) | 채팅 핵심 → **M1 외부망 채팅** | S08 | 완료 | [16](https://github.com/GWANGUIAN/tether-cat/pull/16) |
| [S10](sessions/S10.md) | 진행·결과 화면 | S09 | 완료 | [19](https://github.com/GWANGUIAN/tether-cat/pull/19) |
| [S11](sessions/S11.md) | 승인·폴더 작업 | S10 | 완료 | [22](https://github.com/GWANGUIAN/tether-cat/pull/22) |
| [S11b](sessions/S11b.md) | PC 앱 마무리·앱 이름 | S11 | 완료 | [23](https://github.com/GWANGUIAN/tether-cat/pull/23) |
| [S12](sessions/S12.md) | 브라우저 작업 → **M2 PoC 시나리오** | S11 | 완료 | [25](https://github.com/GWANGUIAN/tether-cat/pull/25) |
| [S12b](sessions/S12b.md) | 도메인·아이폰 웹 앱 | S11b, S12 | 완료* | [27](https://github.com/GWANGUIAN/tether-cat/pull/27) |
| [S12c](sessions/S12c.md) | 내 정보 | S12b | 완료* | [30](https://github.com/GWANGUIAN/tether-cat/pull/30) |
| [S13](sessions/S13.md) | 연동 기반·구글 | S11 | 완료* | [29](https://github.com/GWANGUIAN/tether-cat/pull/29) |
| [S14](sessions/S14.md) | 연동 확장 | S13 | 완료* | [32](https://github.com/GWANGUIAN/tether-cat/pull/32), [34](https://github.com/GWANGUIAN/tether-cat/pull/34) |
| [S15](sessions/S15.md) | 푸시·백그라운드 | S12b | 완료* | [31](https://github.com/GWANGUIAN/tether-cat/pull/31) |
| [S16](sessions/S16.md) | 편의 기능 | S12 | 완료* | [33](https://github.com/GWANGUIAN/tether-cat/pull/33) |
| [S17](sessions/S17.md) | 자동화 | S15, S16 | 완료* | [35](https://github.com/GWANGUIAN/tether-cat/pull/35) |
| [S18](sessions/S18.md) | 배포·마무리 → **M3 1.0** | S01~S17 | 완료* | [36](https://github.com/GWANGUIAN/tether-cat/pull/36) |
| [S19](sessions/S19.md) | 랜딩 페이지·README | S18 | 완료* | [38](https://github.com/GWANGUIAN/tether-cat/pull/38) |
| [S20](sessions/S20.md) | 저장소 공개 | S19 | 완료* | [41](https://github.com/GWANGUIAN/tether-cat/pull/41), [47](https://github.com/GWANGUIAN/tether-cat/pull/47) |
| [S21](sessions/S21.md) | macOS 앱 | S20 | 완료* | [43](https://github.com/GWANGUIAN/tether-cat/pull/43) |
| [S22](sessions/S22.md) | macOS 배포·랜딩 반영 | S21 | 완료* | [48](https://github.com/GWANGUIAN/tether-cat/pull/48), [49](https://github.com/GWANGUIAN/tether-cat/pull/49) |
| [S22b](sessions/S22b.md) | 채팅 화면 공유 | S20 | 완료* | [51](https://github.com/GWANGUIAN/tether-cat/pull/51) |
| [S23](sessions/S23.md) | PC 채팅 | S22, S22b | 완료* | [53](https://github.com/GWANGUIAN/tether-cat/pull/53), [54](https://github.com/GWANGUIAN/tether-cat/pull/54) |
| [S24](sessions/S24.md) | 연동 바로 연결 | S23 | 완료* | [57](https://github.com/GWANGUIAN/tether-cat/pull/57) |
| [S24b](sessions/S24b.md) | 폰에서 직접 로그인·GitHub | S24 | PR | [63](https://github.com/GWANGUIAN/tether-cat/pull/63) |
| [S25](sessions/S25.md) | 여러 PC 연결 | S24 | 완료* | [59](https://github.com/GWANGUIAN/tether-cat/pull/59) |
| [S26](sessions/S26.md) | 언어 패키지 분리 | 1.3.1 배포 | PR | [73](https://github.com/GWANGUIAN/tether-cat/pull/73) |
| [S27](sessions/S27.md) | 승인 요청 줄이기 | S26 | PR | [77](https://github.com/GWANGUIAN/tether-cat/pull/77) |

## 진행 방법

- 브랜치, 버전, 태그, 배포는 [release.md](../release.md)를 따릅니다. 세션 PR에서는 버전을 올리지 않습니다.
- 번호 순서대로 진행하는 것이 가장 단순합니다. S21과 S22는 맥북에서 진행합니다. S22b, S23, S24, S24b, S25는 Windows PC에서 진행합니다. S25의 두 번째 PC는 맥북입니다.
- **동시에 진행할 수 있는 묶음:** `S02→S03`과 `S04→S05`, `S11b`와 `S12`, `S12b→S12c`와 `S13→S14`, `S21→S22`와 `S22b`. 각각 별도 worktree를 쓰고, 나중에 병합하는 쪽이 `main`을 받아 검사를 다시 실행합니다.
- 한 세션에서 끝내기 어려우면 완료 기준을 낮추지 말고 동작하는 단위로 나눕니다. 남은 일은 `S09b`처럼 세션 문서와 상태표에 추가하고 다음 세션보다 먼저 진행합니다.
- 병합 순서와 관계없이 `main`은 항상 `pnpm check`를 통과해야 합니다.

## 미확인 항목

실기기, 계정, 외부 서비스가 없어 확인하지 못한 완료 기준을 적습니다. 확인하면 지웁니다.

- **S27:** 실제 Claude로 `알아서 진행`을 쓰는 것(`pnpm e2e:claude`)과 안드로이드·아이폰 실기기의 승인 카드는 확인하지 못했습니다. 실제 `claude` 실행 파일을 정해진 답만 하는 서버에 이은 시험과 화면 테스트는 통과했습니다(2027-01-01).
- **S26:** Windows 앱과 안드로이드 실기기에서 바뀐 문구가 그대로 보이는지는 확인하지 못했습니다. 맥의 실제 앱(`test:app`)과 WebKit 통합 테스트는 통과했습니다(2026-12-31).
- **앱의 영어(1.3.1):** 아래는 아직 확인하지 못했습니다(2026-12-31).
  - 맥 앱의 메뉴, 메뉴 막대, 터미널 로그인의 영어: 맥북이 필요합니다.
  - 아이폰 실기기의 영어 푸시, Safari에서 고른 영어가 홈 화면의 앱으로 이어지는 것: 시험할 아이폰이 없습니다.
- **S24b:** 아래는 아직 확인하지 못했습니다. 확인한 것은 [S24b](sessions/S24b.md)의 결과에 있습니다(2026-12-31).
  - 배포한 앱의 App Links: 웹 앱과 폰 앱을 함께 배포한 뒤 `adb shell pm get-app-links com.tethercat.app`이 `verified`인지 봅니다. 지금은 디버그 앱의 설정을 직접 바꿔 시험했습니다.
  - Chrome이 없는 폰, Notion 외의 서비스를 폰에서 직접 로그인하기
- **S25:** 아래는 아직 확인하지 못했습니다. 안드로이드 실기기에서 시험용 PC와 로컬 중계 서버로 확인한 것은 [S25](sessions/S25.md)의 시험 결과에 있습니다(2026-12-30).
  - 실제 맥북과 Windows의 PC 앱을 한 폰에 연결하기, 실제 Claude로 양쪽 승인: 등록 키와 Claude 로그인이 필요합니다([직접 할 일](manual-tasks.md#여러-pc-연결-s25)).
  - 실제 푸시(FCM): PC의 ID를 넣는 중계 서버는 1.2.0으로 배포했습니다(2026-12-30). 실기기에서는 푸시를 눌렀을 때와 같은 인텐트를 보내 확인했습니다. 지운 PC의 알림이 오지 않는 것도 단위 테스트로만 확인했습니다.
  - TalkBack으로 직접 듣기: 버튼의 이름과 상태는 접근성 트리로만 확인했습니다.
  - 아이폰 실기기: 시험할 아이폰이 없습니다. WebKit 통합 테스트는 통과했습니다.
- **S24:** 아래는 아직 확인하지 못했습니다. 확인한 것은 [S24](sessions/S24.md)의 시험 결과에 있습니다(2026-12-30).
  - 로그인이 풀린 claude.ai 커넥터의 재연결, 실제로 다른 Claude 계정의 브라우저, 로그인한 PC 브라우저의 화면
  - 맥에서 브라우저가 앞에 나오지 않는 문제(작업 7번): 맥북이 필요합니다. 원인은 아직 모릅니다. 열렸다고 단정하던 안내를 없애고 "브라우저 다시 열기"와 화면 잠금 안내를 더했습니다.
  - 아이폰 실기기와, Claude 앱이 있는 안드로이드에서 링크가 열리는 모습
- **S23:** 아래는 아직 확인하지 못했습니다. Windows에서 자동 테스트와 실제 앱, 안드로이드 실기기는 시험용 실행기로 확인했습니다(2026-12-29).
  - macOS의 PC 채팅: 단축키(`⌘`), 한글 조합 중 Enter, 알림, 파일 끌어다 놓기, "Finder에서 보기", `pnpm check`와 `test:app`
  - 아이폰 실기기의 채팅: 시험할 아이폰이 없습니다. WebKit 통합 테스트는 통과했습니다.
  - 실제 Claude와 연결한 PC 채팅, 실제 Windows 알림을 눌러 방 열기, 내레이터로 듣기: [직접 할 일](manual-tasks.md)로 남겼습니다.
- **S22b:** 아이폰 실기기의 채팅 스크롤, 승인, 파일 공유는 시험할 아이폰이 없어 확인하지 못했습니다. WebKit 통합 테스트(`e2e:web`)는 통과했습니다. 안드로이드 실기기는 시험용 실행기로 모두 확인했습니다(2026-12-29).
- **S22:** 아래는 아직 확인하지 못했습니다. 로컬 중계 서버와 R2, 시험용 서명 키로 만든 1.0.0과 1.0.1의 실제 앱으로 발표 전 거부, 공개 다운로드의 해시, 새 버전 확인, 변조한 DMG 거부, 종료와 백업 뒤 DMG 열기, 앱을 바꾼 뒤 다시 등록하지 않고 연결되는 것을 확인했습니다. 키체인은 가짜를 썼습니다(2026-12-29).
  - `Release`의 맥 작업과 staging, production 배포: `main`에 병합해야 실행할 수 있습니다.
  - 브라우저로 받은 앱의 첫 실행 허용, 등록, Claude 로그인, 폰 연결: 맥의 암호와 등록 키가 필요합니다([직접 할 일](manual-tasks.md#맥북과-apple-s21-s22)).
  - 업데이트한 뒤 실제 키체인의 비밀 값과 폴더 권한: 맥 앱을 두 번 배포해야 확인할 수 있습니다.
- **S21:** 아래는 아직 확인하지 못했습니다. macOS 26.6.2(M1 Pro)에서 `pnpm check`, `e2e`, `test:app`, DMG의 Claude 해시와 서명, 링크·대소문자·한글 자모로 폴더 보호 우회, 창 버튼·메뉴·종료를 확인했습니다. 강제 종료는 로그인하던 Claude와 Chrome으로 확인했습니다(2026-12-29).
  - **Windows에서 다시 확인할 것**(다음 `v*` 배포 전 필수): 아래 인수인계의 목록
  - 등록 키와 Claude 로그인이 필요한 것: 외부망에서 폰 연결, 폴더 작업과 승인, 브라우저 작업, 연동 1개, 예약, 작업 중 강제 종료([직접 할 일](manual-tasks.md#맥북과-apple-s21-s22))
  - macOS가 묻는 창에서 폴더 권한이나 키체인을 실제로 거부하기: 거부와 무응답은 단위 테스트로만 확인했습니다.
  - 로그인 시 열기, 로그아웃과 재시동, 터미널 로그인, 보이스오버, 메뉴 막대 아이콘을 직접 보기, 실제 잠자기 방지
- **S20:** 아래는 아직 확인하지 못했습니다. 저장소를 공개한 뒤 보호 설정 15개, `deploy` 환경으로 옮긴 비밀 값과 staging 배포, 로그인 없이 보이는 메일과 Release, 표준 macOS 실행과 요금 0을 확인했습니다(2026-12-29).
  - `deploy` 환경에 다시 등록한 서명 키: 1.2.0의 안드로이드 앱이 쓰던 앱 위에 업데이트되는지 폰에서 확인합니다. `v*` 태그 배포와 production 승인은 1.2.0에서 확인했습니다(2026-12-30).
  - 실제 외부 PR, 검사가 실패한 PR의 병합, 태그 이동 시도: 설정이 켜진 것만 확인했습니다.
  - 전용 비밀 값 검색 도구(gitleaks)로는 검사하지 않았습니다. 직접 만든 규칙으로 전체 커밋, PR 글, 로그를 검사했고 GitHub의 비밀 값 검색 결과는 0건입니다.
- **S19:** 아래는 아직 확인하지 못했습니다. 폭 320~1920px과 폰 가로 화면, 움직임 줄이기, 스크립트 끔, 글자 200%, 기기별 버튼, 언어 이동, 자동 접근성 검사는 Chromium으로 확인했습니다. 안드로이드 실기기(Chrome)에서 스크롤 프레임 간격은 중앙값 16.6ms, 95% 16.7ms였고 영상은 201프레임 중 1프레임이 빠졌습니다. 모바일 Lighthouse는 성능 98(한국어)·99(영어), 접근성 100, LCP 2.4초 이하, CLS 0입니다(2026-12-29). 실기기 측정은 제목 글꼴을 바꾸기 전 값입니다.
  - PC의 QR을 폰 카메라로 찍어 열기: 주소가 `https://tethercat.app/`이라 production에 배포한 뒤에 확인합니다. README 맨 위의 링크도 그때부터 새 화면을 엽니다.
  - 실제 아이폰의 화면과 버튼, 화면 낭독기(TalkBack, VoiceOver)로 직접 듣기
  - 배포한 중계 서버에서 일회용 링크로 APK 받기: 링크 없음과 만료 화면만 확인했습니다.
- **S18:** 아래는 아직 확인하지 못했습니다. `v1.0.0`을 production에 배포하고 발표했고, 중계 서버의 암호화된 왕복과 두 웹 화면을 [확인했습니다](https://github.com/GWANGUIAN/tether-cat/actions/runs/52462410471). 로컬 중계 서버와 R2에서 설치 파일의 업로드·발표·보관 개수, 일회용 링크(재사용·만료·링크 없음), 등록되지 않은 기기 거부를 확인했습니다. 안드로이드 실기기(디버그 앱)에서 변조한 APK 거부, 정상 APK의 해시·서명 확인, 설치 허용 화면, `adb`로 새 버전을 설치한 뒤의 연결과 대화 유지를 확인했습니다(2026-12-29).
  - 설치한 PC 앱이 실제로 새 버전으로 바뀌는 것: 쓰고 있는 앱을 덮어쓰므로 시험하지 않았습니다. 확인과 거부 규칙은 단위 테스트로 확인했습니다.
  - 폰의 설치 허용을 켜고 설치 화면에서 업데이트를 누르는 것, 새 폰이 PC의 QR로 설치하고 연결하는 것
  - 아이폰 실기기의 버전 교체. WebKit 시험(`e2e:web`)만 통과했습니다.
  - 다른 Windows 계정에서 설명서만 보고 설치하기, 24시간 실행(`node scripts/watch-app.mjs`). 대신 PC 연결 12개를 약 1분 동안 계속 끊어 모두 다시 이어지는 것만 봤고, 긴 시간의 메모리는 모릅니다. 그 전에 실제 Electron으로 한 첫 시험은 8번째 끊김 뒤 40초 안에 다시 연결되지 않아 실패했습니다. 같은 시험을 다시 했을 때는 재현되지 않았고 원인은 찾지 못했습니다

- **S17:** 아래는 아직 확인하지 못했습니다. 예약의 시각·중복·놓친 실행·재시작은 가짜 시계로, 승인은 `e2e`와 PC 앱 코드로, 절전 방지와 백업·복원은 실제 Electron(`test:app`)으로 확인했습니다. 에이전트는 시험용 실행기를 썼습니다(2026-12-29).
  - 설치한 PC 앱과 PC를 다시 시작한 뒤의 예약 실행: PC 재시작은 사용자가 직접 해야 합니다([직접 할 일](manual-tasks.md#자동화-s17)).
  - 실제로 PC가 잠들지 않는지: Electron이 절전을 막고 푸는 것까지만 확인했습니다. Windows의 절전 시간을 기다려 보지는 않았습니다.
  - 실제 Claude가 채팅에서 예약 도구를 부르는 것, 안드로이드와 아이폰 실기기의 예약·내보내기 화면
- **S16:** 완료 기준은 모두 확인했습니다. 안드로이드 실기기(S20+)와 실제 Claude로 사진·PDF 질문, 큰 파일의 끊김·이어 보내기·취소, 음성 인식과 권한 거부, 갤러리와 파일 앱에서 공유, 사용량 표시, 검색 이동, 방 삭제를 확인했습니다. PC는 시험용 실행기를 썼습니다(2026-12-29). 아래는 아직 확인하지 못했습니다.
  - 첨부의 "사진 찍기"로 실제 촬영하기, 설치한 PC 앱에서 전체 흐름([직접 할 일](manual-tasks.md#편의-기능-s16))
  - 아이폰 실기기: 사진과 파일 첨부, 키보드 받아쓰기
- **S15:** 아래는 아직 확인하지 못했습니다. 안드로이드 실기기와 실제 FCM으로 최근 앱에서 지운 상태와 화면이 꺼진 상태의 수신, 승인 카드로 이동해 작업 계속, 보고 있는 방의 알림 없음, 공유한 글, 권한 거부, 잠긴 상태의 알림·공유 진입을 확인했습니다. PC는 시험용 실행기를 썼습니다(2026-12-29).
  - 아이폰 실기기 전체: 홈 화면 앱을 닫고 화면을 끈 상태의 수신과 이동, 알림 거부와 Safari 탭의 안내, 아이콘의 개수, 패스키 잠금. 시험할 아이폰(iOS 18.4 이상)과 배포된 staging이 필요합니다.
  - 안드로이드에서 지문이나 기기 암호로 잠금을 실제로 푸는 것: 본인이 직접 해야 합니다. 인증 창이 뜨는 것과 취소하면 잠긴 채인 것까지 확인했습니다.
  - 잠금 화면에서 알림 누르기, 설치한 PC 앱과 실제 Claude로 알림 받기
- **S12c:** 아래는 아직 확인하지 못했습니다. 등록, 수정, 삭제는 안드로이드 실기기(Galaxy S20+, 디버그 앱)와 WebKit에서, 연결은 로컬 중계 서버, 예약 양식은 로컬 테스트 사이트와 실제 Claude로 통과했습니다(2026-12-29).
  - 실제 아이폰: S12b와 같은 이유로 남겨 둡니다.
  - 실제 예약 사이트: 값과 형식이 맞는지 사용자가 처음 쓸 때 확인합니다.
- **S14:** 새 연동 16개 중 Notion, Slack, Vercel, Supabase, Figma, Canva는 실제 계정으로 연결과 조회를 확인했습니다(2026-12-29). 나머지 10개는 공식 문서와 로그인 없는 연결 시험만 확인했고 화면에 "확인 전"으로 보입니다.
  - Notion, Slack, Supabase, Figma, Canva는 거절하면 실행되지 않고 승인하면 한 번 실행되는 것도 실제 계정으로 확인해 완료 기준을 채웠습니다. PC의 앱 코드로 시험했고, 실제 폰에서 승인하는 것은 S13의 항목과 함께 확인합니다.
  - GitHub(앱 등록), Cloudflare(직접 로그인), 카카오톡(PlayMCP)의 실제 계정: 사용자의 준비가 필요합니다([직접 할 일](manual-tasks.md#연동-서비스-s14)).
  - PlayMCP의 실제 도구 이름: 공식 문서에 전체 목록이 없습니다. 연결한 뒤 `catalog/kakaotalk.ts`와 비교합니다.
- **S13:** 아래는 아직 확인하지 못했습니다. Gmail 검색, Calendar 조회, Drive 검색, 승인을 거절하면 보내지 않음, 승인하면 본인에게 시험 메일이 발송됨은 실제 계정으로, 나머지는 가짜 MCP·로그인 서버와 `e2e`로 확인했습니다(2026-12-29).
  - 실제 폰에서 연결하고 승인하기: PC 앱과 폰 앱을 새로 설치해야 합니다.
  - 구글에 직접 로그인하는 방식: Google Cloud 클라이언트가 필요합니다.
- **S12b:** 아래는 아직 확인하지 못했습니다. `pnpm check`, `e2e:web`, WebKit 화면 테스트, PC 앱 `test:app`, 안드로이드 실기기 연결은 PC에서 통과했습니다(2026-12-29).
  - 실제 아이폰의 홈 화면 앱: 시험할 아이폰이 없어 완료 기준 중 아이폰 실기기 항목은 아이폰을 구할 때까지 남겨 둡니다. 안드로이드의 Chrome 결과로 대신하지 않습니다.
  - staging 웹 앱 배포와 `pnpm smoke:web`, 아이폰 크기 스크린샷: `main`에 병합하면 자동 배포됩니다.
  - 기존 PC·폰을 새 중계 주소로 옮기기([relay.md](../relay.md#기기를-새-주소로-옮기기))
- **S11b:** 아래는 자동 조작으로 확인할 수 없어 직접 확인이 필요합니다.
  - 트레이 아이콘을 마우스로 왼쪽, 오른쪽 클릭하기. 메뉴 항목은 개발 실행에서 코드로 메뉴를 띄워 눌러 봤습니다.
  - 트레이 메뉴의 "테더캣 열기"와 "Windows 시작 시 실행" 누르기. 시작 시 실행은 설정 화면에서 확인했습니다.
  - 내레이터로 상단바 버튼 읽기, 배율이 서로 다른 모니터 사이로 창 옮기기, 작업 표시줄에 고정한 아이콘

## 인수인계 메모

최근 세션을 위에 적습니다. 코드나 PR에서 알 수 있는 내용은 빼고, 다음 세션이 모르면 실수할 내용만 5줄 이내로 씁니다.

### S27 (2027-01-01)

- 도구가 승인받았는지는 `execute(by)`의 `by === 'user'`로 확인합니다. `rule`은 묻지 않고 지나온 것이라 승인으로 다루면 안 됩니다.
- 자동으로 실행할 명령을 더할 때는 `packages/agent/src/commands/`의 표에 프로그램과 옵션을 함께 적습니다. 모르는 옵션은 물어야 하므로 프로그램 이름만 허용하지 않습니다.
- 새 도구에 `grantTarget`을 넣으면 묶어 허용할 수 있습니다. 대상이 달라도 `id`가 같으면 허용이 번집니다.
- 새 채팅의 기본값이 `auto`입니다. 승인을 시험하는 테스트는 권한을 `ask`로 정하고 시작합니다.

### S26 (2026-12-31)

- 문구는 쓰는 곳의 `src/messages/ko.json`과 `en.json`에 적고 `t('기능.내용')`으로 씁니다. `tr`과 `plural`은 없앴습니다([ADR 0029](../adr/0029-app-language.md)).
- S26 전에 만든 브랜치에 `tr`이 있으면 `main`을 받은 뒤 문구를 JSON으로 옮깁니다. 남아 있으면 타입 오류가 납니다.
- 키는 글자로 바로 적습니다. 변수로 만들면 `check:text`가 쓰는 곳을 찾지 못해 실패합니다.
- 언어마다 넣는 값이 다르거나 영어에 한국어가 들어가는 문구는 `scripts/check-text.mjs`의 예외에 이유와 함께 적습니다.

### 앱의 영어 (2026-12-31, 세션 밖)

- `start-language.ts`보다 먼저 다른 파일을 불러오면 그 파일의 문구만 한국어로 남습니다([ADR 0029](../adr/0029-app-language.md)).
- 테스트는 한국어로 실행됩니다. 두 앱의 `언어 (Language)`는 어느 언어에서든 찾을 수 있게 두 언어로 적습니다.
- 바뀐 점은 `CHANGELOG.en.md`에도 적습니다. 없으면 `Release`가 첫 단계에서 멈춥니다.

### S24b (2026-12-31)

- 앱으로 돌아오는 로그인은 `platform.login.open`으로만 엽니다. `openLink`로 열면 기본 브라우저가 삼성 인터넷인 폰에서 앱으로 돌아오지 못합니다.
- `/connect`와 `assetlinks.json`은 웹 앱(`apps/mobile/web/login-page.ts`)과 함께 배포됩니다. 서명 키나 패키지 이름을 바꾸면 이 파일도 고칩니다.
- 디버그 앱은 설치할 때마다 `adb shell pm set-app-links --package com.tethercat.app.debug 1 app.tethercat.app`을 해야 주소를 받습니다.
- 연동에 직접 로그인을 더하면 돌아오는 주소를 받는지 먼저 등록해 보고 `returnsToApp`을 넣습니다. 이전 폰을 위해 `openOn`에는 `phone`을 넣지 않습니다.

### S25 (2026-12-30)

- 폰의 화면은 받은 `pc`나 `client`로만 요청합니다. `session`에서 고른 PC를 다시 읽으면 전환 중에 다른 PC로 갈 수 있습니다. S24b의 로그인도 시작한 `client`를 끝까지 씁니다.
- 이벤트나 카드의 형식을 바꾸면 `cache-reader.test.ts`가 실패합니다. 값만 고치지 말고 `CACHE_VERSION`을 올릴지 정합니다. 프로토콜 부 버전만 올릴 때는 그대로 둡니다.
- 배포한 아이폰 웹 앱을 S25 이전으로 되돌리면 연결이 지워집니다. 고쳐서 새로 배포합니다.
- 실기기에서 업데이트를 시험할 때는 임시 worktree에서 `applicationIdSuffix`를 바꿔 이전 버전과 새 버전을 빌드합니다. 디버그 앱의 연결을 지우지 않아도 됩니다.

### S24 (2026-12-30)

- 승인 주소는 `connector.link`의 답으로만 폰에 갑니다. `snapshot`, 이벤트, 오류 문구에 넣지 않습니다. 새 요청이 값을 돌려주면 중복 실행 기록에서 빼는 목록에 꼭 넣습니다.
- 승인 주소는 Claude 명령의 출력에서 읽습니다. SDK를 올리면 `claude-approval-link.ts`와 실제 출력을 비교합니다. 형식이 바뀌어도 오류 없이 대안 주소로 넘어가므로 테스트만으로는 알 수 없습니다.
- 연동을 더하면 `packages/ui`에 같은 `id`의 공식 아이콘도 넣습니다. 빠지면 PC 앱의 테스트가 실패합니다.

### S23 (2026-12-29)

- 설명서, README, 랜딩 페이지는 **PC 채팅을 배포한 뒤 병합할 PR**로 나눴습니다. 먼저 병합하면 아직 받을 수 없는 기능이 공개됩니다.
- 승인 카드를 PC에 더하거나 고칠 때는 허용 버튼에 `data-allows`가 있어야 `ApprovalGuard`가 막습니다. 빠뜨리면 Enter로도 허용됩니다([ADR 0024](../adr/0024-desktop-chat.md)).
- 화면 테스트는 `apps/desktop/test/window/`에서 실제 main 코드와 Chromium을 이어 실행합니다. Playwright로 켠 창은 숨겨도 `visibilityState`가 `visible`이라 숨김 동작을 확인할 수 없습니다.
- 예약, 지시 모음, 내 정보의 입력 양식은 이제 `packages/chat`에 있습니다. 폰에서만 고치지 않습니다.
- "연동 탭"은 "연동 화면"으로, "폰에서 승인해야"는 "승인해야"로 바꿨습니다. 폰에도 같은 문구가 보입니다.

### S22b (2026-12-29)

- PC 앱에서 `packages/chat`을 쓰려면 앱의 CSS에 `@import '@tethercat/chat/styles.css'`를 넣습니다. 빠뜨리면 빌드는 되는데 모양이 깨집니다.
- 앱마다 다른 것은 `ChatActions`로 넘깁니다. 메시지 메뉴(`MessageMenu`)와 거절할 때 쓰는 입력(`NoteInput`)은 앱이 만든 컴포넌트를 받습니다.
- 발견했지만 고치지 않은 것: `browser-view.tsx`의 `useIsAppVisible`은 `usePageVisible`과 같은 일을 합니다.
- 입력창의 문구, 모델 목록, 메시지와 방의 메뉴는 폰에 남아 있습니다. 이유는 [S22b](sessions/S22b.md#정한-것)에 있습니다.

### S22 (2026-12-29)

- 맥 앱도 **공개 다운로드**입니다. 일회용 코드는 만들지 않았고 Apple에 가입하지 않아 새 비밀 값도 없습니다([ADR 0023](../adr/0023-macos-release.md)).
- **순서:** 앱·배포 PR 병합 → 배포 준비 PR(버전) 병합 → `Release`를 staging에서 연습 → 사용자가 첫 실행 확인 → 태그 → 랜딩 페이지 PR 병합. 랜딩 페이지를 먼저 병합하면 맥 버튼이 받을 수 없다고 나옵니다.
- `release.files.macos`는 없을 수 있습니다. 1.0.0의 정보도 읽어야 해서 필수로 바꾸지 않습니다.
- DMG가 272MiB입니다. Claude를 올려 300MiB를 넘으면 배포가 멈춥니다.
- 업데이트 시험은 시험용 키를 `update-key.ts`에 넣은 임시 worktree에서 두 버전을 만들고 `release.ts local`로 발표하면 됩니다. 앱은 `TETHERCAT_DATA_DIR`와 `--use-mock-keychain`으로 켭니다.

### S21 (2026-12-29)

- **다음 `v*` 배포 전에 Windows에서 `pnpm check`와 `test:app`을 실행합니다.** 함께 볼 것: 상단바 색과 트레이 왼쪽 클릭, 트레이 아이콘, 시작 시 실행, 창 닫기의 첫 질문, "안 열려요"의 명령 창 로그인, 이전에 등록한 키로 그대로 연결되는지, `pnpm dist:desktop`의 `TetherCat-Setup-버전.exe`.
- Windows에서도 달라진 동작: 폴더를 추가할 때 읽을 수 있는지 먼저 보고, 대상이 없는 링크를 거부하고, 금지 폴더의 안내 문구가 바뀌었습니다.
- 운영체제마다 다른 코드는 `main/platform/`, 문구는 `shared/platform-words.ts`에만 둡니다([ADR 0022](../adr/0022-macos.md)).

### 설치 파일 공개 (2026-12-29, 세션 밖)

- 설치 페이지에서 누구나 최신 설치 파일을 받습니다([ADR 0021](../adr/0021-public-installers.md)). 새 중계 서버가 production에 배포되는 **다음 `v*` 배포 전까지는 다운로드 버튼이 보이지 않습니다.** 배포한 뒤 PC와 안드로이드에서 실제로 받아 확인합니다.
- 지원 기기와 설치 페이지는 PC와 모바일로 나눴습니다. S22에서 맥을 더할 때 `installerRoutes`, `check-installers.ts`, `views/install.html`의 macOS 카드를 함께 고칩니다.

### S20 (2026-12-29)

- 저장소가 공개되면 커밋, PR, Actions 로그를 누구나 봅니다. PC 경로, 개인정보, 시험 결과 원본을 올리지 않습니다. 이 PC의 저장소에는 `noreply` 메일을 설정했고, 새로 받은 곳(맥북)에서는 다시 설정합니다.
- 비밀 값을 쓰는 작업은 `environment: deploy`가 있어야 합니다. Actions 결과물, GitHub Release, 큰 실행 환경은 `pnpm check:workflows`가 막습니다. S22의 맥 설치 파일도 R2로만 올립니다.
- 배포용 비밀 값은 저장소가 아니라 `deploy` 환경에 등록합니다(`--env deploy`). 이유는 [ADR 0020](../adr/0020-public-repo.md)에 있습니다.

### S19 (2026-12-29)

- 랜딩 페이지는 React 없이 `apps/site/pages.ts`가 언어별 HTML을 만듭니다. 문구는 `views/ko.json`과 `en.json`, 지원 기기와 버튼은 `devices.ts`에서 고칩니다(S22). 설치 순서는 `views/install.html`에 있습니다.
- 문구에 새 글자가 들어가면 빌드가 멈춥니다. `pnpm --filter @tethercat/site font`로 글꼴을 다시 만듭니다.
- 제목과 공유 이미지는 학교안심 둥근미소(KERIS)입니다. 라이선스는 사용자가 확인했습니다. `font` 스크립트가 원본을 받아 쓰는 글자만 `smile-*.woff2`에 담습니다.
- 고양이 꼬리와 케이블은 같은 상자의 폭(`cqw`)으로 배치합니다. 한쪽만 `vw`로 바꾸면 스크롤바가 있는 창에서 어긋납니다.
- 시연 영상은 USB 폰의 디버그 앱에서 `pnpm --filter @tethercat/e2e exec vitest run --config vitest.demo.config.ts`로 다시 찍습니다. 새로 찍으면 모든 장면을 사용자에게 확인받습니다.
- 랜딩 페이지의 연동과 예약 화면은 위 명령에 `src/demo/features.test.ts`를, 파일 비교 화면은 `pnpm --filter @tethercat/desktop exec vitest run --config vitest.demo.config.ts`로 찍습니다. 폰은 `--mode device`로 빌드한 디버그 앱을 켜 두어야 합니다. 일반 빌드는 CSP가 로컬 중계 서버를 막습니다.
- 영어 화면은 두 명령 앞에 환경 변수 `LANDING_LANGUAGE=en`을 줍니다. 결과는 `e2e/dist/demo/<언어>`와 `apps/desktop/release/landing/<언어>`에 생기고, 줄인 파일을 `apps/site/public/landing/en/`에 한국어와 같은 이름과 크기로 둡니다. 앱 화면이 바뀌면 두 언어를 함께 다시 찍습니다.
- 앱 다운로드와 웹 앱 버튼은 production 주소를 씁니다. 앱을 배포하지 못했는데 이 화면만 병합하면 없는 주소로 안내합니다.

### 배포 규칙 (2026-12-29)

- `tethercat.app`은 `main`에 병합하면 바로 공개됩니다. 사용자 확인은 병합 전에 받습니다([release.md](../release.md#랜딩-페이지)).
- 앱 사용자에게 달라지는 점은 `CHANGELOG.md`의 `## 다음 버전`에 적고, 버전은 배포를 준비할 때만 올립니다.

### S18 (2026-12-29)

- 두 앱의 버전과 `CHANGELOG.md`가 다르면 배포가 멈춥니다.
- 업데이트 키는 `~/.tethercat/signing/update-key.txt`입니다. 잃어버리면 설치한 앱을 업데이트할 수 없습니다([ADR 0019](../adr/0019-release-and-update.md)).
- 0.1.0에는 업데이트 기능이 없어 1.0.0은 PC와 폰에 직접 설치합니다.
- PC 앱을 띄우는 시험은 사용자의 화면에 창이 보입니다. 직접 만든 시험에는 `check-app.ts`처럼 `BROWSER`를 바꿔 실제 로그인을 막습니다.

### S17 (2026-12-29)

- 프로토콜이 `7.0`입니다. PC 앱과 폰 앱을 **둘 다** 새로 설치합니다. DB 마이그레이션은 9를 썼습니다.
- 예약은 `RoomService.send`로 실행합니다. 승인이나 동시 실행의 예외를 따로 만들지 않습니다([ADR 0018](../adr/0018-automation-and-backup.md)).
- DB나 설정에 주소, 토큰이 섞일 수 있는 값을 더하면 `create-backup.ts`의 `REMOVE_PRIVATE`에도 넣습니다. 데이터 폴더를 더하면 백업에 넣을지 정합니다.
- 복원은 앱을 다시 켤 때 DB를 열기 **전에** 끝냅니다(`finishRestore`). 시작 순서를 바꾸지 않습니다.
- 방에 묶인 도구는 `RoomService`의 `roomTools`로 넣습니다. 예약을 만드는 도구가 이 방법을 씁니다.

### S16 (2026-12-29)

- 프로토콜이 `6.0`입니다. PC 앱과 폰 앱을 **둘 다** 새로 설치합니다. DB 마이그레이션은 6~8을 썼습니다.
- 방에 딸린 자료를 새로 저장하면 `RoomService.delete`에서도 지웁니다. 나눈 방끼리는 첨부와 전용 폴더(`folderId`)를 함께 쓰므로 `roomId`로 폴더를 찾지 않습니다([ADR 0017](../adr/0017-chat-extras.md)).
- 이벤트에 ID나 파일을 넣으면 `copy-events.ts`도 확인합니다. 대화를 나눌 때 복사하면서 새 ID로 바꿉니다.
- 검색할 글의 규칙(`searchableText`, `search-index.ts`)을 바꾸면 색인을 다시 만드는 마이그레이션을 더합니다.
- 사용량 조회와 `forkSession`은 SDK의 실제 동작에 기댑니다. SDK를 올리면 `packages/agent`의 실제 실행 파일 테스트를 확인합니다.

### S14 (2026-12-29)

- 연동을 더하면 `docs/guides/connectors/README.md`의 표에도 적고 `pnpm smoke:connectors`로 점검합니다. 규칙은 `catalog/tool-rules.ts`의 `rulesFor`로 씁니다.
- 계정, 권한, 결제, 비밀 키를 다루는 도구는 승인받게 하지 말고 `off`에 넣습니다([ADR 0016](../adr/0016-connector-catalog.md)).
- claude.ai 연동 서버가 만든 지시문은 슬래시 명령으로 등록됩니다. 이름만 허용하고 펼치기는 훅에서 막습니다([ADR 0009](../adr/0009-approvals.md)).
- `verifiedAt`은 실제 계정으로 연결해 조회까지 해 본 날짜입니다. 문서만 봤다면 적지 않습니다.
- `e2e`와 `test:app`을 동시에 돌리면 PC가 느려져 `sync.test.ts`가 시간 경합으로 실패할 수 있습니다. 따로 실행합니다.

### S15 (2026-12-29)

- 프로토콜은 `5.0`이라 PC 앱과 폰 앱을 **둘 다** 새로 설치합니다.
- 중계 서버는 푸시의 비밀 값이 없으면 배포되지 않습니다. 환경마다 `run setup`을 먼저 실행합니다([relay.md](../relay.md)).
- 앱 잠금을 켰으면 민감한 값을 보이기 전에 `AppLock.confirm()`을 부릅니다. 지금은 내 정보가 씁니다([ADR 0015](../adr/0015-push-and-app-lock.md)).
- 새 작업 결과(S17의 자동화 등)를 알리려면 `core`의 `Notifier`에 종류를 더하고, 문구는 안드로이드 `strings.xml`과 중계 서버에 둡니다. 내용은 넣지 않습니다.
- 새 worktree에서 안드로이드를 빌드할 때는 `google-services.json`을 복사하고 `ANDROID_HOME`을 정합니다. 앞의 것이 없으면 알림이 빠진 앱이 조용히 만들어집니다.

### S12c (2026-12-29)

- 프로토콜이 `4.0`입니다. PC 앱과 폰 앱을 **둘 다** 새로 설치해야 연결됩니다.
- 새 도구의 입력은 저절로 내 정보 검사를 거칩니다. 밖으로 보내지 않는 도구에만 `staysLocal`을 붙입니다. 막지 못하는 경우는 [ADR 0014](../adr/0014-my-info.md)에 있습니다.
- 승인 종류에 `personal`이 생겼습니다. 위험 종류를 나누는 `Record`를 만들면 함께 넣습니다.
- 값을 돌려주는 폰 요청은 `request-executor.ts`의 `repeatableTypes`에 넣습니다. 빠뜨리면 값이 중복 실행 기록(DB)에 남습니다.

### S13 (2026-12-29)

- 연동을 더할 때는 `packages/connectors/src/catalog/`에 항목 하나만 넣습니다. 도구 이름과 입력은 공식 문서로 확인하고, 승인 화면이 할 일을 다 보여 주지 못하는 입력은 `refuse`로 막습니다([ADR 0013](../adr/0013-connectors.md)).
- 위험도 `change`(외부 서비스의 내용 변경)와 `connector.*` 요청이 생겼습니다.
- 로그인 오류의 원문에는 토큰이 있을 수 있어 기록하지 않습니다. MCP SDK의 오류를 `cause`로 붙이지 않습니다.
- 가짜 MCP·로그인 서버는 `@tethercat/connectors/testing`의 `FakeService`입니다.

### S12b (2026-12-29)

- 아이폰 웹 앱은 `apps/mobile`을 `vite.web.config.ts`로 따로 빌드합니다. 폰 기능을 더하면 `platform/web/web.ts`도 함께 만듭니다([ADR 0012](../adr/0012-iphone-web-app.md)).
- 아이폰 통합 테스트는 `pnpm --filter @tethercat/e2e e2e:web`이며 CI에서 돌지 않습니다. WebKit의 `setOffline`은 WebSocket을 막지 않아 시험이 중계 연결을 직접 끊습니다.
- 두 앱의 기본 중계 주소는 `wss://relay.tethercat.app`이지만 production은 아직 배포하지 않았습니다. 이미 설정한 PC는 예전 주소를 쓰며, 옮기는 순서는 [relay.md](../relay.md)에 있습니다.
- 웹 앱과 설치 안내 화면은 `Deploy web`이 배포하고 `pnpm smoke:web`으로 확인합니다.

### S12 (2026-12-29)

- 프로토콜은 `3.1` 그대로지만 로그인 카드와 화면 보기를 쓰려면 PC 앱과 폰 앱을 모두 새로 설치합니다.
- 입력만으로 위험을 알 수 없는 도구는 `AgentTool`의 `inspect`를 씁니다. `risk`와 `preview`로 충분하면 그대로 둡니다. 브라우저를 고치기 전에 [ADR 0011](../adr/0011-browser.md)의 확인한 동작과 한계를 봅니다.
- 브라우저 테스트는 화면 없는 Chromium을 씁니다. `TETHERCAT_TEST_CHANNEL=chrome`을 주면 실제 Chrome으로 실행합니다. Playwright를 올리면 둘 다 실행합니다.
- Playwright의 오류 글에는 입력한 비밀번호가 들어 있습니다. 로그에 남기거나 다른 오류의 `cause`로 붙이지 않습니다.
- 사이트의 로그인 상태는 `~/.tethercat/browser`, 내려받은 파일은 `~/.tethercat/downloads`에 있습니다. 캡처는 `blobs`에 쌓이고 방을 지울 때 함께 지웁니다(S16).

### S11b (2026-12-28)

- 프로토콜이 `3.1`입니다. `3.0` 앱과도 연결되지만, 폰에 "새 작업을 받지 않는 중"이 보이려면 폰 앱도 새로 설치합니다.
- 화면에 보이는 앱 이름은 앱마다 `app-name.ts`에서 가져옵니다. 문구에 이름을 직접 쓰지 않습니다.
- 개발 실행의 앱 ID는 설치본과 다릅니다. 같게 하면 설치본의 아이콘까지 Electron으로 바뀝니다. 창과 설치 이름의 주의점은 [ADR 0010](../adr/0010-desktop-window.md)에 있습니다.
- 새 작업 받지 않기는 `RoomService.setPaused`에 있습니다. 예약 작업(S17)도 실행을 시작할 때 이 규칙을 지나야 합니다.
- 작업 중인 `claude.exe`가 종료 요청에 응답하지 않으면 앱을 꺼도 프로세스가 남을 수 있습니다. 가짜 실행 파일로만 봤고 고치지 않았습니다.

### S11 (2026-12-28)

- 프로토콜이 `3.0`입니다. PC 앱과 폰 앱을 **둘 다** 새로 설치해야 연결됩니다.
- 새 도구(S12, S13)는 `AgentTool`의 `risk`에 값이나 함수를, `preview`에 승인 화면의 내용을 넣습니다. 실행은 꼭 `runAgentTool`을 거칩니다. SDK 도구를 더 켜면 `builtin-tools.ts`에 분류를 추가합니다.
- SDK를 올리거나 실행 설정을 바꾸기 전에 [ADR 0009](../adr/0009-approvals.md)의 우회 경로를 봅니다. `src/testing/fake-claude.ts`로 한도를 쓰지 않고 실제 실행 파일을 시험합니다.
- 되돌리기용 원본이 `~/.tethercat/changes`에 쌓이고 방을 지울 때 함께 지웁니다(S16).
- 승인한 명령은 폴더 밖에도 영향을 줄 수 있고, 명령이 바꾼 파일은 되돌릴 수 없습니다. 남은 위험은 ADR 0009에 있습니다.

### S10 (2026-12-28)

- 프로토콜이 `2.1`입니다. 이전 앱과도 연결되지만, 새 화면을 쓰려면 PC 앱과 폰 앱을 모두 새로 설치합니다.
- 승인(S11)은 질문과 같은 길을 씁니다. `core`의 `pending-requests.ts`가 기다림과 만료를, 폰은 `rows.ts`의 `request` 줄이 담당합니다. 승인 카드는 `question-item.tsx` 옆에 더합니다.
- 보낸 파일의 사본은 `~/.tethercat/blobs`에 쌓이고 방을 지울 때 함께 지웁니다(S16).
- 프롬프트를 바꾸면 실제 Claude의 답을 폰 폭에서 확인합니다. 순서나 개수처럼 꼭 지킬 것은 프롬프트로는 지켜지지 않아 코드로 정했습니다(선택지는 항상 맨 아래).
- 웹 검색 도구가 아직 없어 조사 작업은 폴더의 파일로 확인했습니다.

### S09 (2026-12-28)

- 프로토콜이 `2.0`입니다. PC 앱과 폰 앱을 **둘 다** 새로 설치해야 연결됩니다.
- 대화 목록은 거꾸로 쌓여 맨 아래가 `scrollTop` 0입니다. 새 항목은 `rows.ts`와 `row-view.tsx`에 더하고, 스크롤 위치를 직접 옮기지 않습니다([ADR 0008](../adr/0008-chat-screen.md)).
- 디버그 앱은 `com.tethercat.app.debug`로 따로 설치됩니다. S15에서 Firebase에 이 ID도 등록해야 디버그 빌드가 됩니다.
- 화면 테스트는 `apps/mobile/test/fake-pc.ts`로 PC를 흉내 냅니다. 버튼 이름은 전체가 같아야 찾으므로 일부만 쓸 때는 정규식을 씁니다.

### S08 (2026-12-28)

- 폰의 데이터는 `@tethercat/client`의 `SyncClient`가 모두 관리합니다. 화면은 `getState()`와 방별 `session`만 읽고, 보낼 글은 `client.outbox.add()`로 넣습니다. 직접 요청을 보내면 끊겼을 때 글이 사라집니다.
- 폰의 저장 형식을 바꾸면 `client`의 형식 버전을 올립니다. 캐시만 다시 받고 미전송함과 작성 중인 글은 남습니다.
- `reconnectNow()`를 부르기 **전에** 상태를 바꿉니다. 부른 뒤에 바꾸면 재연결이 재연결을 부릅니다(통합 테스트가 찾은 버그).
- 실제 폰에서 로컬 중계 서버로 시험하려면 `vite build --mode device`로 빌드하고 `adb reverse`로 포트를 잇습니다. 일반 빌드는 CSP가 `ws://`를 막습니다.
- 중계 서버는 한 IP의 PC 등록을 5분에 10번으로 제한합니다. `e2e`에서는 파일마다 PC를 하나만 등록합니다.

### S07 (2026-12-28)

- 폰 요청은 아직 오류로만 답합니다. S08에서 `phone-handler.ts`를 `RoomService`에 잇고 `onEvent`, `onEphemeral`을 폰으로 보냅니다. `Room`의 `sessionId`, `pendingInputs`는 폰에 보내지 않습니다.
- 중간 지시는 별도 실행이 되지 않고 진행 중인 실행에 합쳐집니다. SDK의 실제 동작과 조심할 점은 [ADR 0006](../adr/0006-agent-engine.md)에 있습니다.
- 도구는 `signal`이 울리면 바로 멈춰야 합니다. "지금 바로 반영"과 중단이 실행 중인 도구를 끊습니다(S12, S13).
- 다른 세션의 테스트는 `@tethercat/core/testing`의 `FakeAgentRunner`를 씁니다. PC 앱에는 `bootstrap`의 `overrides.agentRunner`로 넣습니다.
- `pnpm e2e:claude`는 `~/.tethercat/claude`의 로그인과 Pro 한도를 씁니다. 개발 실행(`~/.tethercat-dev`)은 로그인이 따로라 개발용 화면을 쓰려면 한 번 로그인해야 합니다.

### S06 (2026-12-28)

- `relay-service.ts`의 `confirmDigits`는 항상 `false`라 새 폰을 받지 않습니다(S08).
- Claude 하위 프로세스는 `agent`의 환경 격리와 앱이 넘긴 `CLAUDE_CONFIG_DIR`를 함께 써야 앱의 로그인을 찾습니다. 로그인 출력은 받거나 기록하지 않습니다([ADR 0005](../adr/0005-desktop-app.md)).
- DB 구조를 바꾸면 이미 배포한 마이그레이션을 고치지 말고 새 버전을 추가합니다. 설치본의 데이터는 `~/.tethercat`, 개발 실행은 `~/.tethercat-dev`에 있습니다.
- main에서 최상위 `await app.whenReady()`를 쓰면 앱이 멈춥니다. `.then()`을 씁니다.
- 설치본에는 `node_modules`가 없습니다. asar 밖에 둘 의존성은 `scripts/package.ts`에서 따로 넣습니다. S12의 `playwright-core`도 같습니다.

### S03 (2026-12-28)

- `ui`는 `protocol`을 모릅니다. 카드의 `highlightRow`는 `highlight={{ row, label }}`로, 요청의 상태와 남은 시간은 `state`와 `statusText`로 앱이 바꿔 넘깁니다. 문구도 모두 앱이 넘깁니다. 예는 `apps/storybook/src/labels.ts`에 있습니다.
- `SecretInputCard`의 `onSubmit` 값은 한 번만 나오고 입력란은 바로 비워집니다. 받은 값을 React 상태, 스토리의 `fn()`, 로그에 넣지 않습니다.
- `Markdown`은 `memo`입니다. `labels`, `copy`, `onOpenLink`를 그릴 때마다 새로 만들면 스트리밍 중에 모든 답변을 다시 그립니다(S09).
- 실제 폰의 길게 누르기와 TalkBack은 확인하지 못했습니다. `Composer`의 "지금 바로 반영"을 S08에서 확인합니다.
- `Specimen`에 세로로 쌓을 때는 `flex-nowrap`을 함께 씁니다. 빠뜨리면 폰 폭에서 내용이 넘칩니다.

### S05 (2026-12-28)

- 앱은 `link`의 `RelayClient`를 만들어 `connect`를 `PcLink`나 `PhoneLink`에 넘깁니다. PC의 `register`에서는 **`registerPhone()`이 끝난 뒤** 폰을 저장합니다. 순서가 바뀌면 연결된 폰이 접속하지 못합니다.
- QR이나 코드를 보이기 전에 `openPairing()`을, 끝나거나 취소하면 `closePairing()`을 부릅니다. 부르지 않으면 새 폰이 PC에 닿지 못합니다. 기기 해제는 `revokeDevice()`와 `PcLink.disconnectPhone()`을 둘 다 부릅니다.
- 같은 기기 ID로 PC 앱을 두 개 켜면 서로 연결을 계속 끊습니다. S06에서 앱이 하나만 실행되게 합니다.
- S08의 `e2e`는 `pnpm dev:relay`처럼 서버를 띄우고 등록 키 `local-development-key`를 씁니다. `apps/relay/test/support/scenario.ts`에 PC와 폰 역할의 예가 있습니다.
- production은 아직 배포하지 않았습니다. 배포, 되돌리기, 주소는 [relay.md](../relay.md)에 있습니다.

### S04 (2026-12-28)

- 중계 서버(S05)는 봉투의 `from`이 인증한 기기와 같은지 꼭 확인합니다. PC가 이 값으로 폰을 찾습니다. 코드 연결 때는 아직 등록되지 않은 폰도 PC에 닿아야 합니다.
- PC가 다시 접속했다는 `presence`를 받으면 `PhoneLink.reconnectNow()`를 부릅니다. 부르지 않으면 폰이 알아채는 데 최대 35초가 걸립니다.
- `RequestLedger`의 실제 구현은 없습니다. S06에서 SQLite로 만들고, 확인과 기록을 한 트랜잭션으로 묶습니다. `link/testing`의 메모리 구현을 배포 코드에 쓰면 PC 앱을 다시 켤 때 요청이 두 번 실행될 수 있습니다.
- `PcLinkHandler.execute`의 결과는 기록에 저장됩니다. `secret.respond`의 결과나 `AppError` 문구에 입력값을 넣지 않습니다.
- S08의 `client`는 `onRoomStart`의 순번을 이벤트처럼 저장합니다. 빠뜨리면 앱을 다시 켤 때 가끔 이벤트가 빠집니다. 확인 숫자는 폰에서도 꼭 확인받습니다.

### S02 (2026-12-28)

- 앱에서 `ui`를 쓰는 순서와 꼭 필요한 Vite 설정은 [ADR 0003](../adr/0003-design-system.md)에 있습니다. `cssTarget`을 빠뜨리면 개발 화면은 멀쩡하고 빌드에서만 테마가 어긋납니다.
- 색은 `text-primary-strong`처럼 쓰임에 맞는 짝을 고릅니다. `primary`를 다크의 글자색으로 쓰면 어둡습니다.
- 새 글자 크기, 모서리, 그림자 토큰은 `lib/cn.ts`에도 등록합니다. 빠뜨리면 클래스가 조용히 사라집니다.
- 고양이 이미지 12장이 모두 있어 `Mascot`의 `pose`로 씁니다. 원본을 바꾸면 `pnpm --filter @tethercat/ui assets`를 실행합니다.
- 스토리에서 상태를 멈춰 보여 줄 때는 `is-hovered`, `is-pressed`, `is-focused` 클래스를 붙입니다.

### S01 (2026-12-28)

- 새 패키지는 `packages/protocol`을 본떠 만들고 `exports`의 `@tethercat/source` 조건을 빠뜨리지 않습니다. 의존 검사가 이 조건으로 소스를 찾습니다.
- 검사 명령을 바꾸면 일부러 규칙을 어겨 종료 코드를 확인합니다. pnpm의 묶음 실행이 실패를 숨긴 적이 있습니다([ADR 0001](../adr/0001-monorepo-and-boundaries.md)).
- `protocol`의 버전 확인과 `core`의 `checkPeerVersion`은 뼈대 검증용 최소 코드입니다. S04에서 규격에 맞게 바꿔도 됩니다.

### 계획 세션 (2026-12-28)

- PoC의 모바일 앱은 Flutter라 화면 코드는 재사용하지 않습니다. PC 쪽의 Agent SDK, 브라우저, 비밀 값 처리는 옮겨 쓸 가치가 있습니다.
- SDK의 `priority`, 자동 제목, claude.ai 커넥터 선택은 타입 정의에서만 확인했습니다. S07과 S13에서 실제로 시험해야 합니다.
- 이 PC에는 전역 wrangler가 없고, wrangler 로그인 프로필은 `default`와 `kano` 두 개입니다. `default` 로그인이 아직 유효한지는 확인하지 않았습니다.
