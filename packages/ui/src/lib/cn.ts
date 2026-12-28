import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// 토큰으로 새로 만든 이름입니다. 알려 주지 않으면 `text-label`과 `text-primary`를 같은 종류로 보고 하나를 지웁니다.
const merge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['caption', 'label', 'chat', 'body', 'title', 'display'],
      radius: ['card', 'sheet', 'control'],
      shadow: ['thumb', 'float'],
    },
  },
});

export function cn(...values: ClassValue[]): string {
  return merge(clsx(values));
}
