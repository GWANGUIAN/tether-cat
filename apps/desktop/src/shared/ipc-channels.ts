import type { IpcMethod } from './ipc-contract.js';

/** preload에 스키마까지 들어가지 않게 이름만 따로 둡니다. 빠뜨리면 타입 오류가 납니다. */
const methods: Record<IpcMethod, true> = {
  getState: true,
  registerRelay: true,
  reconnectRelay: true,
  startPairing: true,
  cancelPairing: true,
  answerPairing: true,
  revokeDevice: true,
  loginClaude: true,
  cancelClaudeLogin: true,
  logoutClaude: true,
  refreshClaude: true,
  addWorkspace: true,
  updateWorkspace: true,
  removeWorkspace: true,
  updateSettings: true,
  finishOnboardingStep: true,
  readLog: true,
  openLogFolder: true,
  devChat: true,
};

export const ipcMethods = Object.keys(methods);
export const channelOf = (method: string) => `tethercat:${method}`;
export const STATE_CHANNEL = 'tethercat:state';
