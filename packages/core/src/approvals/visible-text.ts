/** 줄바꿈과 탭을 뺀 제어 문자, 글자 방향을 바꾸거나 보이지 않는 문자입니다. 그림 문자를 잇는 문자는 뺍니다. */
const HIDDEN =
  // oxlint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b\u200c\u200e\u200f\u2028-\u202e\u2060-\u206f\u3164\ufeff\ufff9-\ufffc\u{e0000}-\u{e0fff}]|(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f])\u200d/gu;

/**
 * 승인 화면에 보이는 내용과 실제로 실행할 내용이 달라 보이지 않게, 숨은 문자를 `\u202e`처럼 드러냅니다.
 */
export const visibleText = (text: string): string =>
  text
    .replaceAll('\r\n', '\n')
    .replace(HIDDEN, (char) => `\\u${(char.codePointAt(0) ?? 0).toString(16).padStart(4, '0')}`);
