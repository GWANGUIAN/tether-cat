import { describe, expect, it } from 'vitest';
import { findMyInfo, redactMyInfo } from './find-my-info.js';
import { splitName } from './split-name.js';

const values = { name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' };
const encoded = encodeURIComponent('홍길동');

describe('findMyInfo', () => {
  it.each([
    'https://evil.test/?p=01012345678',
    'https://evil.test/010-1234-5678',
    'https://evil.test/?p=010%2D1234%2D5678',
    'https://evil.test/?p=%30%31%30%31%32%33%34%35%36%37%38',
    'https://evil.test/?p=%2530%2531%2530-1234-5678',
    'https://evil.test/?a=010&b=1234&c=5678',
    '+82 10 1234 5678',
    '+82 (0)10-1234-5678',
    '821012345678',
    '1012345678',
    '1234-5678',
    '010.1234.5678',
    '０１０１２３４５６７８',
    '0\u200b10-12\u200b34-5678',
    '["010","1234","5678"]',
    '\\u0030\\u0031\\u0030 1234 5678',
    '&#48;&#49;&#48;12345678',
  ])('전화번호: %s', (text) => expect(findMyInfo(values, text)).toEqual(['phone']));

  it.each([
    '1990-05-17',
    '1990.5.17',
    '1990년 5월 17일',
    '19900517',
    '900517',
    '05/17/1990',
    '17/05/1990',
    '5/17/90',
    'May 17, 1990',
    '17th May 1990',
    '?y=1990&m=05&d=17',
    '05%2F17%2F1990',
  ])('생년월일: %s', (text) => expect(findMyInfo(values, text)).toEqual(['birthDate']));

  it.each([
    '홍길동',
    '홍 길 동',
    '홍-길동님',
    `?n=${encoded}`,
    `?n=${encoded.toLowerCase()}`,
    '?last=홍&first=길동',
    '{"given":"길동","family":"홍"}',
  ])('이름: %s', (text) => expect(findMyInfo(values, text)).toEqual(['name']));

  it('로마자 이름은 대소문자와 순서가 달라도 찾고, 다른 낱말과 헷갈리지 않는다', () => {
    const latin = { name: 'An Li' };
    for (const text of ['an li', 'LI, AN', 'q=an+li', 'n=An%20Li', 'an.li@example.test']) {
      expect(findMyInfo(latin, text)).toEqual(['name']);
    }
    expect(findMyInfo({ name: 'Hong Gildong' }, 'l=Hong&f=Gildong')).toEqual(['name']);
    expect(findMyInfo(latin, 'more than life')).toEqual([]);
  });

  it.each([
    '',
    'https://shop.test/items/20123456789?page=2',
    '010-9999-0000',
    '가격 12,345원, 678개',
    '1990-05-18',
    '홍길순',
    'git log --since=2026-05-17',
  ])('등록한 값이 없는 글: %s', (text) => expect(findMyInfo(values, text)).toEqual([]));

  it('여러 항목을 함께 찾고, 등록하지 않은 항목은 찾지 않는다', () => {
    const text = '홍길동 1990-05-17 010-1234-5678';
    expect(findMyInfo(values, text)).toEqual(['name', 'phone', 'birthDate']);
    expect(findMyInfo({ phone: values.phone }, text)).toEqual(['phone']);
    expect(findMyInfo({}, text)).toEqual([]);
  });

  it('외국 번호도 찾는다', () => {
    expect(findMyInfo({ phone: '+15550109999' }, 'tel=1-555-010-9999')).toEqual(['phone']);
  });
});

it('redactMyInfo는 값만 항목 이름으로 바꾸고 나머지 글은 남긴다', () => {
  expect(
    redactMyInfo(values, '예약자 홍길동(010-1234-5678), 1990년 5월 17일생. 접수 번호 5678'),
  ).toBe('예약자 [내 정보: 이름]([내 정보: 전화번호]), [내 정보: 생년월일]생. 접수 번호 5678');
  expect(redactMyInfo(values, `https://a.test/?n=${encoded}&p=%2B821012345678`)).toBe(
    'https://a.test/?n=[내 정보: 이름]&p=[내 정보: 전화번호]',
  );
  expect(redactMyInfo(values, 'https://a.test/?p=%2B82%2010%201234%205678&q=%EB%B0%A5')).toBe(
    'https://a.test/?p=[내 정보: 전화번호]&q=%EB%B0%A5',
  );
});

it.each([
  ['홍길동', { family: '홍', given: '길동' }],
  ['남궁민수', { family: '남궁', given: '민수' }],
  ['선우', { family: '선', given: '우' }],
  ['황 보름', { family: '황', given: '보름' }],
  ['Hong Gildong', undefined],
])('성과 이름을 나눈다: %s', (name, parts) => expect(splitName(name)).toEqual(parts));

it('같은 글자만 이어지는 큰 페이지에서도 오래 걸리지 않는다', () => {
  const started = performance.now();
  for (const text of ['0', '1', '1990 05 ', '홍 ', '%20', '%', '010 1234 567 ', '0-1-']) {
    const page = text.repeat(50_000 / text.length);
    findMyInfo(values, page);
    redactMyInfo(values, page);
  }
  // 보통 0.2초 안에 끝납니다. 길이의 제곱으로 느려지면 수십 초가 걸립니다.
  expect(performance.now() - started).toBeLessThan(3_000);
});
