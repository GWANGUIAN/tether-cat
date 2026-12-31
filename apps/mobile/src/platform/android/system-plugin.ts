import { registerPlugin } from '@capacitor/core';

/** `SystemPlugin.java`입니다. */
interface SystemPlugin {
  openInChrome(options: { url: string }): Promise<void>;
  setRecentsHidden(options: { hidden: boolean }): Promise<void>;
  /** 안드로이드 12까지는 아무 일도 하지 않습니다. */
  setLanguage(options: { language: string }): Promise<void>;
  openNotificationSettings(): Promise<void>;
}

export const System = registerPlugin<SystemPlugin>('System');
