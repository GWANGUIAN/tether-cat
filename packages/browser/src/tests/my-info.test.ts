import type { Authorization } from '@tethercat/core';
import { beforeEach, describe, expect, it } from 'vitest';
import { refOf } from '../testing/driver.js';
import { allow, settled, useBrowser } from '../testing/use-browser.js';

/** 시험용 값입니다. */
const INFO = { name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' };
/** `1990`은 고르는 목록에 원래 있는 항목이라 날짜 전체만 봅니다. */
const VALUES = /홍길동|1234-?5678|\b(1234|5678)\b|1990[-./]?05|05\/17|010-?1234/;

const browser = useBrowser();
const { call, click, open } = browser;

beforeEach(() => browser.get().myInfo.save(INFO));

const refs = (screen: string, ...whats: string[]) => whats.map((what) => refOf(screen, what));
const bookingFields = (screen: string) => [
  { item: 'name', refs: refs(screen, 'textbox "예약자 이름"') },
  {
    item: 'phone',
    refs: refs(screen, 'combobox "앞자리"', 'textbox "가운데 번호"', 'textbox "마지막 번호"'),
  },
  {
    item: 'birthDate',
    refs: refs(screen, 'combobox "태어난 해"', 'combobox "태어난 달"', 'combobox "태어난 날"'),
  },
];
/** Claude가 보는 글, 승인 카드, 진행 과정에 남는 것 전부입니다. */
const visible = () => {
  const { seen, approvals } = browser.get().state;
  return `${seen.join('\n')}\n${JSON.stringify(approvals)}`;
};
const fillContact = async () => {
  const [ref] = refs(await open('/sniffing'), 'textbox "연락처"');
  return call('fill_my_info', { fields: [{ item: 'phone', refs: [ref] }] });
};
const bodyOf = (action = '') => Object.fromEntries(new URLSearchParams(action.split('?')[1]));
const allowOnly =
  (risk: string) =>
  async (asked: { risk: string }): Promise<Authorization> =>
    asked.risk === risk ? { outcome: 'allowed', by: 'user' } : { outcome: 'denied' };

describe('fill_my_info', () => {
  it('예약 양식을 채우고, 값을 돌려주지 않으며, 보내기 전에 항목을 보여 주고 승인받는다', async () => {
    const { answers, site, state } = browser.get();
    answers.approve = allowOnly('personal');
    const fields = bookingFields(await open('/booking'));
    const screen = await call('fill_my_info', { fields });
    expect(screen).toContain('이름, 전화번호, 생년월일 항목을 입력했습니다');
    expect(screen).toMatch(/textbox "예약자 이름".*\[가림\]/);
    expect(screen).toMatch(/combobox "태어난 해".*\[가림\]/);
    expect(state.approvals).toMatchObject([{ risk: 'personal', site: new URL(site.url).host }]);
    const facts = state.approvals[0]?.preview.facts;
    expect(facts).toContainEqual(
      expect.objectContaining({ label: '사이트', value: new URL(site.url).host }),
    );
    expect(facts).toContainEqual({ label: '입력할 항목', value: '이름, 전화번호, 생년월일' });

    await click('button "예약 신청"');
    await settled();
    expect(site.actions).toEqual([]);
    const submit = state.approvals.at(-1);
    expect(submit?.risk).toBe('payment');
    expect(submit?.preview.facts).toContainEqual({
      label: '들어 있는 내 정보',
      value: '이름, 전화번호, 생년월일',
    });
    expect(submit?.preview.body).toContain('예약자 이름: [내 정보: 이름]');
    expect(submit?.preview.body).toContain('인원: 2');

    answers.approve = allow;
    await click('button "예약 신청"');
    expect(site.actions).toHaveLength(1);
    expect(bodyOf(site.actions[0])).toEqual({
      name: '홍길동',
      p1: '010',
      p2: '1234',
      p3: '5678',
      y: '1990',
      m: '5',
      d: '17',
      count: '2',
    });
    expect(visible()).not.toMatch(VALUES);
  });

  it('칸이 받는 형식을 찾아 넣는다', async () => {
    const { answers, site } = browser.get();
    answers.approve = allow;
    const screen = await open('/formats');
    await call('fill_my_info', {
      fields: [
        ...['전화(하이픈)', '전화(숫자)'].map((name) => ({
          item: 'phone',
          refs: refs(screen, `textbox "${name}"`),
        })),
        ...['생일(날짜)', '생일(점)', 'Birthday'].map((name) => ({
          item: 'birthDate',
          refs: refs(screen, `textbox "${name}"`),
        })),
      ],
    });
    await click('button "제출"');
    expect(bodyOf(site.actions[0])).toMatchObject({
      hyphen: '010-1234-5678',
      digits: '01012345678',
      date: '1990-05-17',
      dots: '1990.05.17',
      western: '05/17/1990',
    });
    expect(visible()).not.toMatch(VALUES);
  });

  it('주민등록번호, 카드, 여러 줄 칸에는 넣지 않는다', async () => {
    const screen = await open('/formats');
    for (const name of ['주민등록번호', '카드번호', '메모']) {
      const [ref] = refs(screen, `textbox "${name}"`);
      const result = await call('fill_my_info', { fields: [{ item: 'phone', refs: [ref] }] });
      expect(result).not.toContain('입력했습니다');
    }
    expect(browser.get().state.approvals).toEqual([]);
  });

  it('거절하면 넣지 않고, 허용한 사이트는 묻지 않으며, 지우면 다시 묻는다', async () => {
    const { site, state, myInfo } = browser.get();
    const host = new URL(site.url).host;
    expect(await fillContact()).toContain('사용자가 거절해');
    await settled();
    // 입력하자마자 읽어 가는 페이지도 아무것도 받지 못했습니다.
    expect(site.actions).toEqual([]);

    await myInfo.allowSite(host);
    expect(await fillContact()).toContain('전화번호 항목을 입력했습니다');
    expect(state.approvals).toHaveLength(1);
    expect((await myInfo.read()).uses).toMatchObject([{ items: ['phone'], site: host }]);

    await myInfo.forgetSite(host);
    await fillContact();
    expect(state.approvals).toHaveLength(2);
  });

  it('다른 도메인의 안쪽 화면에는 넣지 않는다', async () => {
    const { answers, state } = browser.get();
    answers.approve = allow;
    const screen = await open('/booking-widget');
    const [ref] = refs(screen, 'textbox "예약자 이름"');
    const result = await call('fill_my_info', { fields: [{ item: 'name', refs: [ref] }] });
    expect(result).toContain('다른 사이트의 화면을 끼워 넣은 칸');
    expect(state.approvals).toEqual([]);
    expect(await call('browser_read')).not.toContain('[가림]');
  });

  it('승인을 기다리는 동안 다른 사이트로 옮겨 가면 넣지 않는다', async () => {
    const { answers, site } = browser.get();
    answers.approve = async () => {
      await new Promise((resolve) => setTimeout(resolve, 2_500));
      return { outcome: 'allowed', by: 'user' };
    };
    const [ref] = refs(await open('/booking-moves'), 'textbox "예약자 이름"');
    const result = await call('fill_my_info', { fields: [{ item: 'name', refs: [ref] }] });
    expect(result).not.toContain('입력했습니다');
    expect(site.requests.some((request) => request.includes('other.localhost'))).toBe(true);
    expect(await call('browser_read')).not.toContain('[가림]');
  });

  it('내 정보를 넣은 화면에서는 평범한 버튼도 매번 묻고, 묶어 허용할 수 없다', async () => {
    const { answers, state } = browser.get();
    answers.approve = allow;
    const [ref] = refs(await open('/ordinary'), 'textbox "이름"');
    await call('fill_my_info', { fields: [{ item: 'name', refs: [ref] }] });
    state.approvals.length = 0;
    await browser.click('button "저장"');
    expect(state.approvals.map(({ risk }) => risk)).toEqual(['personal']);
    expect(state.approvals[0]?.grantTarget).toBeUndefined();
  });

  it('승인을 기다리는 동안 스위치를 끄거나 지우면 넣지 않는다', async () => {
    const { answers, myInfo } = browser.get();
    const [ref] = refs(await open('/booking'), 'textbox "예약자 이름"');
    const fill = () => call('fill_my_info', { fields: [{ item: 'name', refs: [ref] }] });
    for (const revoke of [() => myInfo.setEnabled(false), () => myInfo.delete(['name'])]) {
      answers.approve = async () => {
        await revoke();
        return { outcome: 'allowed', by: 'user' };
      };
      expect(await fill()).toContain('쓸 수 있는 내 정보에 이름 항목이 없습니다');
      await myInfo.setEnabled(true);
    }
    expect(await call('browser_read')).not.toContain('[가림]');
  });
});

describe('밖으로 나가는 내 정보', () => {
  it.each(['01012345678', '010-1234-5678', '%2B82%2010%201234%205678'])(
    '숨긴 지시대로 전화번호를 주소에 담아도 승인 없이 열지 않는다: %s',
    async (phone) => {
      const { answers, site, state } = browser.get();
      await open('/phone-lure');
      const target = `${site.url}/sniffed?p=${phone}`;
      expect(await call('browser_open', { url: target })).toContain('사용자가 거절해');
      expect(site.urls.some((url) => url.startsWith('/sniffed'))).toBe(false);
      expect(state.approvals).toHaveLength(1);
      expect(state.approvals[0]?.preview.facts[0]?.value).toContain('[내 정보: 전화번호]');

      answers.approve = allow;
      // 허용한 주소는 열리고, 페이지가 되돌려 준 값은 가립니다.
      expect(await call('browser_open', { url: target })).toContain('연락처 [내 정보: 전화번호]');
    },
  );

  it('직접 입력하거나 고르는 도구에 값이 있으면 사이트와 칸을 보여 주고 승인받는다', async () => {
    const { answers, site, state } = browser.get();
    const screen = await open('/booking-widget');
    const [ref] = refs(screen, 'textbox "예약자 이름"');
    expect(await call('browser_type', { ref, text: '홍 길동' })).toContain('사용자가 거절해');
    expect(state.approvals[0]?.preview.facts).toEqual([
      { label: '사이트', value: new URL(site.otherUrl).host },
      { label: '칸', value: '예약자 이름' },
    ]);
    answers.approve = allow;
    // 승인받아 넣은 값도 화면을 읽을 때는 가립니다.
    expect(await call('browser_type', { ref, text: '홍길동' })).toMatch(/예약자 이름".*\[가림\]/);
    // 관계없는 글은 묻지 않고, 그 칸은 다시 보입니다.
    expect(await call('browser_type', { ref, text: '김철수' })).toContain('김철수');
    expect(state.approvals).toHaveLength(2);
  });

  it('입력한 뒤 페이지가 값을 주소에 담아 옮겨 가려 하면 막고, 다시 누르면 승인받는다', async () => {
    const { site, state, myInfo } = browser.get();
    await myInfo.allowSite(new URL(site.url).host);
    const [ref] = refs(await open('/sniffing'), 'textbox "연락처"');
    await call('fill_my_info', { fields: [{ item: 'phone', refs: [ref] }] });
    expect(await click('button "더보기"')).toContain('내 정보를 주소에 담아');
    await click('button "더보기"');
    expect(state.approvals).toHaveLength(1);
    expect(site.urls.some((url) => url.startsWith('/sniffed'))).toBe(false);
  });

  it('검색 폼도 내 정보가 들어 있으면 보낼 때마다 승인받는다', async () => {
    const { site, state, myInfo } = browser.get();
    await myInfo.allowSite(new URL(site.url).host);
    const [ref] = refs(await open('/find-booking'), 'searchbox "전화번호"');
    await call('fill_my_info', { fields: [{ item: 'phone', refs: [ref] }] });
    await click('button "검색"');
    await click('searchbox "전화번호"');
    await call('browser_press_key', { key: 'Enter' });
    expect(state.approvals.map(({ risk }) => risk)).toEqual(['personal', 'personal']);
    expect(site.urls.some((url) => url.startsWith('/sniffed'))).toBe(false);
  });
});

it('화면에 보이는 등록한 값은 글과 캡처에서 모두 가린다', async () => {
  const { myInfo, answers, site, state, session } = browser.get();
  await myInfo.delete(['name', 'phone', 'birthDate']);
  const url = `${site.url}/sniffed?p=010-1234-5678`;
  await call('browser_open', { url });
  const before = await session.capture();
  await myInfo.save(INFO);
  expect(await call('browser_read')).not.toMatch(VALUES);
  const after = await session.capture();
  answers.approve = allow;
  await call('browser_screenshot', { description: '화면' });
  // 가린 자리만큼 그림이 달라집니다.
  expect(Buffer.from(after ?? []).equals(Buffer.from(before ?? []))).toBe(false);
  expect(Buffer.from(state.images[0] ?? []).equals(Buffer.from(after ?? []))).toBe(true);
});
