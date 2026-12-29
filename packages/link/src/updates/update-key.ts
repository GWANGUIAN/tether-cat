import { hexToBytes } from '../bytes.js';

/**
 * 업데이트를 서명한 키의 공개 키입니다. 바꾸면 이미 설치한 앱은 새 버전을 거부하므로 그대로 둡니다.
 * `pnpm --filter @tethercat/relay update-key`로 만들었습니다.
 */
export const UPDATE_PUBLIC_KEY = hexToBytes(
  'd9844eebea7026db466a7de3760d602fd747340bdac7f57188351f391a2a9189',
);
