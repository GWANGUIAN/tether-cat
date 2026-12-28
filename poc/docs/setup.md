# 설치와 실행

명령은 PowerShell에서 `poc/desktop` 폴더를 기준으로 실행합니다.

## 1. 준비

- Node.js 24, Google Chrome, Flutter 3.44, Android SDK
- `npm install` 실행. Electron 45는 실행 파일을 따로 받아야 하므로 이어서 `node node_modules/electron/install.js` 실행

## 2. Claude Pro 로그인 (최초 1회)

```powershell
npm run login
```

브라우저에서 Pro 계정으로 로그인합니다. 로그인 정보는 TetherCat 전용 폴더(`%USERPROFILE%\.tethercat-poc\claude`)에 저장되어 기존 Claude Code 설정과 섞이지 않습니다. 상태는 `npm run login:status`로 확인합니다.

## 3. PC 앱 설치

`release/TetherCat-PoC-Setup-0.1.0.exe`를 실행합니다. 코드 서명이 없어 SmartScreen 경고가 뜰 수 있습니다. 개발 중에는 `npm start`로 실행합니다.

설치 파일은 `npm run dist`로 다시 만듭니다.

## 4. 방화벽

폰이 PC에 접속하려면 TCP 8765 포트의 인바운드 연결이 허용되어야 합니다. 이 PC의 이더넷은 확인 당시(2026-12-28) **공용** 네트워크로 설정되어 있었습니다. 설치 후 이 PC에는 공용 네트워크용 허용 규칙이 만들어져 폰 연결이 됐습니다. 노트북처럼 카페 등 다른 네트워크에서도 쓰는 PC라면 집 네트워크를 **개인**으로 바꾸고 개인 네트워크만 허용하는 편이 안전합니다.

## 5. 안드로이드 앱 설치

APK 빌드(`poc/mobile`에서 실행):

```powershell
flutter build apk --release --target-platform android-arm64
```

결과는 `build/app/outputs/flutter-apk/app-release.apk`입니다. USB 디버깅을 켠 폰을 연결했다면 다음으로 설치합니다.

```powershell
adb install -r build/app/outputs/flutter-apk/app-release.apk
```

## 6. 연결과 사용

1. PC 앱에서 **폰 연결하기**를 누르고 폰 앱으로 QR을 스캔합니다. QR은 5분 동안 한 번만 쓸 수 있습니다.
2. 실제 사이트 검증용 계정을 <https://practice.expandtesting.com/notes/app/register>에서 직접 만듭니다. 공개 연습 사이트이므로 다른 곳에서 쓰지 않는 비밀번호를 사용합니다.
3. 폰에서 "expandtesting에 로그인해서 '테더캣 테스트' 노트 작성해"라고 보냅니다.

## 설정

`%USERPROFILE%\.tethercat-poc\config.json`을 만들면 기본값을 바꿀 수 있습니다. 예: `{"model": "claude-opus-5-6", "allowedDomains": ["practice.expandtesting.com"], "port": 8765}`

## 테스트

| 명령 | 내용 | Claude 사용량 |
|---|---|---|
| `npm test` | 단위, 서버, 브라우저 테스트 | 없음 |
| `npm run e2e:claude` | mock-site에서 실제 Claude로 시나리오 A·B | 있음 |
| `flutter test` (`poc/mobile`) | 앱 화면, PC 서버 통합 테스트 | 없음 |

`$env:ONLY='B'; $env:SLOW_INPUT_MS=90000`을 설정하고 E2E를 실행하면 폰 입력이 늦을 때를 확인할 수 있습니다.

## 문제 해결

| 증상 | 확인할 것 |
|---|---|
| 폰이 PC에 연결하지 못함 | 같은 네트워크인지, 공유기의 게스트 Wi-Fi나 기기 간 차단 기능, 위 방화벽 설정 |
| PC의 IP가 바뀐 뒤 재연결되지 않음 | PC에서 새 QR을 만들어 다시 연결 |
| "Claude 로그인이 필요합니다" | `npm run login` |
| Chrome이 열리지 않음 | TetherCat 전용 프로필을 쓰는 Chrome 창이 이미 열려 있는지 확인 |
