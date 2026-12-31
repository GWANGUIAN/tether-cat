import { setLanguage } from '@tethercat/i18n';
import { afterEach, describe, expect, it } from 'vitest';
import {
  formatMyInfo,
  maskMyInfo,
  type MyInfoItem,
  myInfoValuesSchema,
  readMyInfo,
  splitKoreanPhone,
} from './my-info.js';

const now = new Date(2026, 11, 29, 9).getTime();
const read = (item: MyInfoItem, text: string) => readMyInfo(item, text, now);

describe('전화번호', () => {
  it.each([
    ['01012345678', '+821012345678'],
    ['010-1234-5678', '+821012345678'],
    ['010 1234 5678', '+821012345678'],
    ['010.1234.5678', '+821012345678'],
    ['０１０－１２３４－５６７８', '+821012345678'],
    ['+82 10-1234-5678', '+821012345678'],
    ['+82 (0)10-1234-5678', '+821012345678'],
    ['0082 10 1234 5678', '+821012345678'],
    ['011-123-4567', '+82111234567'],
    ['02-123-4567', '+8221234567'],
    ['031-1234-5678', '+823112345678'],
    ['070-1234-5678', '+827012345678'],
    ['+1 (555) 010-9999', '+15550109999'],
  ])('%s', (text, saved) => expect(read('phone', text)).toBe(saved));

  it.each([
    '',
    '010-1234-567',
    '010-1234-56789',
    '1234',
    '010-abcd-5678',
    '099-1234-5678',
    '+82 1',
  ])('%s는 받지 않는다', (text) => expect(read('phone', text)).toBeUndefined());

  it('나누고, 읽기 쉽게 적고, 가운데를 가린다', () => {
    expect(splitKoreanPhone('+821012345678')).toEqual(['010', '1234', '5678']);
    expect(splitKoreanPhone('+8221234567')).toEqual(['02', '123', '4567']);
    expect(splitKoreanPhone('+15550109999')).toBeUndefined();
    expect(formatMyInfo('phone', '+821012345678')).toBe('010-1234-5678');
    expect(maskMyInfo('phone', '+821012345678')).toBe('010-••••-5678');
    expect(maskMyInfo('phone', '+15550109999')).toBe('+15••••999');
  });
});

describe('생년월일', () => {
  it.each(['1990-05-17', '1990.5.17', '1990. 5. 17.', '1990/05/17', '19900517', '1990년 5월 17일'])(
    '%s',
    (text) => expect(read('birthDate', text)).toBe('1990-05-17'),
  );

  it.each([
    ['없는 날짜', '1990-02-30'],
    ['윤년이 아닌 해의 2월 29일', '2023-02-29'],
    ['미래', '2026-12-30'],
    ['너무 오래된 날짜', '1899-12-31'],
    ['두 자리 연도', '90-05-17'],
    ['글', '오월'],
  ])('%s는 받지 않는다', (_, text) => expect(read('birthDate', text)).toBeUndefined());

  it('오늘과 윤일은 받는다', () => {
    expect(read('birthDate', '2026-12-29')).toBe('2026-12-29');
    expect(read('birthDate', '2024-02-29')).toBe('2024-02-29');
  });

  it('읽기 쉽게 적고, 월과 일을 가린다', () => {
    expect(formatMyInfo('birthDate', '1990-05-17')).toBe('1990년 5월 17일');
    expect(maskMyInfo('birthDate', '1990-05-17')).toBe('1990년 ••월 ••일');
  });
});

describe('이름', () => {
  it.each([
    [' 홍길동 ', '홍길동'],
    ['Hong  Gildong', 'Hong Gildong'],
    ["Anne-Marie O'Neil", "Anne-Marie O'Neil"],
  ])('%s', (text, saved) => expect(read('name', text)).toBe(saved));

  it.each(['', '홍', '홍길동1', '<b>홍</b>', '가'.repeat(51)])('%s는 받지 않는다', (text) =>
    expect(read('name', text)).toBeUndefined(),
  );
});

it('저장할 형식으로 바꾸지 않은 값은 규격에 맞지 않는다', () => {
  expect(myInfoValuesSchema.safeParse({ phone: '+821012345678' }).success).toBe(true);
  expect(myInfoValuesSchema.safeParse({ phone: '010-1234-5678' }).success).toBe(false);
  expect(myInfoValuesSchema.safeParse({ birthDate: '2999-01-01' }).success).toBe(false);
  expect(myInfoValuesSchema.safeParse({ address: '서울' }).success).toBe(false);
});

describe('영어', () => {
  afterEach(() => setLanguage('ko'));

  it('생년월일을 숫자로 적습니다', () => {
    setLanguage('en');
    expect(formatMyInfo('birthDate', '1990-05-07')).toBe('1990-05-07');
    expect(maskMyInfo('birthDate', '1990-05-07')).toBe('1990-••-••');
  });
});
