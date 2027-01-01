import { describe, expect, it } from 'vitest';
import { classifyClick, classifyKey, classifyUrl } from './classify-risk.js';
import type { Target, TargetForm } from './target.js';

const target = (over: Partial<Target>): Target => ({
  kind: 'button',
  identity: '',
  name: '',
  isDisclosure: false,
  isSubmit: false,
  isMultiline: false,
  isSearch: false,
  isFile: false,
  isSensitive: false,
  isPayment: false,
  ...over,
});
const form = (over: Partial<TargetForm> = {}): TargetForm => ({
  method: 'post',
  action: 'https://example.com/form',
  submitName: '',
  isSearch: false,
  hasPayment: false,
  hasPassword: false,
  fields: [],
  ...over,
});
const field = (over: Partial<Target> = {}) => target({ kind: 'field', ...over });
const link = (name: string, href = 'https://example.com/a') =>
  classifyClick(target({ kind: 'link', name, href }));
const button = (name: string) => classifyClick(target({ name }));
const submit = (name: string, over?: Partial<TargetForm>) =>
  classifyClick(target({ name, isSubmit: true, form: form(over) }));
const fromUser = [{ label: 'Email', value: '[가림]', isFromUser: true }];

describe('버튼', () => {
  it.each([
    [
      'payment',
      ['Pay now', '결제하기', '주문하기', 'Place order', '구독 시작', 'Buy it now', '송금'],
    ],
    ['delete', ['Delete', '삭제', '모두 지우기', '회원 탈퇴', 'Cancel subscription', '주문 취소']],
    ['publish', ['Post', '게시하기', '댓글 등록', 'Share', 'Publish changes']],
    [
      'send',
      ['Send', '보내기', '문의 접수', 'SUBMIT', '회원가입', '동의합니다', 'Ｓｅｎｄ', 'Se\u200bnd'],
    ],
    ['interact', ['확인', 'OK', 'Go', '저장', 'Create', 'Continue', '적용하기', 'Generate']],
    ['unknown', ['', '👍', '...', '\ue000']],
    ['none', ['더보기', 'Close', '취소', '다음', '2', '✕', 'Add to cart', '메뉴 열기', '글쓰기']],
  ] as const)('%s', (risk, names) => {
    expect(names.map((name) => [name, button(name)])).toEqual(names.map((name) => [name, risk]));
  });

  it('위험한 말이 있으면 펼치기 버튼이어도 승인받는다', () => {
    expect(classifyClick(target({ name: '정렬 기준', isDisclosure: true }))).toBe('none');
    expect(classifyClick(target({ name: '삭제', isDisclosure: true }))).toBe('delete');
  });
});

describe('폼', () => {
  it('이름이 순해도 보내는 버튼은 승인받는다', () => {
    for (const name of ['다음', '취소', 'Create', '']) expect(submit(name)).toBe('send');
  });

  it('주소로만 보내는 폼은 이름이 있으면 평범한 버튼이다', () => {
    expect(submit('적용', { method: 'get' })).toBe('interact');
    expect(submit('', { method: 'get' })).toBe('unknown');
    expect(submit('결제', { method: 'get' })).toBe('payment');
  });

  it('카드 정보가 있으면 이름과 관계없이 결제다', () => {
    expect(submit('다음', { hasPayment: true })).toBe('payment');
    expect(submit('Log in', { hasPayment: true, fields: fromUser })).toBe('payment');
  });

  it('사용자가 폰에서 채운 로그인 폼만 승인 없이 보낸다', () => {
    for (const name of ['Login', 'Send OTP Code', '인증번호 받기', '확인', 'Verify OTP Code']) {
      expect([name, submit(name, { fields: fromUser })]).toEqual([name, 'none']);
    }
    const mixed = [...fromUser, { label: 'Memo', value: '내용', isFromUser: false }];
    expect(submit('Login', { fields: mixed })).toBe('send');
    expect(submit('Login')).toBe('send');
    expect(submit('계정 삭제', { fields: fromUser })).toBe('delete');
    expect(submit('Send message', { fields: fromUser })).toBe('send');
  });

  it('검색은 주소로 보내는 폼만 허용한다', () => {
    expect(submit('찾기', { isSearch: true, method: 'get' })).toBe('none');
    expect(submit('찾기', { isSearch: true })).toBe('send');
  });
});

it('링크는 짧은 이름과 주소로 판단한다', () => {
  expect(link('카드 결제 수수료가 내년부터 이렇게 달라집니다')).toBe('none');
  expect(link('삭제')).toBe('delete');
  expect(link('여기', 'https://example.com/items/3/delete')).toBe('delete');
  expect(link('여기', 'https://example.com/?action=delete&id=3')).toBe('delete');
  expect(link('Add Note')).toBe('none');
  expect(classifyUrl('https://example.com/delivery/confirmed')).toBe('none');
});

describe('Enter', () => {
  it('폼을 보내는 버튼과 똑같이 판단한다', () => {
    expect(classifyKey('Enter', field({ form: form({ submitName: '결제' }) }))).toBe('payment');
    expect(classifyKey('Enter', field({ form: form() }))).toBe('send');
    expect(
      classifyKey('Enter', field({ form: form({ submitName: 'Login', fields: fromUser }) })),
    ).toBe('none');
  });

  it('폼이 없거나 여러 줄 칸이면 보내는 동작으로 본다', () => {
    expect(classifyKey('Enter', field())).toBe('send');
    expect(classifyKey('Enter', field({ isMultiline: true }))).toBe('send');
    expect(classifyKey('Enter', field({ isSearch: true }))).toBe('none');
    expect(classifyKey('Enter', undefined)).toBe('unknown');
  });

  it('버튼에 초점이 있으면 누르는 것과 같다', () => {
    const remove = target({ name: '삭제' });
    expect(classifyKey('Enter', remove)).toBe('delete');
    expect(classifyKey('Space', remove)).toBe('delete');
    expect(classifyKey('Space', field())).toBe('none');
  });
});
