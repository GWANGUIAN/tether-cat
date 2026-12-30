# 직접 할 일

계정 생성, 로그인, 결제 수단, 비밀 값은 직접 처리해야 합니다. **토큰, 비밀번호, 키 파일의 내용을 채팅에 붙여 넣지 마세요.** 화면 이름은 바뀔 수 있으므로 해당 세션에서 최신 문서로 다시 안내합니다.

| 시점 | 할 일 | 필수 |
|---|---|---|
| 언제든 | [추가 이미지](../images/image-prompts.md) 만들기. S02 전이면 가장 좋음 | 선택 |
| S05 전 | [Cloudflare 확인과 API 토큰](#cloudflare-s05-전) | 필수 |
| S06 | PC 앱에서 Claude 로그인, 등록 키 입력 | 필수 |
| S08 전 | [폰 USB 디버깅](#폰-s08-전) | 필수 |
| S08 후 | [서명 키 백업](#서명-키-s08-후) | 필수 |
| S12b 전 | [도메인과 아이폰](#도메인과-아이폰-s12b-전) | 필수 |
| S13 | claude.ai 커넥터 연결 또는 [Google Cloud 설정](#google-cloud-s13) | 필수 |
| S14 | [시험할 서비스에 로그인](#연동-서비스-s14) | 5개 이상 |
| S15 전 | [Firebase 프로젝트](#firebase-s15-전) | 필수 |
| S17 | [PC를 다시 시작한 뒤 예약 확인](#자동화-s17) | 필수 |
| S18 전 | [R2 활성화와 서명 키 등록](#배포-s18-전) | 필수 |
| S19 전 | [랜딩 이미지](../images/landing-image-prompts.md) 6장 만들기 | 권장 |
| S19 | 폰을 USB로 연결하고, 시안과 녹화 장면에 개인정보가 없는지 확인 | 필수 |
| S20 | [이메일 공개 여부 결정과 저장소 공개](#저장소-공개-s20) | 필수 |
| S21 전 | [맥북 준비](#맥북과-apple-s21-s22) | 필수 |
| S22 | [맥 앱을 배포하고 첫 실행 확인](#맥북과-apple-s21-s22) | 필수 |
| S22b | 안드로이드 폰을 USB로 연결하고, 안드로이드와 아이폰에서 채팅이 이전과 같은지 확인 | 필수 |
| S23 | 실제 Claude로 PC 채팅 써 보기, 알림을 눌러 방 열기, 맥북에서 PC 채팅 확인, 아이폰에서 기존 채팅 확인 | 필수 |
| S24 전 | [연동 시험 준비](#연동-바로-연결-s24) | 필수 |
| S25 전 | [PC 두 대와 폰 준비](#여러-pc-연결-s25) | 필수 |

## Cloudflare (S05 전)

1. Cloudflare 대시보드에서 `default` 프로필에 해당하는 계정에 로그인합니다.
2. Workers 화면을 한 번 열어 `workers.dev` 주소가 만들어져 있는지 확인합니다.
3. GitHub Actions용 API 토큰을 만듭니다. "Edit Cloudflare Workers" 템플릿에서 시작하고 **이 계정만** 선택합니다. 사용하지 않는 권한은 뺍니다.
4. 아래 명령을 실행합니다. 입력 창이 나오면 값을 붙여 넣습니다. `--env deploy`를 빼면 모든 워크플로에 열리므로 꼭 붙입니다.

```powershell
gh secret set CLOUDFLARE_API_TOKEN --repo GWANGUIAN/tether-cat --env deploy
```

계정 ID는 `apps/relay/wrangler.jsonc`에 있어 등록하지 않아도 됩니다. 토큰이 없으면 `main`의 staging 배포만 실패하고 검사는 그대로 실행됩니다.

**PC 등록 키:** S06의 최초 설정에서 한 번 입력합니다. 채팅에 붙여 넣지 마세요.

| 환경 | 파일 |
|---|---|
| staging | `%USERPROFILE%\.tethercat\setup\relay-staging-registration-key.txt` |
| production | `%USERPROFILE%\.tethercat\setup\relay-production-registration-key.txt` (처음 배포할 때 생김) |

production의 첫 배포 방법은 [relay.md](../relay.md)에 있습니다.

## 폰 (S08 전)

1. 설정 → 휴대전화 정보 → 소프트웨어 정보에서 **빌드번호**를 7번 누릅니다.
2. 설정 → 개발자 옵션에서 **USB 디버깅**을 켭니다.
3. PC에 연결하고 폰에 뜨는 허용 창을 승인합니다.
4. 외부망 확인을 위해 모바일 데이터를 사용할 수 있어야 합니다.

## 서명 키 (S08 후)

안드로이드 앱을 배포할 때 쓰는 서명 키입니다. **키를 잃어버리면 기존 앱을 업데이트할 수 없어** 지우고 다시 설치해야 하고, 폰에 저장된 내용도 사라집니다.

| 파일 | 내용 |
|---|---|
| `%USERPROFILE%\.tethercat\signing\android-release.jks` | 서명 키 |
| `%USERPROFILE%\.tethercat\signing\android.properties` | 키의 비밀번호와 이름. 비밀번호가 그대로 들어 있음 |

1. 탐색기에서 `%USERPROFILE%\.tethercat\signing`을 엽니다.
2. **두 파일을 모두** 비밀번호 관리자의 첨부 파일이나 이 PC가 아닌 저장 장치에 복사합니다. 하나만 있으면 쓸 수 없습니다. 저장소, 채팅, 암호화하지 않은 클라우드 폴더에는 두지 않습니다.
3. 백업에서 복사한 두 파일의 크기가 원본과 같은지 확인합니다.

**되살리기:** 두 파일을 같은 폴더에 다시 넣으면 됩니다. `pnpm --filter @tethercat/mobile signing-key`는 새 키를 만드는 명령입니다. 이미 키가 있으면 바꾸지 않지만, 잃어버렸을 때 실행하면 기존 앱을 업데이트할 수 없는 새 키가 생깁니다. 먼저 백업을 찾으세요.

## 도메인과 아이폰 (S12b 전)

1. Cloudflare 대시보드의 `default` 프로필 계정에 `tethercat.app`이 있고 상태가 **활성**인지 확인합니다. 다른 계정에 있으면 배포가 되지 않습니다.
2. GitHub Actions용 API 토큰에 **Zone → Workers Routes → Edit** 권한을 추가하고, Zone Resources에서 `tethercat.app`만 선택합니다. 권한만 고치면 토큰 값은 그대로이므로 GitHub에 다시 등록하지 않아도 됩니다.
3. Cloudflare 계정에 2단계 인증을 켭니다. 이 계정이 뚫리면 아이폰 웹 앱의 코드를 바꿀 수 있습니다.
4. 시험할 아이폰을 iOS 18.4 이상으로 업데이트합니다.
5. S12b에서 중계 주소를 바꾸면 **기존 폰을 PC와 한 번 다시 연결**합니다. 대화는 PC에 남아 있습니다.

## Google Cloud (S13)

claude.ai 커넥터만으로 쓸 수 있으므로 **1번만 하면 됩니다.** 2번은 구글에 직접 로그인하는 방식을 쓸 때만 필요합니다.

1. claude.ai의 설정 → 커넥터에서 Gmail, Google Calendar, Google Drive를 연결합니다. 그다음 TetherCat의 연동에서 "claude.ai 커넥터로 연결"을 누릅니다.
2. [가이드](../guides/connectors/google.md)대로 클라이언트를 만들고 PC 앱에 넣습니다. 채팅이나 저장소에 적지 않습니다.

동의 화면이 "외부"이고 "테스트" 상태면 7일마다 다시 로그인해야 합니다. 게시하면 로그인할 때 "확인되지 않은 앱" 경고가 나올 수 있습니다. 구글 비밀번호를 바꾸면 Gmail은 다시 연결해야 합니다.

## 연동 서비스 (S14)

1. claude.ai의 설정 → 커넥터에서 시험할 서비스를 연결합니다. Notion, Slack, Vercel, Supabase, Figma, Canva가 있습니다.
2. 카카오톡은 [PlayMCP](https://playmcp.kakao.com)의 도구함에 "카카오톡 나챗방"을 담은 뒤 연결합니다.
3. GitHub는 [가이드](../guides/connectors/github.md)대로 코드를 넣어 연결합니다.
4. Cloudflare는 PC 앱에서 연결을 누르고 `default` 프로필의 계정으로 로그인합니다.

## Firebase (S15 전)

1. Firebase에서 새 프로젝트를 만듭니다. Google Analytics는 필요 없습니다.
2. Android 앱 두 개를 추가합니다. 패키지 이름은 `com.tethercat.app`과 디버그용 `com.tethercat.app.debug`입니다.
3. `google-services.json`을 받아 `apps/mobile/android/app/`에 둡니다. 커밋되지 않으므로 **작업 폴더(worktree)마다** 둡니다. 없으면 알림이 빠진 앱이 만들어집니다.
4. 프로젝트 설정 → 서비스 계정에서 새 비공개 키를 만들고 `%USERPROFILE%\.tethercat\setup\firebase-service-account.json`에 둡니다. **저장소 안에 두지 마세요.**
5. staging과 production에 `pnpm --filter @tethercat/relay run setup <환경>`을 모두 실행하고 푸시를 확인한 뒤 이 파일을 지웁니다. production을 배포하기 전에 지우면 키를 새로 만들어야 합니다.

## 편의 기능 (S16)

첨부, 음성, 공유, 사용량은 시험용 PC와 안드로이드 폰에서 확인했습니다. 남은 것만 봅니다.

1. PC 앱과 폰 앱을 모두 새로 설치하고, 사진 한 장을 첨부해 내용을 물어봅니다.
2. 첨부의 "사진 찍기"로 찍은 사진이 입력창에 붙는지 봅니다.
3. 아이폰에서 사진과 파일을 첨부하고, 키보드의 받아쓰기로 입력합니다.

## 자동화 (S17)

1. PC 앱과 폰 앱을 모두 새로 설치합니다. 이전 버전끼리는 연결되지 않습니다.
2. PC 앱의 설정에서 "Windows 시작 시 실행"을 켭니다.
3. 폰의 설정 → 예약에서 10분쯤 뒤에 한 번 실행할 예약을 만들고 PC를 다시 시작합니다. Windows에 로그인하고, 그 시각에 결과 알림이 오는지 봅니다. 5분 넘게 늦으면 기본 설정에서는 건너뜁니다.
4. 채팅에 "매일 아침 8시에 일정 알려 줘"라고 보내 승인 카드가 나오는지, 거절하면 예약이 생기지 않는지 봅니다.
5. Windows의 절전 시간을 잠시 1분으로 줄이고 그보다 긴 작업을 시켜, 작업 중에는 깨어 있고 끝나면 잠드는지 봅니다. 확인한 뒤 원래대로 바꿉니다.
6. 백업을 만들었다면 암호를 따로 보관합니다. 암호를 잊으면 열 수 없습니다. 되돌린 뒤에는 폰을 다시 연결하고, 다른 PC라면 내 정보와 연동도 다시 등록하고, 필요한 예약을 켭니다.

## 배포 (S18 전)

R2는 활성화돼 있습니다(2026-12-29 확인). **값을 채팅에 붙여 넣지 마세요.** 아래 명령은 값을 화면에 보여 주지 않습니다.

**1. 키 백업 (1.0 배포 전 필수):** `%USERPROFILE%\.tethercat\signing`의 **세 파일**을 비밀번호 관리자나 이 PC가 아닌 저장 장치에 복사하고, 크기가 원본과 같은지 확인합니다.

| 파일 | 잃어버리면 |
|---|---|
| `android-release.jks`, `android.properties` | 폰 앱을 지우고 다시 설치해야 함([서명 키](#서명-키-s08-후)) |
| `update-key.txt` (S18에서 만듦) | PC 앱과 폰 앱이 새 버전을 거부함. 모두 직접 다시 설치해야 함 |

**2. Cloudflare API 토큰:** 대시보드의 API 토큰 화면에서 S05에 만든 토큰을 열어 **Workers R2 Storage: Edit** 권한이 있는지 보고, 없으면 더합니다. 권한만 바꾸면 값은 그대로라 다시 등록하지 않아도 됩니다. **S18 PR을 병합하기 전에** 합니다. 없으면 staging 중계 서버 배포가 실패할 수 있습니다.

**3. GitHub Secrets 등록:** PowerShell 7에서 저장소 폴더를 열고 하나씩 실행합니다.

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$HOME\.tethercat\signing\android-release.jks")) | gh secret set ANDROID_KEYSTORE_BASE64 --repo GWANGUIAN/tether-cat --env deploy
```

```powershell
Get-Content -Raw "$HOME\.tethercat\signing\android.properties" | gh secret set ANDROID_SIGNING_PROPERTIES --repo GWANGUIAN/tether-cat --env deploy
```

```powershell
Get-Content -Raw "$HOME\.tethercat\signing\update-key.txt" | gh secret set UPDATE_SIGNING_KEY --repo GWANGUIAN/tether-cat --env deploy
```

```powershell
Get-Content -Raw "apps\mobile\android\app\google-services.json" | gh secret set GOOGLE_SERVICES_JSON --repo GWANGUIAN/tether-cat --env deploy
```

`gh secret list --repo GWANGUIAN/tether-cat --env deploy`에 네 이름과 `CLOUDFLARE_API_TOKEN`이 보이면 됩니다.

**4. GitHub 계정의 2단계 인증**이 켜져 있는지 확인합니다. 이 계정을 빼앗기면 가짜 업데이트를 만들 수 있습니다.

**5. 첫 배포:** 2026-12-29에 `v1.0.0`을 배포했습니다. 다음 버전부터는 [release.md](../release.md)를 따릅니다. 0.1.0에는 업데이트 기능이 없어 **1.0.0은 PC와 폰에 직접 설치**합니다. 이미 연결한 PC와 폰은 "기기를 새 주소로 옮기기"도 따라야 합니다.

**6. 직접 시험:** 1.0.0을 설치한 뒤 다음 버전을 배포해 PC와 폰의 업데이트, 새 폰의 QR 설치, 다른 Windows 계정에서 [사용 설명서](../guides/user-guide.md)만 보고 설치하기, 24시간 켜 두기를 확인합니다. 24시간 시험은 아래 명령을 켜 두면 1분마다 메모리와 연결을 기록합니다. 앱에는 영향을 주지 않습니다.

```powershell
node scripts/watch-app.mjs
```

## 저장소 공개 (S20)

2026-12-29에 마쳤습니다. 토큰을 바꾸거나 설정을 다시 확인할 때 참고합니다.

1. GitHub 설정의 **Emails**에서 이메일 비공개와 이메일이 드러나는 푸시 차단을 켭니다. 미리 해 두어도 됩니다. 차단을 켜면 git의 이메일을 `noreply` 주소로 바꿔야 푸시할 수 있습니다.
2. S20 PR을 병합하고 `main`의 CI와 staging 배포가 통과했는지 봅니다.
3. [남는 위험](../adr/0020-public-repo.md#남는-위험)을 읽고 저장소의 Settings → General → Danger Zone에서 직접 공개로 바꿉니다. **공개한 내용은 되돌릴 수 없습니다.**
4. 바로 보호 설정을 켭니다. 비밀 값을 옮기기 전이라 비밀 값 항목 두 개는 "실패"로 나오는 것이 정상입니다.

```powershell
node scripts/protect-repo.mjs --apply
```

5. 비밀 값을 `deploy` 환경에 다시 등록합니다. [배포](#배포-s18-전)의 3번 명령을 하나씩 실행합니다. Cloudflare 토큰은 아래 명령을 실행하고 값을 붙여 넣습니다. 값을 보관해 두지 않았으면 Cloudflare에서 토큰을 **Roll**해 새 값을 씁니다. 이전 값은 바로 못 쓰게 됩니다.

```powershell
gh secret set CLOUDFLARE_API_TOKEN --repo GWANGUIAN/tether-cat --env deploy
```

6. staging 배포가 새 환경에서 성공하는지 본 뒤에 저장소 전체에 열린 이전 비밀 값을 지웁니다. `CLOUDFLARE_ACCOUNT_ID`는 쓰지 않으므로 함께 지웁니다. 다시 확인해 모두 "통과"가 나오면 됩니다.

```powershell
node scripts/protect-repo.mjs
```

## 맥북과 Apple (S21, S22)

1. 맥북에 Xcode 명령줄 도구, Git, Node.js, pnpm, GitHub CLI, Chrome, Claude Code를 설치하고 로그인합니다. 필요한 버전은 저장소의 `.node-version`과 `package.json`에 있습니다.
2. 저장소를 새로 받습니다. Windows PC의 `.tethercat` 폴더와 서명 키는 복사하지 않습니다.
3. PC 등록 키는 비밀번호 관리자처럼 안전한 방법으로 옮겨 맥북 앱에 직접 입력합니다.
4. [Apple Developer Program](https://developer.apple.com/programs/)에는 가입하지 않기로 했습니다(2026-12-29). 그래서 등록할 인증서나 비밀번호가 없습니다. 나중에 가입하면 [ADR 0023](../adr/0023-macos-release.md#남는-위험)의 "가입하면 바꿀 것"을 따릅니다.

**S21 PR을 병합하기 전에:**

1. Windows PC에서 브랜치를 받아 `pnpm check`와 `pnpm --filter @tethercat/desktop test:app`을 실행합니다. 확인할 것은 [S21 인수인계](roadmap.md#s21-2026-12-29)에 있습니다.
2. 맥에서 `pnpm dist:desktop`으로 DMG를 만들어 설치합니다. 중계 서버 주소를 staging으로 바꾸고 등록 키를 입력합니다.
3. Claude에 로그인하고 폰을 연결합니다. 쓰던 폰이면 `설정` → `다른 PC 연결`로 더합니다. 이전 PC의 대화는 남습니다(S25).
4. 문서 폴더를 추가하며 권한을 거부했다가 다시 허용해 봅니다. 폴더 작업, 브라우저 작업, 연동 1개, 예약을 하나씩 실행합니다.

**맥 앱을 배포할 때 (S22):**

1. 앱·배포 PR과 버전을 올린 배포 준비 PR을 병합하고, GitHub Actions에서 `Release`를 직접 실행해 staging에서 연습합니다. staging에도 이미 발표한 버전은 다시 발표할 수 없습니다.
2. 맥의 Safari나 Chrome으로 `https://tethercat-relay-staging.bbaa3218.workers.dev/v1/installers/macos`를 열어 DMG를 받습니다. `curl`로 받으면 첫 실행을 막는 화면이 나오지 않아 시험이 되지 않습니다.
3. 앱을 Applications로 옮겨 열고, macOS가 막으면 `시스템 설정` → `개인정보 보호 및 보안`에서 `그래도 열기`를 누릅니다. 맥의 암호가 필요해 직접 해야 합니다.
4. 중계 서버를 staging으로 바꿔 등록하고 Claude 로그인, 폰 연결까지 해 봅니다.
5. 문제가 없으면 버전을 말하며 태그를 요청합니다. production에 배포된 **뒤에** 랜딩 페이지 PR을 병합합니다.
6. 그다음 버전을 배포하면 맥에서 업데이트해 대화와 연결이 남는지, 키체인을 다시 묻는지 봅니다.

## 연동 바로 연결 (S24)

1. claude.ai에 아직 연결하지 않은 서비스 1개와 직접 로그인할 서비스 1개를 정하고, 폰 브라우저에서 로그인할 수 있게 준비합니다. 비밀번호는 직접 입력합니다.
2. 계정이 다를 때의 안내를 시험하려면 PC와 다른 Claude 계정이 필요합니다. 없으면 로그아웃한 브라우저로만 확인하고 미확인 항목에 적습니다.
3. 공식 아이콘의 사용 허락은 받았습니다(2026-12-29). 허락하면서 받은 파일이나 따로 정한 조건이 있으면 세션에 전달합니다.
4. ~~테더캣 이름의 GitHub OAuth 앱을 만들고 기기 코드 방식(Device Flow)을 켭니다.~~ 끝났습니다(2026-12-31). 비밀번호는 만들지 않습니다.
5. 맥북에서 폰으로 연결을 눌러 브라우저가 열리는지 확인합니다.

## 여러 PC 연결 (S25)

시험용 PC로 할 수 있는 것은 안드로이드 실기기에서 확인했습니다. 아래는 실제 계정과 서버가 필요해 직접 합니다. 1.2.0으로 배포했으므로(2026-12-30) 평소 쓰는 앱과 production 중계 서버로 합니다.

1. Windows PC와 맥북의 앱을 1.2.0으로 업데이트합니다. 맥북에 처음 설치하면 **Windows PC와 같은 중계 서버**에 등록합니다. 등록 키와 Claude 로그인은 직접 입력합니다.
2. 쓰던 폰의 앱을 업데이트합니다. 다시 연결하지 않아도 지난 대화가 보이는지 봅니다.
3. 폰의 `설정` → `다른 PC 연결`로 맥북을 더하고 이름을 정합니다. 맥북과 Windows의 앱에서도 이름을 바꿔 봅니다.
4. 두 PC에서 차례로 승인이 필요한 일을 시키고, 앱을 닫은 채 알림을 눌러 맞는 PC의 방이 열리는지 봅니다.
5. 맥북의 연결을 지운 뒤 Windows의 알림은 오고 맥북의 알림은 오지 않는지 봅니다.
6. 안드로이드의 TalkBack을 켜고 PC 이름 버튼이 PC와 상태를 읽는지 듣습니다.
