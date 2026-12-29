import type { DatabaseSync } from 'node:sqlite';
import { toSearchWords } from '@tethercat/core';

/**
 * SQLite의 전문 검색은 띄어쓴 낱말이나 세 글자(trigram)부터 찾을 수 있어 "회의"처럼 짧은 한국어 낱말을
 * 놓칩니다. 그래서 글을 두 글자씩 겹쳐 나눠 넣고, 이어진 조각을 찾습니다. 낱말의 마지막 글자도 따로 넣어
 * 한 글자로도 찾습니다.
 */
const toPairs = (word: string): string[] => {
  const chars = Array.from(word);
  return chars.length === 1 ? chars : chars.slice(1).map((char, index) => `${chars[index]}${char}`);
};

/** 예: "회의록" → "회의 의록 록" */
export const toIndexText = (text: string): string =>
  toSearchWords(text)
    .flatMap((word) => {
      const chars = Array.from(word);
      return chars.length === 1 ? chars : [...toPairs(word), ...chars.slice(-1)];
    })
    .join(' ');

/** 찾을 낱말이 없으면 `undefined`입니다. 낱말에는 글자와 숫자만 있어 검색 문법으로 읽히지 않습니다. */
export function toMatchQuery(query: string): string | undefined {
  const words = toSearchWords(query).map((word) =>
    Array.from(word).length === 1 ? `"${word}"*` : `"${toPairs(word).join(' ')}"`,
  );
  return words.length === 0 ? undefined : words.join(' AND ');
}

/** 이미 저장된 메시지를 검색에 넣는 마이그레이션이 씁니다. */
export function defineSearchFunctions(db: DatabaseSync): void {
  db.function('to_index_text', { deterministic: true }, (text) =>
    typeof text === 'string' ? toIndexText(text) : '',
  );
}
