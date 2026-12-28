import { describe, expect, it } from 'vitest';
import { showsHost, toHttpsUrl } from './safe-url.js';

describe('toHttpsUrl', () => {
  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java\nscript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'http://example.com',
    'file:///C:/Windows',
    '//example.com',
    '/settings',
    '',
  ])('%j는 열지 않는다', (value) => {
    expect(toHttpsUrl(value)).toBeNull();
  });

  it('https 주소는 연다', () => {
    expect(toHttpsUrl('https://example.com/a')?.host).toBe('example.com');
  });
});

describe('showsHost', () => {
  const url = new URL('https://evil.example/login');

  it('글에 적힌 도메인이 실제와 다르면 알아챈다', () => {
    expect(showsHost('https://bank.example/login', url)).toBe(false);
    expect(showsHost('evil.example@bank.example', url)).toBe(false);
    expect(showsHost('은행 로그인', url)).toBe(false);
  });

  it('글이 실제 주소이면 도메인을 또 보여 주지 않는다', () => {
    expect(showsHost('https://evil.example/login', url)).toBe(true);
    expect(showsHost('evil.example/login', url)).toBe(true);
  });
});
