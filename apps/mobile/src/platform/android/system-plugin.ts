import { registerPlugin } from '@capacitor/core';

/** `SystemPlugin.java`입니다. */
interface SystemPlugin {
  openInChrome(options: { url: string }): Promise<void>;
  setRecentsHidden(options: { hidden: boolean }): Promise<void>;
  openNotificationSettings(): Promise<void>;
}

export const System = registerPlugin<SystemPlugin>('System');
