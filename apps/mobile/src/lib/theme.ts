import { applyTheme, type ThemePreference } from '@tethercat/ui';
import { useState } from 'react';
import { usePlatform } from './platform-context.js';

const KEY = 'theme';

/** 첫 화면을 그리기 전에 읽어야 해서 바로 읽을 수 있는 localStorage에 둡니다. 비밀 값이 아닙니다. */
export function savedTheme(): ThemePreference {
  const saved = localStorage.getItem(KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
}

export function useTheme(): [ThemePreference, (theme: ThemePreference) => void] {
  const platform = usePlatform();
  const [theme, setTheme] = useState(savedTheme);
  const change = (next: ThemePreference) => {
    localStorage.setItem(KEY, next);
    applyTheme(next);
    platform.applyTheme(next);
    setTheme(next);
  };
  return [theme, change];
}
