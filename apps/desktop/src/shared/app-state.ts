import { connectorSummarySchema, permissionModeSchema, uuidSchema } from '@tethercat/protocol';
import { z } from 'zod';

export const themeSchema = z.enum(['system', 'light', 'dark']);

export const closeActionSchema = z.enum(['ask', 'tray', 'quit']);

/** 백업 파일은 밖으로 옮길 수 있어 암호를 이보다 짧게 정하지 못하게 합니다. */
export const MIN_BACKUP_PASSWORD = 8;

/** 설정 창의 화면입니다. */
export type PageId =
  | 'status'
  | 'devices'
  | 'workspaces'
  | 'connectors'
  | 'schedules'
  | 'templates'
  | 'my-info'
  | 'settings';

/** main이 여는 곳입니다. 트레이는 설정 창의 화면을, 알림은 채팅방을 엽니다. */
export type Destination = { page: PageId } | { roomId: string };

const loginModeSchema = z.enum(['browser', 'console']);

/** renderer가 그리는 모든 정보입니다. 비밀 값과 로그인 주소는 넣지 않습니다. */
export const appStateSchema = z.object({
  app: z.object({
    version: z.string(),
    pcName: z.string(),
    /** 이름을 비우면 쓰는 이름입니다. */
    computerName: z.string(),
    /** 문구와 상단바의 모양을 고릅니다. */
    platform: z.enum(['windows', 'macos']),
    /** 설치하지 않고 개발 중에 실행한 앱입니다. */
    isDevelopment: z.boolean(),
  }),
  onboarding: z.enum(['relay', 'claude', 'workspace', 'phone', 'done']),
  relay: z.object({
    /**
     * `locked`는 저장한 기기 키를 풀 수 없어 다시 등록해야 하는 상태이고, `secrets_unavailable`은 운영체제의
     * 보관소만 열리면 그대로 이어지는 상태입니다.
     */
    status: z.enum([
      'unregistered',
      'locked',
      'secrets_unavailable',
      'connecting',
      'connected',
      'disconnected',
      'rejected',
    ]),
    url: z.string().nullable(),
  }),
  /** 연결한 폰입니다. 해제한 폰은 없습니다. */
  devices: z.array(
    z.object({
      id: uuidSchema,
      name: z.string(),
      pairedAt: z.int(),
      /** 연결한 뒤 한 번도 접속하지 않았으면 `null`입니다. */
      lastSeenAt: z.int().nullable(),
      online: z.boolean(),
    }),
  ),
  /** 폰 연결 화면의 진행 상태입니다. QR의 내용과 코드는 비밀 값이라 넣지 않습니다. */
  pairing: z.discriminatedUnion('status', [
    z.object({ status: z.literal('idle') }),
    z.object({ status: z.literal('waiting') }),
    /** 코드로 연결할 때 폰의 숫자와 같은지 사용자가 확인해야 합니다. */
    z.object({
      status: z.literal('confirm'),
      phoneName: z.string(),
      digits: z.string(),
      /** PC에서는 답했고 폰의 답을 기다립니다. */
      answered: z.boolean(),
    }),
    z.object({
      status: z.literal('ended'),
      result: z.enum(['paired', 'failed', 'expired', 'too_many_failures']),
      phoneName: z.string().optional(),
    }),
  ]),
  claude: z.object({
    account: z.object({
      status: z.enum(['checking', 'signed_out', 'signed_in', 'unavailable']),
      email: z.string().optional(),
      plan: z.string().optional(),
    }),
    login: z.discriminatedUnion('phase', [
      z.object({ phase: z.literal('idle') }),
      z.object({ phase: z.literal('running'), mode: loginModeSchema }),
      z.object({
        phase: z.literal('ended'),
        result: z.enum(['succeeded', 'cancelled', 'timed_out', 'failed']),
      }),
    ]),
  }),
  /** 작업에 쓰는 Chrome입니다. */
  browser: z.object({ installed: z.boolean() }),
  workspaces: z.array(
    z.object({
      id: uuidSchema,
      name: z.string(),
      path: z.string(),
      permissionMode: permissionModeSchema,
      missing: z.boolean(),
    }),
  ),
  connectors: z.object({
    items: z.array(connectorSummarySchema),
    /** 사용자가 직접 추가해 목록에서 뺄 수 있는 연동과 그 주소나 명령입니다. */
    custom: z.array(z.object({ id: z.string(), target: z.string() })),
    /** 서비스에 직접 등록해야 쓸 수 있는 앱입니다. 등록한 값은 보내지 않습니다. */
    clients: z.array(
      z.object({
        group: z.string(),
        name: z.string(),
        help: z.array(z.string()),
        registered: z.boolean(),
        /** 이 앱으로 로그인하는 연동입니다. */
        connectorIds: z.array(z.string()),
      }),
    ),
  }),
  /** 이 앱의 새 버전입니다. */
  update: z.discriminatedUnion('status', [
    /** 이 운영체제에서는 앱 안에서 업데이트하지 않습니다. */
    z.object({ status: z.literal('unsupported') }),
    /** 아직 확인하지 않았습니다. */
    z.object({ status: z.literal('idle') }),
    z.object({ status: z.literal('checking') }),
    z.object({ status: z.literal('current') }),
    z.object({ status: z.literal('available'), version: z.string(), notes: z.string() }),
    z.object({ status: z.literal('downloading'), version: z.string(), percent: z.int() }),
    /** 받아서 확인까지 마쳤습니다. */
    z.object({ status: z.literal('ready'), version: z.string(), notes: z.string() }),
    z.object({ status: z.literal('failed'), message: z.string() }),
  ]),
  /** 백업에서 되돌린 뒤 다시 해야 하는 일을 안내합니다. */
  restoreNotice: z.boolean(),
  /** 지금 하고 있는 일의 수입니다. */
  work: z.object({
    running: z.int(),
    queued: z.int(),
    approvals: z.int(),
    /** 새 작업을 시작하지 않습니다. */
    paused: z.boolean(),
  }),
  settings: z.object({
    theme: themeSchema,
    /** 창을 닫을 때 할 일입니다. */
    closeAction: closeActionSchema,
    /** 개발 실행처럼 자동 실행을 등록할 수 없으면 `null`입니다. */
    launchAtLogin: z.boolean().nullable(),
    /** 켜 둔 예약이 있는 동안 PC가 절전하지 않게 합니다. */
    keepAwakeForSchedules: z.boolean(),
    /** 창을 보고 있지 않을 때 확인할 일과 끝난 작업을 이 PC에 알립니다. */
    notifications: z.boolean(),
    /** 작업에 쓰는 브라우저가 열지 않는 사이트입니다. */
    blockedSites: z.array(z.string()),
  }),
});
export type AppState = z.infer<typeof appStateSchema>;
