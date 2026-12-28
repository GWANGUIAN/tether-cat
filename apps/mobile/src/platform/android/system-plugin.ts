import { registerPlugin } from '@capacitor/core';

/** `SystemPlugin.java`입니다. */
interface SystemPlugin {
  setRecentsHidden(options: { hidden: boolean }): Promise<void>;
  openNotificationSettings(): Promise<void>;
}

export const System = registerPlugin<SystemPlugin>('System');
