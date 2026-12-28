const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tether', {
  state: () => ipcRenderer.invoke('state'),
  pair: () => ipcRenderer.invoke('pair'),
  unpair: () => ipcRenderer.invoke('unpair'),
  cancel: () => ipcRenderer.invoke('cancel'),
  onState: (fn) => ipcRenderer.on('state', (_e, s) => fn(s)),
});
