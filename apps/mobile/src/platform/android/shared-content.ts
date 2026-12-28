import { Capacitor, type PluginListenerHandle, registerPlugin } from '@capacitor/core';
import type { SharedContent } from '../platform.js';

interface ReceivedContent {
  id: string;
  text: string;
  /** 앱의 임시 폴더에 복사한 파일입니다. */
  files: { path: string; name: string; mime: string }[];
  /** 읽지 못했거나 너무 커서 뺀 파일의 수입니다. */
  failed: number;
}

/** `SharedContentPlugin.java`입니다. */
interface SharedContentPlugin {
  addListener(
    name: 'shared',
    listener: (received: ReceivedContent) => void,
  ): Promise<PluginListenerHandle>;
  /** 복사한 파일을 지웁니다. */
  release(options: { id: string }): Promise<void>;
}

const Shared = registerPlugin<SharedContentPlugin>('SharedContent');

export const listenForShares = (listener: (shared: SharedContent) => void) =>
  Shared.addListener('shared', (received) => void readFiles(received).then(listener));

async function readFiles({ id, text, files, failed }: ReceivedContent): Promise<SharedContent> {
  const results = await Promise.allSettled(
    files.map(async ({ path, name, mime }) => {
      const response = await fetch(Capacitor.convertFileSrc(path));
      if (!response.ok) throw new Error('unreadable');
      return new File([await response.arrayBuffer()], name, { type: mime });
    }),
  );
  if (files.length > 0) void Shared.release({ id });
  const read = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
  return { text, files: read, failed: failed + results.length - read.length };
}
