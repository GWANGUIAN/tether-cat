import { z } from 'zod';

export const connectionMethodSchema = z.enum(['claude-ai', 'remote-mcp', 'builtin', 'local']);
export type ConnectionMethodKind = z.infer<typeof connectionMethodSchema>;

const savedConnectorSchema = z.object({
  id: z.string(),
  method: connectionMethodSchema,
  account: z.string().optional(),
  /** claude.ai가 정한 커넥터의 위치입니다. 비밀 값이 아닙니다. */
  claude: z.object({ id: z.string(), url: z.string(), name: z.string() }).optional(),
  /** 로그인이 풀려 다시 연결해야 합니다. */
  needsLogin: z.boolean().optional(),
});
export type SavedConnector = z.infer<typeof savedConnectorSchema>;

export const customConnectorSchema = z.object({
  id: z.string(),
  name: z.string(),
  target: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('remote'), url: z.string() }),
    /** 사용자가 PC에서 이 명령 그대로를 확인하고 허용했습니다. */
    z.object({ kind: z.literal('local'), command: z.string(), args: z.array(z.string()) }),
  ]),
});
export type CustomConnector = z.infer<typeof customConnectorSchema>;

/** 항목을 더할 때는 저장된 값이 없는 경우를 위해 기본값을 꼭 넣습니다. */
export const appSettingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']).default('system'),
  /** 사용자가 정한 이 PC의 이름입니다. 없으면 컴퓨터 이름을 씁니다. */
  pcName: z.string().nullable().default(null),
  /** 등록을 마친 중계 서버 주소입니다. 등록 키는 저장하지 않습니다. */
  relayUrl: z.string().nullable().default(null),
  /** 최초 설정에서 폴더 추가를 끝냈거나 건너뛰었습니다. */
  workspaceStepDone: z.boolean().default(false),
  onboardingDone: z.boolean().default(false),
  /** 창을 닫아도 트레이에서 계속 동작한다고 알렸습니다. */
  trayNoticeShown: z.boolean().default(false),
  /** 창을 닫을 때 할 일입니다. `ask`면 물어보고 고른 것을 저장합니다. */
  closeAction: z.enum(['ask', 'tray', 'quit']).default('ask'),
  /** 작업에 쓰는 브라우저가 열지 않을 사이트입니다. 하위 도메인도 막습니다. */
  blockedSites: z.array(z.string()).default([]),
  /** 새 작업을 시작하지 않습니다. 그동안 온 메시지는 보관합니다. */
  newRunsPaused: z.boolean().default(false),
  /** 켜 둔 예약이 있으면 작업이 없을 때도 PC가 절전하지 않게 합니다. 전기를 더 씁니다. */
  keepAwakeForSchedules: z.boolean().default(false),
  /** 창을 보고 있지 않을 때 확인할 일과 끝난 작업을 이 PC에 알립니다. */
  notifications: z.boolean().default(true),
  /** 백업에서 복원한 뒤 다시 해야 하는 일을 아직 안내하고 있습니다. */
  restoreNotice: z.boolean().default(false),
  /** 연결한 연동입니다. 토큰은 `SecretStore`에만 둡니다. */
  connectors: z.array(savedConnectorSchema).default([]),
  /** 사용자가 PC에서 추가한 연동입니다. */
  customConnectors: z.array(customConnectorSchema).default([]),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;
