import { z } from 'zod';

/** 항목을 더할 때는 저장된 값이 없는 경우를 위해 기본값을 꼭 넣습니다. */
export const appSettingsSchema = z.object({
  theme: z.enum(['system', 'light', 'dark']).default('system'),
  /** 등록을 마친 중계 서버 주소입니다. 등록 키는 저장하지 않습니다. */
  relayUrl: z.string().nullable().default(null),
  /** 최초 설정에서 폴더 추가를 끝냈거나 건너뛰었습니다. */
  workspaceStepDone: z.boolean().default(false),
  onboardingDone: z.boolean().default(false),
  /** 창을 닫아도 트레이에서 계속 동작한다고 알렸습니다. */
  trayNoticeShown: z.boolean().default(false),
  /** 창을 닫을 때 할 일입니다. `ask`면 물어보고 고른 것을 저장합니다. */
  closeAction: z.enum(['ask', 'tray', 'quit']).default('ask'),
  /** 새 작업을 시작하지 않습니다. 그동안 온 메시지는 보관합니다. */
  /** 작업에 쓰는 브라우저가 열지 않을 사이트입니다. 하위 도메인도 막습니다. */
  blockedSites: z.array(z.string()).default([]),
  newRunsPaused: z.boolean().default(false),
});
export type AppSettings = z.infer<typeof appSettingsSchema>;
