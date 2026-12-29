import type { MenuItemConstructorOptions } from 'electron';
import { expect, it, vi } from 'vitest';
import type { AppMenuActions } from '../desktop-look.js';
import { buildAppMenu } from './app-menu.js';

function open(devTools = false) {
  const actions = {
    open: vi.fn<AppMenuActions['open']>(),
    quit: vi.fn<AppMenuActions['quit']>(),
  };
  const items = buildAppMenu({ appName: '테더캣', actions, devTools }).flatMap(({ submenu }) =>
    Array.isArray(submenu) ? submenu : [],
  );
  return { actions, items };
}

const press = (item: MenuItemConstructorOptions | undefined) => {
  if (item?.click) Reflect.apply(item.click, undefined, []);
};

it('맥의 기본 단축키가 있고, 종료는 하던 작업을 묻는 앱의 종료를 부릅니다', () => {
  const { actions, items } = open();
  // 역할이 있는 항목은 Electron이 ⌘C, ⌘W 같은 단축키를 붙입니다.
  const roles = items.flatMap(({ role }) => role ?? []);
  expect(roles).toEqual(
    expect.arrayContaining(['undo', 'cut', 'copy', 'paste', 'selectAll', 'close', 'minimize']),
  );
  expect(roles).not.toContain('quit');
  press(items.find(({ accelerator }) => accelerator === 'Cmd+Q'));
  expect(actions.quit).toHaveBeenCalledOnce();
  press(items.find(({ accelerator }) => accelerator === 'Cmd+,'));
  expect(actions.open).toHaveBeenCalledWith('settings');
});

it('개발자 도구는 개발 실행에만 있습니다', () => {
  const [installed, development] = [open(false), open(true)].map(({ items }) =>
    items.map(({ role }) => role),
  );
  expect(installed).not.toContain('toggleDevTools');
  expect(development).toContain('toggleDevTools');
});
