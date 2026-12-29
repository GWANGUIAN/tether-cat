// 맥 설치 파일입니다. 이 맥의 칩에 맞는 것만 만들며, 배포는 Apple 칩용만 합니다.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { findBundledExecutable } from '@tethercat/agent/bundled-executable';
import { Arch, type Configuration, Platform } from 'electron-builder';
import { appNames } from '../src/shared/app-name.ts';
import type { PackagePlan } from './package-plan.ts';
import { appDir, distDir } from './vite-config.ts';

const folderReason = '폰에서 시킨 작업이 추가한 폴더의 파일을 읽고 고칠 때 씁니다.';
/** macOS가 접근을 물을 때 창에 함께 보이는 이유입니다. */
const usageDescriptions = {
  NSDocumentsFolderUsageDescription: folderReason,
  NSDesktopFolderUsageDescription: folderReason,
  NSDownloadsFolderUsageDescription: folderReason,
  NSRemovableVolumesUsageDescription: folderReason,
  NSNetworkVolumesUsageDescription: folderReason,
  NSFileProviderDomainUsageDescription: folderReason,
  NSLocalNetworkUsageDescription: '폰에서 시킨 작업이 집 안의 다른 기기에 접속할 때 씁니다.',
};

export function macosPackage(): PackagePlan {
  const claude = findBundledExecutable('darwin', process.arch);
  // Finder, Dock, 메뉴에 보이는 이름만 바꿉니다. 실제 폴더 이름은 언어와 관계없이 `TetherCat.app`입니다.
  const korean = join(distDir, 'mac', 'ko.lproj');
  mkdirSync(korean, { recursive: true });
  writeFileSync(
    join(korean, 'InfoPlist.strings'),
    `"CFBundleName" = "${appNames.ko}";\n"CFBundleDisplayName" = "${appNames.ko}";\n`,
  );
  const config: Configuration = {
    extraResources: [
      // asar 안에서는 실행할 수 없어 밖에 둡니다. 고치지 않은 파일 그대로 넣습니다.
      { from: dirname(claude), to: 'claude', filter: ['claude', 'LICENSE.md'] },
      { from: korean, to: 'ko.lproj' },
    ],
    mac: {
      icon: join(distDir, 'assets/icon-mac.png'),
      category: 'public.app-category.productivity',
      // Apple의 인증서 없이 표시만 합니다(ad-hoc). Apple 칩은 서명이 전혀 없는 앱을 실행하지 않습니다.
      identity: '-',
      hardenedRuntime: false,
      gatekeeperAssess: false,
      // Anthropic의 서명을 우리 서명으로 덮어쓰지 않습니다.
      signIgnore: ['/Contents/Resources/claude/'],
      extendInfo: { ...usageDescriptions, LSHasLocalizedDisplayName: true },
      minimumSystemVersion: '13.0',
    },
    dmg: {
      title: 'TetherCat',
      artifactName: 'TetherCat-${version}-${arch}.${ext}',
    },
  };
  const arch = process.arch === 'arm64' ? Arch.arm64 : Arch.x64;
  return {
    targets: Platform.MAC.createTarget('dmg', arch),
    config,
    verify: () => {
      const folder = process.arch === 'arm64' ? 'mac-arm64' : 'mac';
      verifyApp(join(appDir, 'release', folder, 'TetherCat.app'), claude);
    },
  };
}

const hashOf = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');
const checkSignature = (path: string) =>
  execFileSync('/usr/bin/codesign', ['--verify', '--strict', '--deep', path], { stdio: 'inherit' });

/** 함께 넣은 Claude가 원본과 같고, Anthropic의 서명과 앱의 서명이 모두 맞는지 확인합니다. */
function verifyApp(app: string, original: string): void {
  const bundled = join(app, 'Contents/Resources/claude/claude');
  if (hashOf(bundled) !== hashOf(original)) {
    throw new Error('설치 파일에 넣은 Claude 실행 파일이 원본과 다릅니다.');
  }
  execFileSync(
    '/usr/bin/codesign',
    [
      '--verify',
      '--strict',
      '-R=anchor apple generic and certificate leaf[subject.OU] = "Q6L2SF6YDW"',
      bundled,
    ],
    { stdio: 'inherit' },
  );
  checkSignature(app);
  console.log(`Claude 실행 파일이 원본과 같고 서명도 맞습니다: ${hashOf(bundled)}`);
}
