// 개인용 Windows 설치 파일을 만듭니다. 서명하지 않으므로 다른 사람에게 주지 않습니다.
import { dirname, join } from 'node:path';
import { findBundledExecutable } from '@tethercat/agent/bundled-executable';
import { build, Platform } from 'electron-builder';
import { appDir } from './vite-config.ts';

const claudeDir = dirname(findBundledExecutable('win32', 'x64'));

await build({
  projectDir: appDir,
  targets: Platform.WINDOWS.createTarget('nsis'),
  publish: 'never',
  config: {
    appId: 'com.tethercat.desktop',
    productName: 'TetherCat',
    // 설치 폴더 이름이 됩니다. 넣지 않으면 패키지 이름인 @tethercatdesktop이 됩니다.
    extraMetadata: { name: 'TetherCat' },
    electronVersion: '45.8.2',
    directories: { output: 'release' },
    // 코드는 모두 dist에 묶여 있습니다. 내부 패키지의 의존성을 electron-builder가 찾게 하지 않습니다.
    files: ['dist/**', 'package.json', '!node_modules/**'],
    asar: true,
    npmRebuild: false,
    // asar 안에서는 실행할 수 없어 밖에 둡니다. 고치지 않은 파일 그대로 넣습니다.
    extraResources: [{ from: claudeDir, to: 'claude', filter: ['claude.exe', 'LICENSE.md'] }],
    win: {
      icon: join(appDir, 'dist/assets/icon-256.png'),
      signAndEditExecutable: true,
    },
    nsis: {
      oneClick: true,
      perMachine: false,
      artifactName: 'TetherCat-Setup-${version}.${ext}',
      deleteAppDataOnUninstall: false,
    },
    // 설치한 앱을 일반 Node처럼 실행하거나 코드를 바꿔 넣는 길을 막습니다.
    electronFuses: {
      runAsNode: false,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      enableEmbeddedAsarIntegrityValidation: true,
      onlyLoadAppFromAsar: true,
      grantFileProtocolExtraPrivileges: false,
    },
  },
});
