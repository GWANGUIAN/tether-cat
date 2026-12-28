import { describe, expect, it } from 'vitest';
import { type FieldHints, planFill } from './plan-fill.js';

const PHONE = '+821012345678';
const BIRTH = '1990-05-17';

const field = (hints: Partial<FieldHints> = {}): FieldHints => ({
  type: 'text',
  maxLength: -1,
  placeholder: '',
  about: '',
  options: [],
  ...hints,
});
const select = (labels: string[], about = '') =>
  field({ type: 'select', about, options: labels.map((label) => ({ label, value: '' })) });
const range = (from: number, to: number, unit = '') =>
  Array.from({ length: to - from + 1 }, (_, i) => `${from + i}${unit}`);

/** 칸마다 가장 먼저 넣어 볼 글이나 고를 항목의 이름입니다. */
function first(...args: Parameters<typeof planFill>): string[] | 'problem' {
  const plan = planFill(...args);
  if ('problem' in plan) return 'problem';
  return plan.fields.map((item, index) =>
    item.kind === 'text' ? item.texts[0] : (args[2][index]?.options[item.index]?.label ?? ''),
  );
}

describe('전화번호', () => {
  it.each([
    ['설명이 없으면 숫자만', {}, '01012345678'],
    ['예시에 하이픈이 있으면', { placeholder: '010-0000-0000' }, '010-1234-5678'],
    ['예시가 X면', { placeholder: '예) 010-XXXX-XXXX' }, '010-1234-5678'],
    ['하이픈 없이', { placeholder: "'-' 없이 입력" }, '01012345678'],
    ['숫자만', { about: '휴대폰 번호 (숫자만)' }, '01012345678'],
    ['국제 표기', { placeholder: '+82 10-0000-0000' }, '+82 10-1234-5678'],
    ['열한 글자까지', { maxLength: 11, placeholder: '010-0000-0000' }, '01012345678'],
  ])('%s', (_, hints, expected) =>
    expect(first('phone', PHONE, [field({ type: 'tel', ...hints })])).toEqual([expected]),
  );

  it('나뉜 칸에 나눠 적는다', () => {
    const boxes = [field({ maxLength: 3 }), field({ maxLength: 4 }), field({ maxLength: 4 })];
    expect(first('phone', PHONE, boxes)).toEqual(['010', '1234', '5678']);
    expect(first('phone', PHONE, [select(['선택', '010', '011']), field()])).toEqual([
      '010',
      '12345678',
    ]);
  });

  it('국가 번호를 고르는 목록이 앞에 있으면 함께 고른다', () => {
    const country = select(['United States (+1)', '대한민국 (+82)', 'Test (+820)']);
    expect(first('phone', PHONE, [country, field()])).toEqual(['대한민국 (+82)', '01012345678']);
    expect(first('phone', PHONE, [country, field(), field(), field()])).toEqual([
      '대한민국 (+82)',
      '010',
      '1234',
      '5678',
    ]);
  });

  it('맞지 않는 칸에는 넣지 않는다', () => {
    expect(first('phone', PHONE, [select(['011', '016']), field(), field()])).toBe('problem');
    expect(first('phone', PHONE, [field({ maxLength: 4 })])).toBe('problem');
    expect(first('phone', PHONE, [field(), field(), field(), field(), field()])).toBe('problem');
    expect(first('phone', '+15550109999', [field(), field()])).toBe('problem');
    expect(first('phone', '+15550109999', [field()])).toEqual(['+15550109999']);
  });
});

describe('생년월일', () => {
  it.each([
    ['설명이 없으면', {}, '1990-05-17'],
    ['날짜 칸', { type: 'date', placeholder: 'MM/DD/YYYY' }, '1990-05-17'],
    ['점', { placeholder: 'YYYY.MM.DD' }, '1990.05.17'],
    ['예시 날짜', { placeholder: '예: 2000/01/31' }, '1990/05/17'],
    ['이어서', { placeholder: 'YYYYMMDD' }, '19900517'],
    ['여섯 자리', { about: '생년월일 6자리' }, '900517'],
    ['YYMMDD', { placeholder: 'YYMMDD' }, '900517'],
    ['여덟 글자까지', { maxLength: 8 }, '19900517'],
    ['여섯 글자까지', { maxLength: 6 }, '900517'],
    ['월 먼저', { placeholder: 'MM/DD/YYYY' }, '05/17/1990'],
    ['일 먼저', { about: 'Date of birth (DD/MM/YYYY)' }, '17/05/1990'],
  ])('%s', (_, hints, expected) =>
    expect(first('birthDate', BIRTH, [field(hints)])).toEqual([expected]),
  );

  it.each([
    [
      '한국어 목록',
      [select(range(1920, 2026, '년')), select(range(1, 12, '월')), select(range(1, 31, '일'))],
      ['1990년', '5월', '17일'],
    ],
    [
      '영어 목록은 월이 먼저',
      [
        select(['Month', 'April', 'May', 'June']),
        select(range(1, 31)),
        select(range(1920, 2026)),
      ].map((item, i) => ({ ...item, about: ['month', 'day', 'year'][i] ?? '' })),
      ['May', '17', '1990'],
    ],
    [
      '설명이 없는 목록은 항목의 수로',
      [select(range(1, 31)), select(range(1, 12)), select(range(1920, 2026).toReversed())],
      ['17', '5', '1990'],
    ],
    [
      '두 자리 칸',
      [field({ maxLength: 4 }), field({ maxLength: 2 }), field({ maxLength: 2 })],
      ['1990', '05', '17'],
    ],
    [
      '연도가 마지막인 칸',
      [field({ maxLength: 2 }), field({ maxLength: 2 }), field({ maxLength: 4 })],
      ['05', '17', '1990'],
    ],
  ])('%s', (_, fields, expected) => expect(first('birthDate', BIRTH, fields)).toEqual(expected));
});

describe('이름', () => {
  it('한 칸이면 그대로, 두 칸이면 설명에 맞춰 나눈다', () => {
    expect(first('name', '홍길동', [field()])).toEqual(['홍길동']);
    expect(first('name', '홍길동', [field({ about: '성' }), field({ about: '이름' })])).toEqual([
      '홍',
      '길동',
    ]);
    const english = [field({ about: 'First name' }), field({ about: 'Last name' })];
    expect(first('name', '남궁민수', english)).toEqual(['민수', '남궁']);
  });

  it('성을 알 수 없는 로마자 이름은 나누지 않는다', () => {
    expect(first('name', 'Hong Gildong', [field(), field()])).toBe('problem');
  });
});
