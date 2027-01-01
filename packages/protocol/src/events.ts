import { z } from 'zod';
import { factSchema, fileRefSchema, presentedCardSchema, receivedCardSchema } from './cards.js';
import { appErrorSchema } from './errors.js';
import { seqSchema, timestampSchema, uuidSchema } from './ids.js';

/** 모든 이벤트에 있는 필드입니다. 모르는 이벤트도 이 필드만 맞으면 순번을 이어 갈 수 있습니다. */
const eventBaseSchema = z.object({
  roomId: uuidSchema,
  seq: seqSchema,
  id: uuidSchema,
  runId: uuidSchema.optional(),
  ts: timestampSchema,
  fallbackText: z.string().optional(),
});

export const stepKindSchema = z.enum([
  'think',
  'browser',
  'file',
  'command',
  'connector',
  'web',
  'agent',
  'other',
]);
export type StepKind = z.infer<typeof stepKindSchema>;

export const riskSchema = z.enum([
  'edit',
  'command',
  /** 웹페이지의 평범한 버튼을 누릅니다. 7.3 이하의 폰은 `unknown`으로 봅니다. */
  'interact',
  'send',
  'payment',
  'delete',
  'publish',
  /** 등록한 내 정보가 PC 밖으로 나갈 수 있습니다. */
  'personal',
  /** 외부 서비스의 내용을 바꿉니다. 3.1 이하의 폰은 `unknown`으로 봅니다. */
  'change',
  /** 정해진 시각마다 혼자 시작하는 작업을 만듭니다. */
  'schedule',
  'unknown',
]);
export type Risk = z.infer<typeof riskSchema>;

export const runStatusSchema = z.enum(['done', 'failed', 'interrupted']);
export type RunStatus = z.infer<typeof runStatusSchema>;

export const requestOutcomeSchema = z.enum([
  'allowed',
  'denied',
  'answered',
  'submitted',
  'cancelled',
  'expired',
]);
export type RequestOutcome = z.infer<typeof requestOutcomeSchema>;

export const planItemSchema = z.object({
  text: z.string(),
  status: z.enum(['pending', 'in_progress', 'completed']),
});
export type PlanItem = z.infer<typeof planItemSchema>;

export const diffLineSchema = z.object({
  kind: z.enum(['context', 'added', 'removed']),
  /** 지운 줄은 이전 파일의, 나머지는 새 파일의 줄 번호입니다. */
  number: z.int().positive(),
  text: z.string(),
});
export type DiffLine = z.infer<typeof diffLineSchema>;

/** 파일 하나가 어떻게 바뀌는지입니다. */
export const fileDiffSchema = z.object({
  /** 작업 폴더에서의 위치입니다. */
  path: z.string().min(1),
  change: z.enum(['added', 'modified', 'deleted', 'renamed']),
  additions: z.int().nonnegative(),
  deletions: z.int().nonnegative(),
  /** 떨어져 있는 부분마다 하나씩입니다. */
  hunks: z.array(z.object({ lines: z.array(diffLineSchema) })),
  /**
   * 내용을 모두 담지 못한 이유입니다. `secret`은 비밀 값이 있을 수 있는 파일, `binary`는 글이 아닌
   * 파일, `too_large`는 너무 길어 `hunks`에 앞부분만 담은 파일입니다.
   */
  omitted: z.enum(['secret', 'binary', 'too_large']).optional().catch('too_large'),
});
export type FileDiff = z.infer<typeof fileDiffSchema>;

/** 승인할 내용입니다. 명령이나 메일 본문은 줄이지 않고 `body`에 모두 넣습니다. */
export const approvalPreviewSchema = z.object({
  facts: z.array(factSchema),
  body: z.string().optional(),
  diff: fileDiffSchema.optional(),
});
export type ApprovalPreview = z.infer<typeof approvalPreviewSchema>;

export const questionSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  options: z.array(z.object({ label: z.string().min(1), description: z.string().optional() })),
  multiSelect: z.boolean(),
  allowText: z.boolean(),
});
export type Question = z.infer<typeof questionSchema>;

/** 질문 `id`마다 고른 항목이나 직접 쓴 글입니다. */
export const questionAnswersSchema = z.record(z.string(), z.array(z.string()));
export type QuestionAnswers = z.infer<typeof questionAnswersSchema>;

export const secretFieldSchema = z.object({
  name: z.string().min(1),
  label: z.string().min(1),
  kind: z.enum(['text', 'password', 'otp']),
});
export type SecretField = z.infer<typeof secretFieldSchema>;

export const fileChangeSchema = fileDiffSchema.extend({
  /** 원래 내용을 보관해 되돌릴 수 있습니다. */
  canUndo: z.boolean(),
});
export type FileChange = z.infer<typeof fileChangeSchema>;

const requestId = uuidSchema;

const approvalRequestedSchema = eventBaseSchema.extend({
  type: z.literal('approval.requested'),
  requestId,
  // 더 새 버전이 보낸 모르는 위험도는 가장 조심스럽게 다룹니다.
  risk: riskSchema.catch('unknown'),
  title: z.string(),
  preview: approvalPreviewSchema,
  /** 이번 작업의 나머지 편집까지 한 번에 허용할 수 있습니다. */
  canAllowEdits: z.boolean().optional(),
  /** 이 사이트에는 다음부터 묻지 않고 내 정보를 입력하게 할 수 있습니다. */
  canAllowSite: z.boolean().optional(),
  /** 이번 작업 동안 같은 곳(`label`)의 같은 일을 묻지 않게 할 수 있습니다. */
  grant: z.object({ label: z.string().min(1) }).optional(),
  /** 이 채팅의 권한이 `auto`면 묻지 않았을 일입니다. */
  canSwitchToAuto: z.boolean().optional(),
  expiresAt: timestampSchema,
});

const questionRequestedSchema = eventBaseSchema.extend({
  type: z.literal('question.requested'),
  requestId,
  questions: z.array(questionSchema).min(1),
  /** 이 시각이 지나면 답을 기다리지 않습니다. 2.0에는 없습니다. */
  expiresAt: timestampSchema.optional(),
});

const secretRequestedSchema = eventBaseSchema.extend({
  type: z.literal('secret.requested'),
  requestId,
  host: z.string().min(1),
  reason: z.string(),
  fields: z.array(secretFieldSchema).min(1),
  expiresAt: timestampSchema,
});

/** 사용자의 응답을 기다리는 이벤트입니다. */
export const pendingRequestSchema = z.discriminatedUnion('type', [
  approvalRequestedSchema,
  questionRequestedSchema,
  secretRequestedSchema,
]);
export type PendingRequest = z.infer<typeof pendingRequestSchema>;

const plainEventSchemas = [
  eventBaseSchema.extend({
    type: z.literal('message.user'),
    text: z.string(),
    attachments: z.array(fileRefSchema),
    clientMessageId: uuidSchema,
  }),
  /** 에이전트가 이 지시를 읽었습니다. `messageId`는 `message.user` 이벤트의 `id`입니다. */
  eventBaseSchema.extend({ type: z.literal('message.received'), messageId: uuidSchema }),
  /** 전달되기 전에 사용자가 취소했습니다. */
  eventBaseSchema.extend({ type: z.literal('message.cancelled'), messageId: uuidSchema }),
  eventBaseSchema.extend({
    type: z.literal('message.assistant'),
    markdown: z.string(),
    /** 있으면 이 답변까지의 대화로 새 방을 만들 수 있습니다(`room.fork`). 끊긴 답변에는 없습니다. */
    checkpoint: z.string().min(1).optional(),
  }),
  eventBaseSchema.extend({
    type: z.literal('run.started'),
    runId: uuidSchema,
    trigger: z.enum(['user', 'schedule']),
  }),
  eventBaseSchema.extend({
    type: z.literal('run.finished'),
    runId: uuidSchema,
    status: runStatusSchema,
    durationMs: z.int().nonnegative(),
    stepCount: z.int().nonnegative(),
    error: appErrorSchema.optional(),
  }),
  eventBaseSchema.extend({
    type: z.literal('step.started'),
    runId: uuidSchema,
    stepId: z.string().min(1),
    parentId: z.string().min(1).optional(),
    kind: stepKindSchema.catch('other'),
    label: z.string(),
  }),
  eventBaseSchema.extend({
    type: z.literal('step.finished'),
    runId: uuidSchema,
    stepId: z.string().min(1),
    status: z.enum(['done', 'failed']),
    detail: z.string().optional(),
  }),
  eventBaseSchema.extend({
    type: z.literal('plan.updated'),
    runId: uuidSchema,
    items: z.array(planItemSchema),
  }),
  approvalRequestedSchema,
  questionRequestedSchema,
  secretRequestedSchema,
  eventBaseSchema.extend({
    type: z.literal('request.resolved'),
    requestId,
    outcome: requestOutcomeSchema,
    /** 질문에 답했을 때만 있습니다. */
    answers: questionAnswersSchema.optional(),
    /** 승인을 거절하며 남긴 말입니다. */
    note: z.string().optional(),
    /** 이번 작업의 나머지 편집도 허용했습니다. */
    allowedEdits: z.boolean().optional(),
    /** 이 사이트에는 다음부터 묻지 않고 내 정보를 입력하게 했습니다. */
    allowedSite: z.boolean().optional(),
    /** 이번 작업 동안 같은 곳의 같은 일도 허용했습니다. */
    allowedSimilar: z.boolean().optional(),
  }),
  /** 작업 하나가 편집 도구로 바꾼 파일입니다. 명령이 바꾼 파일은 들어 있지 않습니다. */
  eventBaseSchema.extend({
    type: z.literal('files.changed'),
    runId: uuidSchema,
    files: z.array(fileChangeSchema),
  }),
  /** 사용자가 되돌린 파일입니다. */
  eventBaseSchema.extend({
    type: z.literal('files.undone'),
    runId: uuidSchema,
    paths: z.array(z.string().min(1)),
  }),
  eventBaseSchema.extend({
    type: z.literal('image.captured'),
    blobId: uuidSchema,
    alt: z.string(),
  }),
  eventBaseSchema.extend({
    type: z.literal('room.renamed'),
    title: z.string(),
    source: z.enum(['auto', 'user']),
  }),
] as const;

const cardPresentedSchema = eventBaseSchema.extend({ type: z.literal('card.presented') });

/** PC가 만들어 저장하는 이벤트입니다. */
export const roomEventSchema = z.discriminatedUnion('type', [
  ...plainEventSchemas,
  cardPresentedSchema.extend({ card: presentedCardSchema }),
]);
export type RoomEvent = z.infer<typeof roomEventSchema>;

/** 이 버전이 모르거나 형식이 달라진 이벤트입니다. */
export type UnknownRoomEvent = z.infer<typeof eventBaseSchema> & {
  type: 'unknown';
  originalType: string;
};

const unknownEventSchema = eventBaseSchema
  .extend({ type: z.string() })
  .transform(({ type, ...base }): UnknownRoomEvent => ({
    ...base,
    type: 'unknown',
    originalType: type,
  }));

/**
 * 상대에게서 받은 이벤트를 읽습니다. 모르는 이벤트와 카드는 `unknown`으로 바뀝니다.
 * 원래 내용은 남지 않으므로, 다시 읽을 수 있게 보관하려면 바꾸기 전 값을 저장합니다.
 */
export const receivedRoomEventSchema = z.union([
  z.discriminatedUnion('type', [
    ...plainEventSchemas,
    cardPresentedSchema.extend({ card: receivedCardSchema }),
  ]),
  unknownEventSchema,
]);
export type ReceivedRoomEvent = z.infer<typeof receivedRoomEventSchema>;
