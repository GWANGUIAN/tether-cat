import { permissionModeSchema, uuidSchema } from '@tethercat/protocol';
import { z } from 'zod';

export const themeSchema = z.enum(['system', 'light', 'dark']);

const loginModeSchema = z.enum(['browser', 'console']);

/** renderer가 그리는 모든 정보입니다. 비밀 값과 로그인 주소는 넣지 않습니다. */
export const appStateSchema = z.object({
  app: z.object({
    version: z.string(),
    pcName: z.string(),
    /** 개발용 화면을 보일지입니다. 설치한 앱에서는 항상 `false`입니다. */
    devTools: z.boolean(),
  }),
  onboarding: z.enum(['relay', 'claude', 'workspace', 'phone', 'done']),
  relay: z.object({
    /** `locked`는 저장한 기기 키를 풀 수 없어 다시 등록해야 하는 상태입니다. */
    status: z.enum([
      'unregistered',
      'locked',
      'connecting',
      'connected',
      'disconnected',
      'rejected',
    ]),
    url: z.string().nullable(),
  }),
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
  workspaces: z.array(
    z.object({
      id: uuidSchema,
      name: z.string(),
      path: z.string(),
      permissionMode: permissionModeSchema,
      missing: z.boolean(),
    }),
  ),
  settings: z.object({
    theme: themeSchema,
    /** 개발 실행처럼 자동 실행을 등록할 수 없으면 `null`입니다. */
    launchAtLogin: z.boolean().nullable(),
  }),
});
export type AppState = z.infer<typeof appStateSchema>;
