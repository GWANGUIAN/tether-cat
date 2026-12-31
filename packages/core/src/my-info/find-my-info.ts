import { tr } from '@tethercat/i18n';
import {
  MY_INFO_ITEMS,
  type MyInfoItem,
  myInfoLabels,
  type MyInfoValues,
  splitKoreanPhone,
} from '@tethercat/protocol';
import { splitName } from './split-name.js';

/**
 * 라틴, 그리스, 키릴, 아시아 문자의 범위입니다. `\p{L}`은 정규식을 준비하는 데만 1초 가까이 걸려 짧은
 * 글에서도 앱이 멈칫합니다.
 */
const LETTERS = 'A-Za-z\\u00c0-\\u052f\\u0600-\\u1fff\\u3041-\\ud7ff\\uf900-\\ufaff';
/** 글자 사이에 끼울 수 있는 기호입니다. 하이픈, 공백, 괄호, `","`까지 봅니다. */
const GAP = `[^\\d${LETTERS}]{0,3}`;
const escape = (text: string) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
const spaced = (text: string) => Array.from(text, escape).join(GAP);

const ENGLISH_MONTHS = [
  'jan(uary)?',
  'feb(ruary)?',
  'mar(ch)?',
  'apr(il)?',
  'may',
  'june?',
  'july?',
  'aug(ust)?',
  'sep(t(ember)?)?',
  'oct(ober)?',
  'nov(ember)?',
  'dec(ember)?',
];

interface Patterns {
  /** 이어서 적은 값입니다. 글에서 가릴 때도 씁니다. */
  exact: string[];
  /** 다른 글을 사이에 두고 나눠 적은 값입니다. 가리면 사이의 글도 사라지므로 찾을 때만 씁니다. */
  split: string[];
}

function patternsOf(item: MyInfoItem, value: string): Patterns {
  switch (item) {
    case 'name':
      return namePatterns(value);
    case 'phone':
      return phonePatterns(value);
    case 'birthDate':
      return birthDatePatterns(value);
  }
}

function namePatterns(name: string): Patterns {
  const words = name.split(' ');
  const orders = words.length > 1 ? [words, words.toReversed()] : [words];
  const forms = orders.map((order) => spaced(order.join('')));
  const korean = splitName(name);
  const pieces = korean ? [korean.family, korean.given] : words;
  // 짧은 로마자 이름이 다른 낱말의 일부와 겹치지 않게 합니다.
  const isLatin = /^[\p{Script=Latin}\p{M} .'’-]+$/u.test(name);
  const alone = (form: string) => (isLatin ? `(?<![${LETTERS}])${form}(?![${LETTERS}])` : form);
  return {
    exact: [
      ...forms.map(alone),
      ...orders.flatMap((order) => ['%20', '+', '%2B', '-', '_'].map((gap) => encoded(order, gap))),
    ],
    split:
      pieces.length > 1
        ? [pieces, pieces.toReversed()].map((order) =>
            order.map((piece) => alone(escape(piece))).join('[^]{1,24}?'),
          )
        : [],
  };
}

const encoded = (words: readonly string[], gap: string) =>
  words.map((word) => escape(encodeURIComponent(word))).join(escape(gap));

function phonePatterns(phone: string): Patterns {
  const parts = splitKoreanPhone(phone);
  if (!parts) return { exact: [spaced(phone.slice(1))], split: [] };
  const [, middle, last] = parts;
  return {
    // 앞의 0과 국가 번호는 있어도 없어도 같은 번호입니다. 선택 사항도 정해진 글자로 시작해야 긴 글을
    // 빨리 지나갑니다.
    exact: [
      `(?:(?:\\+|%2B|00)?82${GAP}(?:0${GAP})?|0${GAP})?${spaced(parts.join('').slice(1))}`,
      `(?<!\\d)${middle}${GAP}${last}(?!\\d)`,
    ],
    split: [`(?<!\\d)${middle}(?!\\d)[^]{0,40}?(?<!\\d)${last}(?!\\d)`],
  };
}

const notInNumber = (form: string) => `(?<!\\d)${form}(?!\\d)`;

function birthDatePatterns(date: string): Patterns {
  const [year = '', month = '', day = ''] = date.split('-');
  const short = year.slice(2);
  const m = `0?${Number(month)}`;
  const d = `0?${Number(day)}`;
  const name = ENGLISH_MONTHS[Number(month) - 1] ?? '';
  const gap = '\\s{0,3}(?:[-./\\\\,_년월일]|%2F|%2E)\\s{0,3}';
  const word = '[\\s,.]{0,4}';
  return {
    exact: [
      `${year}${month}${day}`,
      `${short}${month}${day}`,
      `(?:${year}|${short})${gap}${m}${gap}${d}일?`,
      `${m}${gap}${d}${gap}(?:${year}|${short})`,
      `${d}${gap}${m}${gap}(?:${year}|${short})`,
      `${year}\\s{1,3}${m}\\s{1,3}${d}`,
      `${d}(?:st|nd|rd|th)?${word}${name}${word}${year}`,
    ]
      .map(notInNumber)
      .concat(`(?<![${LETTERS}])${name}${word}${d}(?:st|nd|rd|th)?${word}${year}(?!\\d)`),
    split: [
      [year, m, d],
      [m, d, year],
      [d, m, year],
    ].map((order) => order.map(notInNumber).join('[^]{0,16}?')),
  };
}

const entries = (values: MyInfoValues): [MyInfoItem, string][] =>
  MY_INFO_ITEMS.flatMap((item): [MyInfoItem, string][] => {
    const value = values[item];
    return value === undefined ? [] : [[item, value]];
  });

/** 주소, JSON, HTML에 바꿔 적은 글을 원래 글로 되돌린 것까지 모두 봅니다. */
function readings(text: string): string[] {
  const found = new Set<string>();
  let current = text.normalize('NFKC');
  for (let round = 0; round < 4 && !found.has(current); round++) {
    found.add(current);
    found.add(current.replaceAll('+', ' '));
    current = decode(current).normalize('NFKC');
  }
  return [...found].map((reading) => reading.replace(/\p{Cf}/gu, ''));
}

const fromCode = (text: string, radix: number, original: string) => {
  const code = Number.parseInt(text, radix);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : original;
};

const decode = (text: string) =>
  text
    .replace(/(?:%[0-9a-f]{2})+/gi, (bytes) => {
      try {
        return decodeURIComponent(bytes);
      } catch {
        return bytes;
      }
    })
    .replace(/\\u\{?([0-9a-f]{4,6})\}?/gi, (all, code: string) => fromCode(code, 16, all))
    .replace(/\\x([0-9a-f]{2})/gi, (all, code: string) => fromCode(code, 16, all))
    .replace(/&#x([0-9a-f]{1,6});?/gi, (all, code: string) => fromCode(code, 16, all))
    .replace(/&#(\d{1,7});?/g, (all, code: string) => fromCode(code, 10, all));

/**
 * 글에 들어 있는 등록한 값을 표기가 달라도 찾습니다. 암호화하거나 여러 번에 나눠 적은 값은 찾지 못합니다
 * (ADR 0014).
 */
export function findMyInfo(values: MyInfoValues, text: string): MyInfoItem[] {
  const texts = readings(text);
  return entries(values).flatMap(([item, value]) => {
    const { exact, split } = patternsOf(item, value);
    const pattern = new RegExp([...exact, ...split].join('|'), 'iu');
    return texts.some((reading) => pattern.test(reading)) ? [item] : [];
  });
}

export const myInfoToken = (item: MyInfoItem) =>
  tr(`[내 정보: ${myInfoLabels[item]}]`, `[My info: ${myInfoLabels[item]}]`);

export interface MyInfoPattern {
  item: MyInfoItem;
  pattern: RegExp;
}

/** 화면에 보이는 값을 찾아 덮을 때 씁니다. */
export const myInfoPatterns = (values: MyInfoValues): MyInfoPattern[] =>
  entries(values).map(([item, value]) => ({
    item,
    pattern: new RegExp(patternsOf(item, value).exact.join('|'), 'iu'),
  }));

/** 등록한 값을 항목 이름으로 바꿉니다. */
export function redactMyInfo(values: MyInfoValues, text: string): string {
  const patterns = myInfoPatterns(values);
  const redact = (original: string) =>
    patterns.reduce(
      (result, { item, pattern }) => result.replace(new RegExp(pattern, 'giu'), myInfoToken(item)),
      original,
    );
  if (patterns.length === 0) return text;
  // 주소에 `%`로 바꿔 적은 부분은 되돌렸을 때 값이 나오면 바꿉니다.
  return redact(text).replace(/[^\s"'<>&?=#/]+/g, (part) => {
    if (!part.includes('%')) return part;
    const decoded = decode(part);
    const redacted = redact(decoded);
    return redacted === decoded ? part : redacted;
  });
}
