# 0007. 안드로이드 앱의 틀과 저장소

- **상태:** 채택 (2026-12-28, S08)
- **확인한 기기:** 갤럭시 Z 플립6(SM-F741N), Android 17, WebView 159

## 폰의 저장소는 IndexedDB

디버그 앱에서 이벤트 1만 개를 넣고 비교했습니다. SQLite는 `@capacitor-community/sqlite`입니다.

| 항목 | IndexedDB | SQLite |
|---|---|---|
| 1만 개 넣기 | 1,405ms | 5,466ms |
| 앱을 켜서 저장소 열기 (5회) | 12~20ms | 15~29ms |
| 방 목록 읽기 (켠 직후) | 1.1~1.7ms | 2.1~2.7ms |
| 이벤트 50개 읽기 (켠 직후) | 1.2~1.6ms | 10.6~14.1ms |
| 이벤트 500개 읽기 (중앙값) | 5.6ms | 35.9ms |
| 이벤트 1개 더하기 (중앙값) | 0.8ms | 18.8ms |
| 쓰는 도중 강제 종료 8회 | 어긋남 0, 저장됐다고 답한 것의 유실 0 | 같음 |

플러그인은 값을 네이티브와 주고받을 때마다 JSON으로 바꿔서 느립니다. IndexedDB는 더 빠르고, 네이티브 의존성이 없으며, 같은 코드를 Chromium에서 시험할 수 있습니다. 저장 형식은 `client`의 `LocalStore` 규격 뒤에 있어 나중에 바꿀 수 있습니다.

기기 키는 IndexedDB에 두지 않습니다. Android Keystore의 키로 암호화해 백업되지 않는 폴더(`no_backup/`)에 저장합니다.

## Capacitor

- **웹 파일은 앱 안에 포함합니다.** 원격 주소의 화면을 띄우지 않습니다. 앱 밖의 주소는 폰의 브라우저로 엽니다.
- **CSP는 빌드할 때만 넣습니다.** 연결은 `https:`와 `wss:`만 허용합니다. 로컬 중계 서버로 시험할 때만 `vite build --mode device`로 `127.0.0.1`을 더 허용합니다. 네이티브의 평문 통신도 디버그 빌드에서 `127.0.0.1`만 허용합니다.
- **WebView 디버깅**은 Capacitor의 기본값대로 디버그 빌드에서만 켜집니다. 서명한 릴리스에서 꺼진 것을 확인했습니다.
- **QR 인식은 ZXing만 씁니다.** 플러그인에 딸려 오는 ML Kit은 빼서 앱 크기를 줄였습니다. 릴리스 APK는 약 5.9MB입니다.
- **테마 이름 `AppTheme.NoActionBar`를 바꾸지 않습니다.** Capacitor가 이 이름의 테마를 씌우고 WebView의 밝기를 정합니다. 라이브러리의 기본값은 어두운 테마입니다.

## 빌드

- 새 PC에서는 `ANDROID_HOME`을 정하거나 `android/local.properties`에 `sdk.dir`로 SDK 위치를 적습니다. 이 파일은 커밋하지 않습니다.
- JDK는 Android Studio에 든 것(25)을 쓰고 CI도 같은 버전입니다. QR 플러그인은 JDK 21을 따로 요구하므로 `android/build.gradle`에서 실행 중인 JDK를 쓰게 했습니다.
- 디버그 빌드의 앱 ID는 `com.tethercat.app.debug`, 이름은 "TetherCat 개발"입니다. 실제로 쓰는 앱과 그 대화를 건드리지 않고 나란히 설치합니다.
- 버전은 `apps/mobile/package.json`에서 읽습니다. `0.1.0`은 `versionCode` 100이 됩니다.
- 릴리스 서명 값은 `~/.tethercat/signing/android.properties`나 `TETHERCAT_SIGNING_PROPERTIES`가 가리키는 파일에서 읽습니다. 파일이 없으면 서명하지 않습니다.
- CI는 디버그 빌드만 하므로 서명 키와 비밀번호가 Gradle 캐시에 들어갈 일이 없습니다. 캐시는 오픈소스 방식(`cache-provider: basic`)을 씁니다. 기본 방식은 비공개 저장소에서 무료 체험으로만 제공됩니다.

## 남은 한계

카메라 권한을 거부하면 QR 플러그인이 영어 안내 창을 한 번 띄웁니다. 문구가 코드에 박혀 있어 바꿀 수 없습니다. 창을 닫으면 앱이 한국어로 코드 연결을 안내합니다.
