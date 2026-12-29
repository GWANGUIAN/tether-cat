import type { LoginLauncher } from '@tethercat/agent';
import type { PathRules, ProtectedFolders } from '@tethercat/core';
import type { Release } from '@tethercat/protocol/relay';
import type { AppState } from '../../shared/app-state.js';

/**
 * 운영체제마다 다른 일입니다. 앱을 시작할 때 하나만 고르고, 다른 코드는 어느 운영체제인지 직접 묻지
 * 않습니다. Electron이 필요한 부분은 `DesktopLook`에 있습니다.
 */
export interface Platform {
  id: AppState['app']['platform'];
  pathRules: PathRules;
  /** 에이전트에 맡기지 않을 폴더입니다. `data`는 이 앱의 데이터 폴더입니다. */
  protectedFolders(data: string): ProtectedFolders;
  /** 폰에 보일 이 컴퓨터의 이름 */
  computerName(): string;
  /** 함께 넣은 공식 Claude 실행 파일의 이름 */
  claudeFile: string;
  login: LoginLauncher;
  /** 앱을 켠 방법 때문에 빠진 환경 변수를 채웁니다. */
  prepareEnvironment(): Promise<void>;
  /** 배포한 설치 파일의 종류입니다. 이 컴퓨터에 맞는 파일을 배포하지 않으면 없고, 업데이트를 확인하지 않습니다. */
  releaseFile?: keyof Release['files'];
  /** 창을 닫으면 묻지 않고 숨깁니다. 아니면 닫을 때 할 일을 설정에서 고릅니다. */
  closeOnlyHides: boolean;
  messages: {
    encryptionUnavailable: string;
    /** 폴더를 볼 권한이 없을 때 폰과 PC에 보일 안내 */
    folderDenied: string;
    /** 권한을 묻는 창에 아직 답하지 않았을 때 */
    folderUnanswered: string;
  };
}
