# 0003. 디자인 시스템의 기술 선택

- **상태:** 채택 (2026-12-28, S02)

## 결정

| 용도 | 선택 | 이유 |
|---|---|---|
| 동작과 접근성 | `radix-ui` | 포커스, 키보드, 화면 낭독기 처리를 직접 만들지 않음 |
| 스타일 | Tailwind CSS 4 | 토큰이 CSS 변수라 테마를 바꿔도 다시 그리지 않음 |
| 아이콘 | Phosphor | 끝이 둥글어 고양이와 어울리고, 같은 모양을 굵기와 채움으로 구분 |
| 모션 | CSS와 포인터 이벤트 | 필요한 모션이 적어 라이브러리를 넣지 않음 |
| 검사 | Storybook + Vitest(Chromium) | 스토리 하나로 상태 확인, 상호작용, 접근성, 잘림을 함께 검사 |

## 앱에서 쓰는 방법

1. CSS에서 `@import '@tethercat/ui/styles.css'`를 하고, 앱의 소스를 `@source`로 더합니다.
2. Vite에 `@tailwindcss/vite`를 넣고 **`build.cssTarget`을 `chrome140`으로 정합니다.** 기본값이면 빌드할 때만 `light-dark()`가 옛 문법으로 바뀌어, 화면 일부에 다른 테마를 줄 수 없습니다.
3. 가장 바깥에 `TooltipProvider`와 `ToastProvider`를 두고 `applyTheme`으로 테마를 정합니다.

## 조심할 점

- **Chromium 140 이상을 기준으로 만들고 확인했습니다.** 탭의 선택 표시가 CSS 앵커를, 색이 `light-dark()`를 씁니다. 부드러운 모서리와 목록이 차례로 나타나는 모션은 지원하지 않으면 빠지기만 합니다. 실제 폰의 WebView 버전은 S08에서 확인합니다.
- 글자는 `rem`, 간격은 `px`입니다. 글자만 커지는 안드로이드의 글자 크기 설정과 같게 하려는 것입니다. 높이를 고정하지 않고 `min-h`를 씁니다.
- `ui`는 앱의 번들러만 읽으므로 모듈 해석을 `bundler`로 둡니다. Phosphor의 타입 선언도 이 방식에서만 풀립니다.
- OtpInput은 Radix에서 아직 `unstable_`인 부품을 씁니다. Radix를 올릴 때 스토리 테스트로 확인합니다.

## 검사 환경

`apps/storybook/vitest.config.ts`가 모든 스토리를 라이트 768px, 다크 360px, 글자 200% 360px(움직임 줄이기 켬)에서 엽니다. 스토리를 추가하면 접근성과 잘림 검사는 저절로 적용됩니다.

**접근성 검사 예외:** 메뉴와 선택 상자가 열린 스토리에서만 `aria-hidden-focus`를 끕니다. Radix가 뒤쪽을 `aria-hidden`으로 숨기고 포커스를 가두므로 실제로는 뒤쪽 버튼에 포커스가 가지 않습니다. 예외는 `src/a11y-exceptions.ts`에만 둡니다. 옆으로 스크롤되는 탭은 `data-allow-scroll-x`로 잘림 검사에서 뺍니다.
