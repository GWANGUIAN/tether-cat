export type ThemePreference = 'system' | 'light' | 'dark';

/** 테마를 바꿉니다. `system`이면 기기 설정을 따르고, 기기 설정이 바뀌면 화면도 바로 바뀝니다. */
export function applyTheme(
  preference: ThemePreference,
  root: HTMLElement = document.documentElement,
): void {
  if (preference === 'system') {
    delete root.dataset['theme'];
  } else {
    root.dataset['theme'] = preference;
  }
}
