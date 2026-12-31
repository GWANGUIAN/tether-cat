import { t } from '../messages/index.js';

/** 내보낸 대화의 파일 이름입니다. 파일 이름에 쓸 수 없는 글자를 뺍니다. */
export function exportFileName(title: string): string {
  const name = title
    .replaceAll(/[\p{Cc}\\/:*?"<>|]/gu, ' ')
    .replaceAll(/\s+/gu, ' ')
    .trim()
    .replace(/^\.+/u, '');
  return `${name.slice(0, 60).trim() || t('rooms.chat')}.md`;
}
