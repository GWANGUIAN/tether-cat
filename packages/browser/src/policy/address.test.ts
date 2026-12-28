import { describe, expect, it } from 'vitest';
import {
  type AddressPolicy,
  checkDocument,
  isAllowedResource,
  isInternalIp,
  parseSite,
} from './address.js';

const policy: AddressPolicy = {
  blockedSites: ['bank.example'],
  trustedOrigins: ['http://localhost:4000'],
};
const top = (url: string) => checkDocument(url, policy, true);

describe('열 수 있는 주소', () => {
  it.each([
    'https://example.com/a',
    'https://sub.example.co.kr:8443/',
    'about:blank',
    'https://8.8.8.8/',
  ])('%s 허용', (url) => expect(top(url)).toBeUndefined());

  it.each([
    'https://localhost/',
    'https://localhost./',
    'https://127.0.0.1/',
    'https://2130706433/',
    'https://0x7f.1/',
    'https://0177.0.0.1/',
    'https://0.0.0.0/',
    'https://10.1.2.3/',
    'https://172.20.0.1/',
    'https://192.168.0.1/',
    'https://169.254.169.254/latest/meta-data',
    'https://[::1]/',
    'https://[::ffff:127.0.0.1]/',
    'https://[::ffff:192.168.0.1]/',
    'https://[fd00::1]/',
    'https://[fe80::1]/',
    'https://[64:ff9b::c0a8:1]/',
    'https://router/',
    'https://nas.local/',
    'https://metadata.google.internal/',
    'https://app.localhost/',
  ])('%s 는 내부 주소', (url) => expect(top(url)).toBe('internal'));

  it.each([
    'http://example.com/',
    'file:///C:/Users/a.txt',
    'chrome://settings',
    'chrome-extension://abc/page.html',
    'devtools://devtools/',
    'view-source:https://example.com',
    'javascript:alert(1)',
    'data:text/html,hi',
    'ftp://example.com/',
    'http://localhost:4001/',
    '',
  ])('%s 는 https가 아님', (url) => expect(top(url)).toBe('not_https'));

  it('사용자가 막은 사이트는 하위 도메인까지 막는다', () => {
    expect(top('https://bank.example/')).toBe('blocked_site');
    expect(top('https://my.bank.example./')).toBe('blocked_site');
    expect(top('https://notbank.example/')).toBeUndefined();
  });

  it('구글 로그인은 화면 전체로 열 때만 막는다', () => {
    expect(top('https://accounts.google.com/signin')).toBe('google_login');
    expect(checkDocument('https://accounts.google.com/gsi/button', policy, false)).toBeUndefined();
  });

  it('하위 프레임도 내부 주소를 막고, 안에 적은 문서는 허용한다', () => {
    expect(checkDocument('https://192.168.0.1/', policy, false)).toBe('internal');
    expect(checkDocument('about:srcdoc', policy, false)).toBeUndefined();
  });

  it('테스트 사이트는 정확히 같은 origin만 허용한다', () => {
    expect(top('http://localhost:4000/a')).toBeUndefined();
    expect(top('https://localhost:4000/a')).toBe('internal');
  });
});

it('페이지가 부르는 데이터도 내부망으로 보내지 않는다', () => {
  expect(isAllowedResource('http://cdn.example.com/a.png', policy)).toBe(true);
  expect(isAllowedResource('wss://chat.example.com/', policy)).toBe(true);
  expect(isAllowedResource('http://192.168.0.1/admin', policy)).toBe(false);
  expect(isAllowedResource('ws://127.0.0.1:9222/', policy)).toBe(false);
  expect(isAllowedResource('https://bank.example/a.js', policy)).toBe(false);
  expect(isAllowedResource('file:///C:/a', policy)).toBe(false);
});

it('IP를 분류한다', () => {
  expect(isInternalIp('100.64.0.1')).toBe(true);
  expect(isInternalIp('172.32.0.1')).toBe(false);
  expect(isInternalIp('2606:4700::1111')).toBe(false);
  expect(isInternalIp('example.com')).toBe(false);
});

it('사용자가 적은 글에서 도메인을 뽑는다', () => {
  expect(parseSite(' https://www.Example.com/path ')).toBe('example.com');
  expect(parseSite('sub.example.com')).toBe('sub.example.com');
  expect(parseSite('example')).toBeUndefined();
  expect(parseSite('a b')).toBeUndefined();
});
