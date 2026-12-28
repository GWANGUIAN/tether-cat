import { AppErrorException, createAppError } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { goBack } from '../src/lib/back-stack.js';
import { FakePc } from './fake-pc.js';
import { openApp, openSyncedApp } from './render-app.js';

/** 시험용 값입니다. */
const VALUES = { name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' };

const button = (name: string | RegExp) => page.getByRole('button', { name, exact: true });
const field = (name: string) => page.getByRole('textbox', { name });
const openMyInfo = async () => {
  await button('설정').click();
  await button('내 정보').click();
};
const changes = (pc: FakePc) =>
  pc.requests.filter(({ type }) => type.startsWith('my_info.') && type !== 'my_info.read');

/** 폰의 저장소에 있는 것 전부입니다. */
async function stored(): Promise<string> {
  const names = (await indexedDB.databases()).flatMap(({ name }) => name ?? []);
  const databases = await Promise.all(names.map(readDatabase));
  return JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), databases]);
}

const finish = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.addEventListener('success', () => resolve(request.result));
    request.addEventListener('error', () => reject(request.error ?? new Error('IndexedDB')));
  });

async function readDatabase(name: string): Promise<unknown[]> {
  const db = await finish(indexedDB.open(name));
  const stores = [...db.objectStoreNames];
  const rows = await Promise.all(
    stores.map((store) => finish<unknown[]>(db.transaction(store).objectStore(store).getAll())),
  );
  db.close();
  return rows;
}

const failure = () =>
  new AppErrorException(createAppError('INTERNAL', '내 정보를 읽지 못했습니다.'));

it('등록하고 고치고 지우며, 다시 열면 PC에 있는 값을 가려서 보여 줍니다', async () => {
  const pc = new FakePc();
  await openSyncedApp(pc);
  await openMyInfo();
  await expect.element(page.getByText('등록하지 않음').nth(2)).toBeVisible();

  await button('전화번호').click();
  await expect.element(page.getByText(/PC에만 암호화해서 저장/)).toBeVisible();
  await expect.element(page.getByText(/Claude에 전달되고/)).toBeVisible();
  await userEvent.fill(field('전화번호'), '010 1234 5678');
  await button('저장').click();
  await expect.element(page.getByText('010-••••-5678')).toBeVisible();
  expect(pc.myInfo.values).toEqual({ phone: VALUES.phone });

  await button('생년월일').click();
  await userEvent.fill(field('생년월일'), '19900517');
  await button('저장').click();
  await expect.element(page.getByText('1990년 ••월 ••일')).toBeVisible();
  await button('생년월일 보기').click();
  await expect.element(page.getByText('1990년 5월 17일')).toBeVisible();
  await button('생년월일 가리기').click();

  await button('전화번호').click();
  await expect.element(field('전화번호')).toHaveValue('010-1234-5678');
  await userEvent.fill(field('전화번호'), '010-9876-5432');
  await button('저장').click();
  await expect.element(page.getByText('010-••••-5432')).toBeVisible();

  // 닫으면 값을 버리고, 열 때마다 PC에서 다시 받습니다.
  await button('닫기').click();
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  const reads = () => pc.requests.filter(({ type }) => type === 'my_info.read').length;
  const before = reads();
  await button('내 정보').click();
  await expect.element(page.getByText('010-••••-5432')).toBeVisible();
  expect(reads()).toBeGreaterThan(before);
  expect(await stored()).not.toMatch(/98765432|9876-5432|1990/);

  await button('전화번호').click();
  await button('이 항목 지우기').click();
  await expect.element(page.getByText(/이미 사이트에 보냈거나/)).toBeVisible();
  await button('지우기').click();
  await expect.element(page.getByText('010-••••-5432')).not.toBeInTheDocument();
  expect(pc.myInfo.values).toEqual({ birthDate: VALUES.birthDate });
});

it('없는 날짜, 앞으로의 날짜, 잘못된 전화번호는 보내지 않습니다', async () => {
  const pc = new FakePc();
  await openSyncedApp(pc);
  await openMyInfo();
  await button('생년월일').click();
  for (const text of ['19900230', '29990101', '900517']) {
    await userEvent.fill(field('생년월일'), text);
    await button('저장').click();
    await expect.element(page.getByText(/실제로 있는 지난 날짜/)).toBeVisible();
  }
  await button('취소').click();
  await button('전화번호').click();
  await userEvent.fill(field('전화번호'), '010-1234');
  await button('저장').click();
  await expect.element(page.getByText(/전화번호가 맞는지 확인해/)).toBeVisible();
  expect(changes(pc)).toEqual([]);
});

it('사용을 끄고, 허용한 사이트를 지우고, 쓴 기록을 보고, 모두 지웁니다', async () => {
  const pc = new FakePc();
  pc.myInfo = {
    enabled: true,
    values: VALUES,
    sites: ['booking.example.com'],
    uses: [
      { ts: Date.now() - 60_000, items: ['name', 'phone'], site: 'booking.example.com' },
      { ts: Date.now() - 120_000, items: ['birthDate'] },
    ],
  };
  await openSyncedApp(pc);
  await openMyInfo();
  await expect.element(page.getByText('booking.example.com에 입력함')).toBeVisible();
  await expect.element(page.getByText('Claude에 전달함')).toBeVisible();

  const toggle = page.getByRole('switch', { name: '에이전트가 내 정보 사용' });
  await toggle.click();
  await expect.element(toggle).not.toBeChecked();
  await button('booking.example.com 지우기').click();
  await expect.element(page.getByText('묻지 않고 입력하는 사이트')).not.toBeInTheDocument();
  await button('내 정보 모두 지우기').click();
  await button('지우기').click();
  await expect.element(page.getByText('등록하지 않음').nth(2)).toBeVisible();
  expect(pc.myInfo).toMatchObject({ enabled: false, values: {}, sites: [] });
});

it('PC와 연결되지 않으면 바꿀 수 없다고 알립니다', async () => {
  const pc = new FakePc();
  pc.myInfo = { ...pc.myInfo, values: VALUES };
  await openApp({ pc });
  await openMyInfo();
  await expect.element(page.getByText('PC와 연결되지 않아 바꿀 수 없어요')).toBeVisible();
  await expect.element(page.getByRole('list', { name: '등록한 항목' })).not.toBeInTheDocument();

  pc.connect();
  await expect.element(page.getByText('홍길동')).toBeVisible();
  pc.disconnect();
  await expect.element(page.getByText('PC와 연결되지 않아 바꿀 수 없어요')).toBeVisible();
  for (const name of ['이름', '내 정보 모두 지우기']) {
    await expect.element(button(name)).toBeDisabled();
  }
  await expect.element(page.getByRole('switch')).toBeDisabled();
});

it('PC에서 읽거나 저장하지 못하면 알리고, 적은 값은 남겨 둡니다', async () => {
  const pc = new FakePc();
  await openSyncedApp(pc);
  await button('설정').click();
  // 설정을 열면 사용량도 읽습니다. 그 요청이 대신 실패하지 않게 합니다.
  await expect.poll(() => pc.requests.some(({ type }) => type === 'usage.read')).toBe(true);
  pc.failNext = failure();
  await button('내 정보').click();
  await expect.element(page.getByText('내 정보를 읽지 못했습니다.')).toBeVisible();
  await button('다시 읽기').click();
  await button('이름').click();
  await userEvent.fill(field('이름'), '홍길동');
  pc.failNext = failure();
  await button('저장').click();
  await expect.element(page.getByText('내 정보를 읽지 못했습니다.')).toBeVisible();
  await expect.element(field('이름')).toHaveValue('홍길동');
});

it('뒤로 가기는 편집, 화면 차례로 닫고, 아이폰에는 위험을 알립니다', async () => {
  const pc = new FakePc();
  await openApp({ pc, secretInput: 'opt-in' });
  pc.connect();
  await openMyInfo();
  await button('이름').click();
  await expect.element(page.getByRole('dialog').getByText(/그 서버가 해킹되면/)).toBeVisible();
  goBack();
  await expect.element(page.getByRole('list', { name: '등록한 항목' })).toBeVisible();
  goBack();
  await expect.element(page.getByRole('dialog')).not.toBeInTheDocument();
  await expect.element(button('내 정보')).toBeVisible();
});
