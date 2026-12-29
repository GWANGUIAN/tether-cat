import type { CliOptions, Configuration } from 'electron-builder';

/** 운영체제마다 다른 설치 파일의 설정입니다. */
export interface PackagePlan {
  targets: NonNullable<CliOptions['targets']>;
  config: Configuration;
  /** 만든 파일을 확인하고, 잘못됐으면 던집니다. */
  verify?: (files: readonly string[]) => void;
}
