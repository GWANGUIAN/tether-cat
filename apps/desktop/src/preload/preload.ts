import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  channelOf,
  CHAT_CHANNEL,
  ipcMethods,
  NAVIGATE_CHANNEL,
  STATE_CHANNEL,
} from '../shared/ipc-channels.js';

/** 돌려받은 함수를 부르면 그만 받습니다. */
const listenTo = (channel: string) => (listener: (value: unknown) => void) => {
  const handle = (_event: IpcRendererEvent, value: unknown) => listener(value);
  ipcRenderer.on(channel, handle);
  return () => ipcRenderer.off(channel, handle);
};

// ipcRenderer를 그대로 주지 않고 정해진 함수만 공개합니다. 형식은 shared/ipc-contract.ts에 있습니다.
contextBridge.exposeInMainWorld('tethercat', {
  ...Object.fromEntries(
    ipcMethods.map((method) => [
      method,
      (input: unknown) => ipcRenderer.invoke(channelOf(method), input),
    ]),
  ),
  onState: listenTo(STATE_CHANNEL),
  onNavigate: listenTo(NAVIGATE_CHANNEL),
  sendChat: (bytes: unknown) => ipcRenderer.send(CHAT_CHANNEL, bytes),
  onChat: listenTo(CHAT_CHANNEL),
});
