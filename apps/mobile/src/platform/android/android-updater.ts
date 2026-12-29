import { App } from '@capacitor/app';
import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';
import type { UpdateDownload, Updater } from '../updater.js';

/** `UpdatePlugin.java`입니다. */
interface UpdatePlugin {
  addListener(
    name: 'progress',
    listener: (progress: { percent: number }) => void,
  ): Promise<PluginListenerHandle>;
  download(options: UpdateDownload): Promise<void>;
  install(): Promise<{ opened: boolean }>;
}

const Update = registerPlugin<UpdatePlugin>('Update');

export const androidUpdater: Updater = {
  version: async () => (await App.getInfo()).version,
  download: async (options, onProgress) => {
    const progress = await Update.addListener('progress', ({ percent }) => onProgress(percent));
    try {
      await Update.download(options);
    } finally {
      await progress.remove();
    }
  },
  install: async () => ((await Update.install()).opened ? 'opened' : 'needs-permission'),
};
