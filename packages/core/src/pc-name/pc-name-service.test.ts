import { expect, it, vi } from 'vitest';
import { createMemoryStore } from '../testing/memory-store.js';
import { PcNameService } from './pc-name-service.js';

function setUp() {
  const { settings } = createMemoryStore();
  const onChange = vi.fn<() => void>();
  return {
    settings,
    onChange,
    name: new PcNameService({ settings, computerName: 'PC-1', onChange }),
  };
}

it('바꾼 이름을 저장하고, 비우면 컴퓨터 이름으로 돌아갑니다', () => {
  const { settings, onChange, name } = setUp();
  expect(name.get()).toBe('PC-1');
  name.rename('  집 PC ');
  expect(name.get()).toBe('집 PC');
  expect(settings.get().pcName).toBe('집 PC');
  name.rename('   ');
  expect(name.get()).toBe('PC-1');
  expect(settings.get().pcName).toBeNull();
  expect(onChange).toHaveBeenCalledTimes(2);
});

it('너무 길거나 줄바꿈과 제어 문자가 있으면 바꾸지 않습니다', () => {
  const { onChange, name } = setUp();
  name.rename('가'.repeat(30));
  for (const input of ['가'.repeat(31), '집\nPC', '집\u0000PC', '집\u2028PC', '집\u202ePC']) {
    expect(() => name.rename(input)).toThrow('INVALID_INPUT');
  }
  expect(name.get()).toBe('가'.repeat(30));
  expect(onChange).toHaveBeenCalledOnce();
});
