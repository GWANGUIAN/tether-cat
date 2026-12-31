import { type PluginListenerHandle, registerPlugin } from '@capacitor/core';
import { localeTag } from '@tethercat/protocol';
import type { Dictation, DictationEnd } from '../dictation.js';
import { stopLater } from './stop-later.js';

/** `SpeechPlugin.java`입니다. 늦게 온 이전 결과를 가리려고 들을 때마다 `id`를 정합니다. */
interface SpeechPlugin {
  isAvailable(): Promise<{ value: boolean }>;
  start(options: { id: number; language: string }): Promise<void>;
  stop(options: { id: number }): Promise<void>;
  cancel(options: { id: number }): Promise<void>;
  addListener(
    name: 'text',
    listener: (heard: { id: number; text: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    name: 'end',
    listener: (end: { id: number; reason: DictationEnd }) => void,
  ): Promise<PluginListenerHandle>;
}

const Speech = registerPlugin<SpeechPlugin>('Speech');

let lastId = 0;

export const androidDictation: Dictation = {
  isAvailable: async () => (await Speech.isAvailable()).value,
  listen: (onText) => {
    lastId += 1;
    const id = lastId;
    const ended = Promise.withResolvers<DictationEnd>();
    let isOver = false;
    const stopListening = [
      stopLater(
        Speech.addListener('text', (heard) => {
          if (heard.id === id && !isOver) onText(heard.text);
        }),
      ),
      stopLater(
        Speech.addListener('end', (end) => {
          if (end.id === id) finish(end.reason);
        }),
      ),
    ];
    const finish = (reason: DictationEnd) => {
      if (isOver) return;
      isOver = true;
      for (const stop of stopListening) stop();
      ended.resolve(reason);
    };
    Speech.start({ id, language: localeTag() }).catch(() => finish('failed'));
    return {
      stop: () => void Speech.stop({ id }),
      cancel: () => {
        finish('done');
        void Speech.cancel({ id });
      },
      ended: ended.promise,
    };
  },
};
