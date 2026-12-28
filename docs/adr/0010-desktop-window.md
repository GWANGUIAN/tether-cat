# 0010. PC 앱의 창, 아이콘, 이름

- **상태:** 채택 (2026-12-28, S11b)
- **확인한 버전:** Electron 45.8.2, electron-builder 26.18.1, Windows 11

## Electron 아이콘이 보인 원인

작업 표시줄은 창에 지정한 아이콘보다 **앱 ID가 같은 시작 메뉴 바로 가기의 아이콘**을 먼저 씁니다. Electron은 알림 기능을 처음 쓸 때 시작 메뉴에 자기 아이콘으로 `Electron.lnk`를 만듭니다. 개발 실행이 설치본과 같은 앱 ID를 써서, 개발 실행을 한 번 하면 설치본의 작업 표시줄까지 Electron 아이콘으로 바뀌었습니다.

- 설치본의 앱 ID는 `com.tethercat.desktop` 그대로 두고, 개발 실행만 `com.tethercat.desktop.development`로 나눕니다.
- 개발 실행은 Electron이 바로 가기를 만든 뒤 아이콘만 고양이로 바꿉니다. 만드는 일이 끝났다는 신호가 없어 300ms를 기다립니다.
- Windows는 앱 ID마다 아이콘을 기억합니다. 이미 잘못 기억된 ID는 바로 가기를 고쳐도 한동안 그대로입니다. 덮어 설치한 직후 처음 켜진 창에서도 잠시 빈 아이콘이 보일 수 있고, 창을 다시 열면 고양이로 나옵니다.

## 결정

| 주제 | 선택 | 이유 |
|---|---|---|
| 상단바 | `titleBarStyle: 'hidden'`과 `titleBarOverlay` | 최소화, 최대화, 닫기를 Windows가 그려 창 맞춤 메뉴, 시스템 메뉴, 두 번 누르기가 그대로 동작함. 잃은 기능 없음 |
| 트레이로 내리기 | 화면이 그리는 버튼과 전용 IPC 하나 | Windows의 버튼 영역에는 버튼을 더할 수 없음 |
| 확인 창 | Windows 기본 대화 상자 | 창이 숨어 있을 때 트레이에서 눌러도 보임 |
| 트레이 메뉴 | `AppState`를 받는 순수 함수 `buildTrayMenu` | Electron 없이 상태별로 테스트함 |
| 설치 이름 | 설치할 때 Windows 표시 언어를 확인 | 설치 파일 하나로 "테더캣"과 "TetherCat"을 모두 지원함 |

## 조심할 점

- 상단바 높이 40px은 `main-window.ts`와 `app.css`의 `--titlebar-height`에 있습니다. 색도 `ui`의 토큰과 `main-window.ts` 두 곳에 있으므로 함께 바꿉니다.
- 제목 표시줄을 숨긴 창은 `setBounds`를 부를 때마다 1px쯤 커집니다. `placeWindow`가 늘어난 만큼 뺍니다.
- electron-builder의 이름 설정에는 NSIS 변수를 넣을 수 없습니다(`$`를 글자로 바꿈). `scripts/package.ts`가 만드는 `installer.nsh`에서 정의를 바꿉니다. electron-builder를 올리면 덮어 설치해 바로 가기와 제거 목록의 이름을 확인합니다.
- 기본 대화 상자가 떠 있는 동안 상단바에서 화면이 그리는 부분은 흐려지지 않습니다.
