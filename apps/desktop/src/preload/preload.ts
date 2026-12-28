import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { channelOf, ipcMethods, STATE_CHANNEL } from '../shared/ipc-channels.js';

// ipcRenderer를 그대로 주지 않고 정해진 함수만 공개합니다. 형식은 shared/ipc-contract.ts에 있습니다.
contextBridge.exposeInMainWorld('tethercat', {
  ...Object.fromEntries(
    ipcMethods.map((method) => [
      method,
      (input: unknown) => ipcRenderer.invoke(channelOf(method), input),
    ]),
  ),
  onState: (listener: (state: unknown) => void) => {
    const handle = (_event: IpcRendererEvent, state: unknown) => listener(state);
    ipcRenderer.on(STATE_CHANNEL, handle);
    return () => ipcRenderer.off(STATE_CHANNEL, handle);
  },
});
