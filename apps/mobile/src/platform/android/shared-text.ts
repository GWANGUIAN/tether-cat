import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';

/** `SharedTextPlugin.java`입니다. */
interface SharedTextPlugin {
  addListener(
    name: 'shared',
    listener: (shared: { text: string }) => void,
  ): Promise<PluginListenerHandle>;
}

export const SharedText = registerPlugin<SharedTextPlugin>('SharedText');
