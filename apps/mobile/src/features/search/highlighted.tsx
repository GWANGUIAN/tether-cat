/** 찾은 말을 표시합니다. */
export function Highlighted({ text, query }: { text: string; query: string }) {
  const words = query.normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length === 0) return text;
  // 낱말에는 글자와 숫자만 있어 정규식 기호로 읽히지 않습니다. 괄호로 묶으면 홀수 자리가 찾은 말입니다.
  const parts = text.normalize('NFC').split(new RegExp(`(${words.join('|')})`, 'giu'));
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      // oxlint-disable-next-line react/no-array-index-key
      <mark key={index} className="rounded-sm bg-primary-soft text-text">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}
