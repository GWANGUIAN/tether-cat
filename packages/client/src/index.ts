// 화면이 `link`에 직접 의존하지 않고 같은 방법으로 ID를 만듭니다.
export { createId } from '@tethercat/link';
export { findBlobIds } from './storage/blob-ids.js';
export { type CodePairingRequest, pairByCode, pairByQr } from './pairing/pair.js';
export {
  decodePairingBook,
  encodePairingBook,
  FIRST_STORE,
  type PairingBook,
  type PairingRecord,
  type SavedPc,
} from './pairing/pairing-record.js';
export type {
  CacheChanges,
  LocalStore,
  ReadingPosition,
  RoomRange,
  StoredMessage,
  StoredView,
  UploadFile,
} from './storage/local-store.js';
export { withMemoryCache } from './storage/memory-cache.js';
export type { SecretVault } from './storage/secret-vault.js';
export { Observable } from './sync/observable.js';
export { openLocalLink } from './sync/open-local-link.js';
export {
  type ClientLink,
  type LinkEvents,
  openPhoneLink,
  type RelayFeatures,
} from './sync/open-phone-link.js';
export type { OutboxMessage } from './sync/outbox.js';
export type { RoomOpening, RoomSession, RoomView } from './sync/room-session.js';
export type { StreamingAnswer } from './sync/streaming-answers.js';
export {
  type ApprovalAnswer,
  type ClientState,
  SyncClient,
  type SyncClientOptions,
} from './sync/sync-client.js';
