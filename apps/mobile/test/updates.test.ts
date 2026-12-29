import type { Release } from '@tethercat/protocol/relay';
import { expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import type { Updater } from '../src/platform/index.js';
import { FakePc } from './fake-pc.js';
import { openApp, openSyncedApp } from './render-app.js';

const button = (name: string) => page.getByRole('button', { name });
const android = { name: 'app.apk', size: 10, sha256: 'a'.repeat(64) };
const release: Release = {
  version: '1.1.0',
  protocolVersion: '7.0',
  releasedAt: 1,
  notes: '- 새로워진 점',
  files: { windows: android, android },
};

function createUpdater(version = '1.0.0') {
  return {
    version: async () => version,
    download: vi.fn<Updater['download']>(async (_, onProgress) => onProgress(100)),
    install: vi.fn<Updater['install']>(async () => 'opened'),
  };
}

function pcWithRelease() {
  const pc = new FakePc();
  pc.release = release;
  return pc;
}

it('새 버전을 알리고, 받아서 설치 화면을 엽니다', async () => {
  const updater = createUpdater();
  await openSyncedApp(pcWithRelease(), { updater });
  await expect.element(page.getByText('새 버전 1.1.0이 있어요', { exact: true })).toBeVisible();
  await button('보기').click();
  await expect.element(page.getByText('- 새로워진 점')).toBeVisible();
  await button('받아서 설치').click();
  await expect.element(page.getByText(/설치 화면에서 업데이트를 눌러/)).toBeVisible();
  expect(updater.download.mock.calls[0]?.[0]).toEqual({
    url: 'android/1.1.0',
    body: '{}',
    size: 10,
    sha256: android.sha256,
  });
  expect(updater.install).toHaveBeenCalledOnce();
});

it('PC와 연결되지 않아도 업데이트할 수 있습니다', async () => {
  await openApp({ pc: pcWithRelease(), updater: createUpdater() });
  await expect.element(page.getByText('새 버전 1.1.0이 있어요', { exact: true })).toBeVisible();
});

it('설치를 허용하지 않았으면 허용한 뒤 다시 누르게 합니다', async () => {
  const updater = createUpdater();
  updater.install.mockResolvedValueOnce('needs-permission');
  await openSyncedApp(pcWithRelease(), { updater });
  await button('보기').click();
  await button('받아서 설치').click();
  await expect.element(page.getByText(/이 앱의 설치를 허용한 뒤/)).toBeVisible();
  await page.getByRole('button', { name: '설치', exact: true }).click();
  await expect.element(page.getByText(/설치 화면에서 업데이트를 눌러/)).toBeVisible();
  expect(updater.download).toHaveBeenCalledOnce();
});

it('배포한 파일과 다르면 설치하지 않습니다', async () => {
  const updater = createUpdater();
  updater.download.mockRejectedValueOnce(new Error('wrong file'));
  await openSyncedApp(pcWithRelease(), { updater });
  await button('보기').click();
  await button('받아서 설치').click();
  await expect.element(page.getByText(/배포한 파일과 달라/)).toBeVisible();
  expect(updater.install).not.toHaveBeenCalled();
  await button('업데이트 확인').click();
  await expect.element(button('받아서 설치')).toBeVisible();
});

it('이미 최신이면 알리지 않습니다', async () => {
  await openSyncedApp(pcWithRelease(), { updater: createUpdater('1.1.0') });
  await button('설정').click();
  await expect.element(page.getByText('최신 버전이에요.')).toBeVisible();
  await expect.element(page.getByText('앱 버전 1.1.0')).toBeVisible();
});

it('아이폰 웹 앱에는 업데이트 항목이 없습니다', async () => {
  await openSyncedApp(pcWithRelease());
  await button('설정').click();
  await expect.element(page.getByRole('button', { name: /^내 정보/ })).toBeVisible();
  await expect.element(button('업데이트 확인')).not.toBeInTheDocument();
});
