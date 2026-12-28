import { AppErrorException, MY_INFO_ITEMS } from '@tethercat/protocol';
import { expect, it, vi } from 'vitest';
import { SecretStoreError } from '../ports/secret-store.js';
import { FakeClock } from '../testing/fake-clock.js';
import { MemorySecretStore } from '../testing/memory-secret-store.js';
import { MyInfoService } from './my-info-service.js';

const values = { name: '홍길동', phone: '+821012345678', birthDate: '1990-05-17' };

function setUp(secrets = new MemorySecretStore()) {
  const onError = vi.fn<(error: unknown) => void>();
  const open = () => new MyInfoService({ secrets, clock: new FakeClock(), onError });
  return { secrets, onError, open, service: open() };
}

it('일부만 바꾸거나 지워도 나머지는 남고, 다시 열어도 그대로다', async () => {
  const { service, open } = setUp();
  await service.save(values);
  await service.save({ phone: '+8221234567' });
  await service.delete(['birthDate']);
  expect((await service.read()).values).toEqual({ name: '홍길동', phone: '+8221234567' });
  expect(await open().read()).toEqual(await service.read());
});

it('함께 부른 변경을 하나도 잃지 않는다', async () => {
  const { service, open } = setUp();
  await Promise.all([
    service.save({ name: '홍길동' }),
    service.allowSite('a.test'),
    service.save({ phone: values.phone }),
    service.allowSite('b.test'),
    service.recordUse({ items: ['name'], site: 'a.test' }),
  ]);
  expect(await open().read()).toMatchObject({
    values: { name: '홍길동', phone: values.phone },
    sites: ['b.test', 'a.test'],
    uses: [{ items: ['name'], site: 'a.test' }],
  });
});

it('스위치를 끄면 바로 쓸 수 없지만, 값은 남고 나가는지는 계속 확인한다', async () => {
  const { service } = setUp();
  await service.save(values);
  await service.setEnabled(false);
  expect(await service.usable()).toEqual({});
  expect((await service.read()).values).toEqual(values);
  expect(await service.findIn('010-1234-5678')).toEqual(['phone']);
  await service.setEnabled(true);
  expect(await service.usable()).toEqual(values);
});

it.each([true, false])(
  '모두 지우면 사이트와 기록까지 사라지고 스위치(%s)는 그대로다',
  async (enabled) => {
    const { service, secrets, open } = setUp();
    await service.save(values);
    await service.allowSite('a.test');
    await service.recordUse({ items: ['name'] });
    await service.setEnabled(enabled);
    await service.delete(MY_INFO_ITEMS);
    expect(await open().read()).toEqual({ enabled, values: {}, sites: [], uses: [] });
    expect(secrets.values.get('my-info') ?? '').not.toContain('홍길동');
  },
);

it('암호화할 수 없으면 저장하지 않고 알린다', async () => {
  const { service, secrets, onError } = setUp();
  secrets.set = async () => {
    throw new SecretStoreError('unavailable');
  };
  await expect(service.save(values)).rejects.toThrow(AppErrorException);
  expect((await service.read()).values).toEqual({});
  expect(onError).toHaveBeenCalledOnce();
});

it('저장한 값을 열 수 없으면 폰에 알리고, 모두 지운 뒤 다시 등록할 수 있다', async () => {
  const { service, secrets, onError } = setUp();
  secrets.values.set('my-info', '{"values": {"name": "홍길동"');
  await expect(service.read()).rejects.toThrow(AppErrorException);
  await expect(service.save(values)).rejects.toThrow(AppErrorException);
  expect(await service.usable()).toEqual({});
  expect(JSON.stringify(onError.mock.calls.map(([error]) => String(error)))).not.toContain(
    '홍길동',
  );
  await service.delete(MY_INFO_ITEMS);
  await service.save({ name: '홍길동' });
  expect((await service.read()).values).toEqual({ name: '홍길동' });
});
