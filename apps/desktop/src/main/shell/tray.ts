import { join } from 'node:path';
import { app, Menu, nativeImage, Tray } from 'electron';
import type { AppState } from '../../shared/app-state.js';

export function createTray(assetsDir: string, onOpen: () => void) {
  const image = nativeImage.createEmpty();
  // 화면 배율마다 맞는 크기를 넣어 흐려지지 않게 합니다.
  for (const [size, scaleFactor] of [
    [16, 1],
    [20, 1.25],
    [24, 1.5],
    [32, 2],
    [48, 3],
  ] as const) {
    const file = join(assetsDir, `tray-${String(size)}.png`);
    const dataURL = nativeImage.createFromPath(file).toDataURL();
    image.addRepresentation({ scaleFactor, width: size, height: size, dataURL });
  }
  const tray = new Tray(image);
  tray.setToolTip('TetherCat');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '열기', click: onOpen },
      { type: 'separator' },
      { label: '종료', click: () => app.quit() },
    ]),
  );
  tray.on('click', onOpen);

  return {
    update: (state: AppState) => tray.setToolTip(`TetherCat - ${describe(state)}`),
    destroy: () => tray.destroy(),
  };
}

function describe({ onboarding, relay, claude }: AppState): string {
  if (onboarding !== 'done') return '설정을 마쳐 주세요';
  if (relay.status !== 'connected') return '중계 서버에 연결되지 않음';
  if (claude.account.status !== 'signed_in') return 'Claude 로그인이 필요함';
  return '연결됨';
}
