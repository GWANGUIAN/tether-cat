import type { IpcMethod } from './ipc-contract.js';

/** preload에 스키마까지 들어가지 않게 이름만 따로 둡니다. 빠뜨리면 타입 오류가 납니다. */
const methods: Record<IpcMethod, true> = {
  getState: true,
  registerRelay: true,
  reconnectRelay: true,
  startPairing: true,
  cancelPairing: true,
  answerPairing: true,
  createInstallLink: true,
  revokeDevice: true,
  loginClaude: true,
  cancelClaudeLogin: true,
  logoutClaude: true,
  refreshClaude: true,
  addWorkspace: true,
  openFolderPermissions: true,
  updateWorkspace: true,
  removeWorkspace: true,
  updateSettings: true,
  blockSite: true,
  unblockSite: true,
  connectConnector: true,
  checkConnector: true,
  reopenConnectorBrowser: true,
  readConnectorCode: true,
  disconnectConnector: true,
  testConnector: true,
  addRemoteConnector: true,
  addLocalConnector: true,
  removeConnector: true,
  registerConnectorClient: true,
  hideToTray: true,
  finishOnboardingStep: true,
  createBackup: true,
  restoreBackup: true,
  dismissRestoreNotice: true,
  renamePc: true,
  checkForUpdate: true,
  downloadUpdate: true,
  installUpdate: true,
  saveFile: true,
  saveText: true,
  revealSaved: true,
  openLink: true,
  readLog: true,
  openLogFolder: true,
  changeLanguage: true,
};

export const ipcMethods = Object.keys(methods);
export const channelOf = (method: string) => `tethercat:${method}`;
export const STATE_CHANNEL = 'tethercat:state';
/** 채팅의 메시지를 양쪽으로 나릅니다. 폰과 같은 형식을 인코딩한 바이트입니다. */
export const CHAT_CHANNEL = 'tethercat:chat';
/** main이 화면을 옮길 때 보냅니다. */
export const NAVIGATE_CHANNEL = 'tethercat:navigate';
