/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 아이폰 웹 앱을 빌드할 때만 `web`입니다. */
  readonly VITE_TARGET?: 'web';
}
