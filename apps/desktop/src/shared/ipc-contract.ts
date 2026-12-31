import { languageSchema } from '@tethercat/i18n';
import {
  type AppError,
  connectorTestResultSchema,
  fileRefSchema,
  permissionModeSchema,
  uuidSchema,
} from '@tethercat/protocol';
import { z } from 'zod';
import {
  type AppState,
  appStateSchema,
  closeActionSchema,
  MIN_BACKUP_PASSWORD,
  type Destination,
  themeSchema,
} from './app-state.js';

const none = z.undefined();
const connectorId = z.string().min(1).max(100);
const backupPassword = z.string().min(MIN_BACKUP_PASSWORD).max(200);
const connectorName = z.string().trim().min(1).max(60);

const fileName = z.string().trim().min(1).max(255);
/** 경로는 화면에 알리지 않습니다. */
const savedSchema = z.object({ savedId: uuidSchema.optional() });

/** renderer가 부를 수 있는 기능 전부입니다. main은 입력과 출력을 이 형식으로 검증합니다. */
export const ipcContract = {
  getState: { input: none, output: appStateSchema },
  registerRelay: {
    // 등록 키는 저장하거나 기록하지 않습니다.
    input: z.strictObject({
      url: z.string().trim().min(1).max(300),
      key: z.string().trim().min(1).max(300),
    }),
    output: none,
  },
  reconnectRelay: { input: none, output: none },
  /** 새 QR이나 코드를 만듭니다. 비밀 값이라 이 결과로만 보내고 저장하지 않습니다. */
  startPairing: {
    input: z.strictObject({ kind: z.enum(['qr', 'code']) }),
    output: z.object({ kind: z.enum(['qr', 'code']), value: z.string(), expiresAt: z.int() }),
  },
  cancelPairing: { input: none, output: none },
  /** `digits`는 답할 때 화면에 보이던 숫자입니다. 그사이 바뀌었으면 무시합니다. */
  answerPairing: {
    input: z.strictObject({ digits: z.string().min(1).max(20), matches: z.boolean() }),
    output: none,
  },
  /** 폰에 앱을 설치하는 일회용 주소입니다. 비밀 값이라 이 결과로만 보냅니다. */
  createInstallLink: { input: none, output: z.object({ url: z.url(), expiresAt: z.int() }) },
  revokeDevice: { input: z.strictObject({ id: uuidSchema }), output: none },
  /** 진행 중이면 끝내고 새로 시작합니다. */
  loginClaude: { input: z.strictObject({ mode: z.enum(['browser', 'console']) }), output: none },
  cancelClaudeLogin: { input: none, output: none },
  logoutClaude: { input: none, output: none },
  refreshClaude: { input: none, output: none },
  /** 폴더 선택 창은 main이 엽니다. renderer가 경로를 정하지 못하게 하려는 것입니다. */
  addWorkspace: { input: none, output: z.object({ added: z.boolean() }) },
  /** 운영체제 설정에서 폴더 접근을 허용하는 화면을 엽니다. */
  openFolderPermissions: { input: none, output: none },
  updateWorkspace: {
    input: z.strictObject({
      id: uuidSchema,
      name: z.string().trim().min(1).max(60).optional(),
      permissionMode: permissionModeSchema.optional(),
    }),
    output: none,
  },
  removeWorkspace: { input: z.strictObject({ id: uuidSchema }), output: none },
  updateSettings: {
    input: z.strictObject({
      theme: themeSchema.optional(),
      closeAction: closeActionSchema.optional(),
      launchAtLogin: z.boolean().optional(),
      keepAwakeForSchedules: z.boolean().optional(),
      notifications: z.boolean().optional(),
    }),
    output: none,
  },
  /** 앱을 다시 시작합니다. 하던 작업이 있으면 main이 먼저 묻습니다. */
  changeLanguage: { input: z.strictObject({ language: languageSchema }), output: none },
  /** 주소를 적어도 도메인만 저장합니다. */
  blockSite: { input: z.strictObject({ site: z.string().trim().min(1).max(300) }), output: none },
  unblockSite: { input: z.strictObject({ site: z.string().min(1).max(300) }), output: none },
  /** 연결을 시작하면 끝납니다. 결과는 상태로 옵니다. */
  connectConnector: {
    input: z.strictObject({ id: connectorId, method: z.string().max(40).optional() }),
    output: none,
  },
  checkConnector: { input: z.strictObject({ id: connectorId }), output: none },
  reopenConnectorBrowser: { input: z.strictObject({ id: connectorId }), output: none },
  /** 서비스에 넣을 코드입니다. 상태에 넣지 않고 화면이 보일 때만 읽습니다. */
  readConnectorCode: {
    input: z.strictObject({ id: connectorId }),
    output: z.object({ code: z.string() }),
  },
  disconnectConnector: { input: z.strictObject({ id: connectorId }), output: none },
  testConnector: { input: z.strictObject({ id: connectorId }), output: connectorTestResultSchema },
  addRemoteConnector: {
    input: z.strictObject({ name: connectorName, url: z.string().trim().min(1).max(2000) }),
    output: none,
  },
  /** main이 실행할 명령을 그대로 보여 주고 확인을 받습니다. */
  addLocalConnector: {
    input: z.strictObject({ name: connectorName, command: z.string().trim().min(1).max(4000) }),
    output: z.object({ added: z.boolean() }),
  },
  removeConnector: { input: z.strictObject({ id: connectorId }), output: none },
  registerConnectorClient: {
    // 상태나 기록에 남기지 않고 바로 암호화해 보관합니다.
    input: z.strictObject({
      group: z.string().max(40),
      id: z.string().trim().min(1).max(500),
      secret: z.string().trim().max(500),
    }),
    output: none,
  },
  /** 상단바의 나머지 버튼은 운영체제가 그리고 처리합니다. */
  hideToTray: { input: none, output: none },
  finishOnboardingStep: {
    input: z.strictObject({ step: z.enum(['workspace', 'phone']) }),
    output: none,
  },
  /** 저장할 곳은 main이 묻습니다. 암호는 저장하지 않습니다. 취소하면 `saved`가 `false`입니다. */
  createBackup: {
    input: z.strictObject({ password: backupPassword }),
    output: z.object({
      saved: z.boolean(),
      /** 다른 프로그램이 쓰고 있어 넣지 못한 파일의 수입니다. */
      skipped: z.int(),
    }),
  },
  /** 백업을 확인하고 main이 다시 묻습니다. 허락하면 앱을 다시 시작합니다. */
  restoreBackup: {
    input: z.strictObject({ password: z.string().min(1).max(200) }),
    output: z.object({ restarting: z.boolean() }),
  },
  dismissRestoreNotice: { input: none, output: none },
  renamePc: { input: z.object({ name: z.string() }), output: none },
  checkForUpdate: { input: none, output: none },
  downloadUpdate: { input: none, output: none },
  /** 하던 작업이 있으면 실패합니다. 성공하면 앱을 끝내고 설치합니다. */
  installUpdate: { input: none, output: none },
  /**
   * 채팅에서 받은 파일을 저장합니다. 저장할 곳은 main이 묻고, 파일의 내용도 main이 읽습니다. 취소하면
   * `savedId`가 없습니다.
   */
  saveFile: {
    input: z.strictObject({ blobId: fileRefSchema.shape.blobId, name: fileName }),
    output: savedSchema,
  },
  /** 내보낸 대화를 저장합니다. */
  saveText: { input: z.strictObject({ name: fileName, text: z.string() }), output: savedSchema },
  /** 방금 저장한 파일을 폴더에서 보여 줍니다. 파일을 열거나 실행하지 않습니다. */
  revealSaved: { input: z.strictObject({ savedId: uuidSchema }), output: none },
  /** 대화의 링크를 기본 브라우저로 엽니다. */
  openLink: { input: z.strictObject({ url: z.url({ protocol: /^https?$/ }) }), output: none },
  readLog: { input: none, output: z.object({ lines: z.array(z.string()) }) },
  openLogFolder: { input: none, output: none },
  /** 개발 실행에서만 받습니다. */
} as const;

export type IpcMethod = keyof typeof ipcContract;
type Input<M extends IpcMethod> = z.input<(typeof ipcContract)[M]['input']>;
type Output<M extends IpcMethod> = z.output<(typeof ipcContract)[M]['output']>;

/** Electron은 던진 오류의 종류를 지우므로 결과에 담아 보냅니다. */
export type IpcResult<T = unknown> = { ok: true; value: T } | { ok: false; error: AppError };

type IpcFunction<M extends IpcMethod> = (
  ...args: undefined extends Input<M> ? [] : [input: Input<M>]
) => Promise<IpcResult<Output<M>>>;

/** preload가 `window.tethercat`으로 공개하는 함수입니다. */
export type DesktopApi = { [M in IpcMethod]: IpcFunction<M> } & {
  /** 돌려받은 함수로 그만 받습니다. */
  onState(listener: (state: AppState) => void): () => void;
  onNavigate(listener: (destination: Destination) => void): () => void;
  sendChat(bytes: Uint8Array): void;
  onChat(listener: (bytes: Uint8Array) => void): () => void;
};
