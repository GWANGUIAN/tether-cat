export { checkPeerVersion, type PeerVersionResult } from './check-peer-version.js';
export { type SecretName, type SecretStore, SecretStoreError } from './ports/secret-store.js';
export type {
  Device,
  DeviceStore,
  NewRoom,
  NewRoomEvent,
  Room,
  RoomStore,
  SettingsStore,
  Store,
  Workspace,
  WorkspaceStore,
} from './ports/store.js';
export { type AppSettings, appSettingsSchema } from './settings/app-settings.js';
export {
  checkFolder,
  type FolderRejection,
  type ProtectedFolders,
} from './workspaces/folder-policy.js';
export {
  type FolderLookup,
  WorkspaceService,
  type WorkspaceView,
} from './workspaces/workspace-service.js';
