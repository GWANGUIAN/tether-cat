// 이 컴퓨터의 운영체제에 맞는 설치 파일을 만듭니다. 돈을 내는 인증서로 서명하지 않아 처음 열 때
// 운영체제가 막고, 사용자가 직접 허용해야 합니다.
import type { Configuration } from 'electron-builder';
import { build } from 'electron-builder';
import { appDir } from './vite-config.ts';
import { macosPackage } from './package-macos.ts';
import { windowsPackage } from './package-windows.ts';

const { targets, config, verify } =
  process.platform === 'darwin' ? macosPackage() : windowsPackage();

const common: Configuration = {
  appId: 'com.tethercat.desktop',
  productName: 'TetherCat',
  // 설치 폴더 이름이 됩니다. 넣지 않으면 패키지 이름인 @tethercatdesktop이 됩니다.
  extraMetadata: { name: 'TetherCat' },
  electronVersion: '45.8.2',
  directories: { output: 'release' },
  // 코드는 모두 dist에 묶여 있습니다. 내부 패키지의 의존성을 electron-builder가 찾게 하지 않습니다.
  files: ['dist/**', '!dist/installer.nsh', 'package.json', '!node_modules/**'],
  asar: true,
  npmRebuild: false,
  // 설치한 앱을 일반 Node처럼 실행하거나 코드를 바꿔 넣는 길을 막습니다.
  electronFuses: {
    runAsNode: false,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false,
  },
};

const files = await build({
  projectDir: appDir,
  targets,
  publish: 'never',
  config: { ...common, ...config },
});
verify?.(files);
