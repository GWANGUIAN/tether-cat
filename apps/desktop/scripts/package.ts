// 개인용 Windows 설치 파일을 만듭니다. 서명하지 않으므로 다른 사람에게 주지 않습니다.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { findBundledExecutable } from '@tethercat/agent/bundled-executable';
import { build, Platform } from 'electron-builder';
import { appNames } from '../src/shared/app-name.ts';
import { appDir, distDir } from './vite-config.ts';

const claudeDir = dirname(findBundledExecutable('win32', 'x64'));

// 설치할 때 Windows 표시 언어를 보고 바로 가기와 제거 목록의 이름을 정합니다. 한국어의 언어 번호는
// 0x0412이고, NSIS는 BOM이 있어야 한글을 UTF-8로 읽습니다. electron-builder의 이름 설정은 `$`를 글자로
// 바꿔 변수를 쓸 수 없으므로, 만들어 둔 정의를 여기서 바꿉니다.
// 이전 설치본의 바로 가기는 electron-builder가 새로 만들지 않고 이름만 바꿉니다.
const installerScript = join(distDir, 'installer.nsh');
const chooseName = `
  System::Call 'kernel32::GetUserDefaultUILanguage() i.s'
  Pop $appDisplayName
  \${if} $appDisplayName == 1042
    StrCpy $appDisplayName "${appNames.ko}"
  \${else}
    StrCpy $appDisplayName "${appNames.other}"
  \${endIf}
`;
writeFileSync(
  installerScript,
  `\uFEFFVar appDisplayName
!macro useDisplayName NAME VALUE
  !ifdef \${NAME}
    !undef \${NAME}
    !define \${NAME} "\${VALUE}"
  !endif
!macroend
!insertmacro useDisplayName SHORTCUT_NAME "$appDisplayName"
!insertmacro useDisplayName UNINSTALL_DISPLAY_NAME "$appDisplayName \${VERSION}"
!macro customInit${chooseName}!macroend
!macro customUnInit${chooseName}!macroend
`,
);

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
    files: ['dist/**', '!dist/installer.nsh', 'package.json', '!node_modules/**'],
    asar: true,
    npmRebuild: false,
    // asar 안에서는 실행할 수 없어 밖에 둡니다. 고치지 않은 파일 그대로 넣습니다.
    extraResources: [{ from: claudeDir, to: 'claude', filter: ['claude.exe', 'LICENSE.md'] }],
    win: {
      icon: join(appDir, 'dist/assets/icon.ico'),
      signAndEditExecutable: true,
    },
    nsis: {
      oneClick: true,
      perMachine: false,
      include: installerScript,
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
