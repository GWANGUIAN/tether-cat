import { homedir } from 'node:os';
import { join } from 'node:path';

export interface DataPaths {
  root: string;
  database: string;
  backups: string;
  secrets: string;
  /** 창의 크기와 위치 */
  windowState: string;
  /** 화면과 알림의 언어. DB를 열기 전에 읽어야 해서 따로 둡니다. */
  language: string;
  logs: string;
  /** Claude 실행 파일의 전용 `CLAUDE_CONFIG_DIR` */
  claude: string;
  /** 등록한 폴더가 없는 방의 전용 작업 폴더. 방마다 하나씩 만듭니다. */
  rooms: string;
  /** 폰에 보여 준 결과 파일의 사본 */
  blobs: string;
  /** 작업이 바꾼 파일의 원래 내용. 되돌릴 때 씁니다. */
  changes: string;
  /** 작업에 쓰는 전용 Chrome의 프로필. 사이트의 로그인 상태가 들어 있습니다. */
  browser: string;
  /** 작업이 웹사이트에서 내려받은 파일 */
  downloads: string;
  /** 이 앱의 새 버전 설치 파일. 켤 때마다 비웁니다. */
  updates: string;
  /** 파일이 필요 없는 짧은 Claude 실행이 쓰는 빈 폴더 */
  scratch: string;
  /** Electron이 쓰는 폴더. Windows에서는 `secrets`를 푸는 열쇠도 계정으로 보호된 채 이곳에 있습니다. */
  electron: string;
}

/**
 * `%APPDATA%`는 패키지 앱 안에서 실행하면 다른 곳으로 바뀔 수 있어 사용자 폴더를 씁니다.
 * 개발 실행은 설치한 앱과 폴더를 나눕니다. 같은 기기 키로 둘을 켜면 서로 연결을 끊습니다.
 */
export function resolveDataPaths(isPackaged: boolean): DataPaths {
  const root =
    process.env['TETHERCAT_DATA_DIR'] ??
    join(homedir(), isPackaged ? '.tethercat' : '.tethercat-dev');
  return {
    root,
    database: join(root, 'tethercat.db'),
    backups: join(root, 'backups'),
    secrets: join(root, 'secrets'),
    windowState: join(root, 'window.json'),
    language: join(root, 'language.json'),
    logs: join(root, 'logs'),
    claude: join(root, 'claude'),
    rooms: join(root, 'rooms'),
    blobs: join(root, 'blobs'),
    changes: join(root, 'changes'),
    browser: join(root, 'browser'),
    downloads: join(root, 'downloads'),
    updates: join(root, 'updates'),
    scratch: join(root, 'scratch'),
    electron: join(root, 'electron'),
  };
}
