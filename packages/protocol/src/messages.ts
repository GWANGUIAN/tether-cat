import { z } from 'zod';
import { fileRefSchema, MAX_ATTACHMENTS, MAX_FILE_BYTES } from './cards.js';
import { appErrorSchema } from './errors.js';
import { pendingRequestSchema, questionAnswersSchema, receivedRoomEventSchema } from './events.js';
import { bytesSchema, cursorSchema, seqSchema, timestampSchema, uuidSchema } from './ids.js';
import { notificationSettingsSchema } from './notifications.js';
import { myInfoItemSchema, myInfoValuesSchema } from './my-info.js';
import {
  connectorIdSchema,
  connectorIdsSchema,
  permissionModeSchema,
  roomOptionsSchema,
} from './room-options.js';
import { scheduleInputSchema, scheduleSummarySchema } from './schedules.js';
import { templateSchema } from './templates.js';

/** 거절하며 남기는 지시의 최대 길이입니다. */
export const MAX_NOTE_LENGTH = 2_000;

/** 한 번에 찾을 수 있는 말의 길이입니다. */
export const MAX_QUERY_LENGTH = 100;

/** PC에 붙일 수 있는 이름의 길이입니다. */
export const MAX_PC_NAME_LENGTH = 30;

/** 승인 화면을 여는 기기입니다. */
export const approvalDeviceSchema = z.enum(['pc', 'phone']);
export type ApprovalDevice = z.infer<typeof approvalDeviceSchema>;

/** 폰의 브라우저가 로그인을 마치고 앱으로 가지고 돌아온 값입니다. `code`가 없으면 연결하지 못한 것입니다. */
export const connectorLoginAnswerSchema = z.object({
  state: z.string().min(1).max(200),
  code: z.string().min(1).max(4000).optional(),
  iss: z.string().max(500).optional(),
  error: z.string().max(200).optional(),
});
export type ConnectorLoginAnswer = z.infer<typeof connectorLoginAnswerSchema>;

const request = <T extends string>(type: T) => z.object({ id: uuidSchema, type: z.literal(type) });

/** 폰이 PC에 보내는 요청입니다. 같은 `id`를 다시 받으면 실행하지 않고 이전 결과를 돌려줍니다. */
export const phoneRequestSchema = z.discriminatedUnion('type', [
  request('sync.start').extend({ cursors: z.record(uuidSchema, cursorSchema) }),
  request('room.create').extend({
    /** 폰이 정합니다. 연결되지 않아도 새 채팅을 시작할 수 있고, 이미 있으면 새로 만들지 않습니다. */
    roomId: uuidSchema,
    ...roomOptionsSchema.shape,
  }),
  request('room.update').extend({
    roomId: uuidSchema,
    title: z.string().min(1).optional(),
    pinned: z.boolean().optional(),
    archived: z.boolean().optional(),
    permissionMode: permissionModeSchema.optional(),
    connectorIds: connectorIdsSchema.optional(),
    model: z.string().min(1).optional(),
  }),
  /** 방과 그 방의 기록을 모두 지웁니다. 하던 작업은 멈춥니다. 되돌릴 수 없으므로 사용자에게 확인한 뒤에만 씁니다. */
  request('room.delete').extend({ roomId: uuidSchema }),
  /**
   * `messageId`의 답변까지의 대화로 새 방을 만듭니다. 결과는 `forkResultSchema`입니다. 파일은 그때로
   * 되돌아가지 않고 두 방이 같은 폴더를 씁니다.
   */
  request('room.fork').extend({
    roomId: uuidSchema,
    /** `checkpoint`가 있는 `message.assistant` 이벤트의 `id`입니다. */
    messageId: uuidSchema,
    /** 폰이 정합니다. 이미 있으면 새로 만들지 않습니다. */
    newRoomId: uuidSchema,
  }),
  request('room.history').extend({
    roomId: uuidSchema,
    beforeSeq: seqSchema,
    limit: z.int().min(1).max(500),
  }),
  /** 내 메시지와 답변에서 찾습니다. 결과는 `searchResultSchema`이며 최근 것부터 담습니다. */
  request('room.search').extend({
    query: z.string().min(1).max(MAX_QUERY_LENGTH),
    limit: z.int().min(1).max(100),
  }),
  /** Claude 구독의 사용 한도입니다. 결과는 `usageSchema`입니다. */
  request('usage.read'),
  request('message.send').extend({
    roomId: uuidSchema,
    text: z.string(),
    /** `file.write`로 먼저 보낸 파일이거나, 이 PC가 이미 보관한 파일입니다. */
    attachments: z.array(fileRefSchema).max(MAX_ATTACHMENTS),
    delivery: z.enum(['next', 'now']),
  }),
  request('message.cancel').extend({
    roomId: uuidSchema,
    /** `message.user` 이벤트의 `id`입니다. 에이전트에 전달되지 않고 PC에 남은 지시만 취소할 수 있습니다. */
    messageId: uuidSchema,
  }),
  request('run.interrupt').extend({
    roomId: uuidSchema,
    /** 이미 끝난 실행을 멈추려던 요청이 다음 실행을 멈추지 않게 합니다. 대기 중이면 아직 없습니다. */
    runId: uuidSchema.optional(),
  }),
  request('approval.respond').extend({
    requestId: uuidSchema,
    decision: z.enum(['allow', 'deny']),
    /** 거절하며 남기는 지시입니다. */
    note: z.string().max(MAX_NOTE_LENGTH).optional(),
    /** 이번 작업의 나머지 편집도 허용합니다. `canAllowEdits`인 요청에만 쓸 수 있습니다. */
    allowEdits: z.boolean().optional(),
    /** 이 사이트에는 다음부터 묻지 않고 내 정보를 입력합니다. `canAllowSite`인 요청에만 쓸 수 있습니다. */
    allowSite: z.boolean().optional(),
    /** 이번 작업 동안 같은 곳의 같은 일을 묻지 않습니다. `grant`가 있는 요청에만 쓸 수 있습니다. */
    allowSimilar: z.boolean().optional(),
  }),
  request('files.undo').extend({
    roomId: uuidSchema,
    runId: uuidSchema,
    paths: z.array(z.string().min(1)).min(1),
    /** 작업 뒤에 바뀐 파일도 덮어씁니다. 사용자에게 확인한 뒤에만 씁니다. */
    overwrite: z.boolean(),
  }),
  request('question.respond').extend({
    requestId: uuidSchema,
    answers: questionAnswersSchema,
  }),
  request('secret.respond').extend({
    requestId: uuidSchema,
    /** 저장하거나 기록하지 않습니다. 로그에는 `describeRequest`만 씁니다. */
    response: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('values'), values: z.record(z.string(), z.string()) }),
      z.object({ kind: z.literal('cancelled') }),
    ]),
  }),
  /** `snapshot`에 연동이 있을 때만 보냅니다. 3.1 이하의 PC는 연동을 보내지 않습니다. */
  request('connector.connect').extend({
    connectorId: connectorIdSchema,
    /** 없으면 PC가 권하는 방식입니다. */
    method: z.string().min(1).optional(),
    /** 없으면 PC입니다. 폰은 그 방식의 `openOn`에 있거나 `phoneSignIn`을 할 수 있을 때만 `phone`을 보냅니다. */
    openOn: approvalDeviceSchema.optional(),
  }),
  /**
   * 폰에서 열 승인 화면의 주소를 받습니다. 결과는 `connectorLinkSchema`입니다. 주소를 남기지 않도록 PC는 중복
   * 실행 기록에 넣지 않고 폰은 저장하지 않습니다. `approval.openOn`이 `phone`일 때만 보냅니다.
   */
  request('connector.link').extend({ connectorId: connectorIdSchema }),
  /**
   * 폰의 브라우저에서 로그인하고 돌아온 답입니다. 자신이 시작한 `state`일 때만 보냅니다. 폰은 저장하거나
   * 기록하지 않습니다. `approval.signIn`이 `redirect`일 때만 보냅니다.
   */
  request('connector.finish').extend({
    connectorId: connectorIdSchema,
    answer: connectorLoginAnswerSchema,
  }),
  /** 승인했는지 바로 확인합니다. 찾지 못하면 `CONNECTOR_NOT_FOUND_IN_ACCOUNT`입니다. `approval`이 있을 때만 보냅니다. */
  request('connector.check').extend({ connectorId: connectorIdSchema }),
  request('connector.disconnect').extend({ connectorId: connectorIdSchema }),
  request('connector.test').extend({ connectorId: connectorIdSchema }),
  request('browser.watch').extend({ roomId: uuidSchema, enabled: z.boolean() }),
  /** 지금 화면에 보이는 방입니다. 앱을 내렸거나 다른 화면이면 없습니다. 이 방의 일은 알리지 않습니다. */
  request('room.view').extend({ roomId: uuidSchema.optional() }),
  /** 이 폰의 알림 설정입니다. 없으면 알림을 끕니다. */
  request('notification.update').extend({ settings: notificationSettingsSchema.optional() }),
  /** 알림을 눌렀습니다. 어느 방의 일인지 묻습니다. */
  request('notification.open').extend({ ref: uuidSchema }),
  request('file.read').extend({ blobId: uuidSchema, offset: z.int().nonnegative() }),
  /**
   * 첨부할 파일의 조각입니다. `blobId`는 폰이 정합니다. 결과는 `fileWriteResultSchema`이며, 이미 받은
   * 곳과 이어지지 않는 조각은 쓰지 않고 받은 크기만 알려 줍니다.
   */
  request('file.write').extend({
    blobId: uuidSchema,
    offset: z.int().nonnegative(),
    totalSize: z.int().positive().max(MAX_FILE_BYTES),
    data: bytesSchema,
  }),
  /** 결과는 `myInfoSchema`입니다. 값이 들어 있으므로 PC도 폰도 기록하지 않습니다. */
  request('my_info.read'),
  /** 넣은 항목만 바꿉니다. 결과에는 값을 넣지 않습니다. */
  request('my_info.save').extend({ values: myInfoValuesSchema }),
  request('my_info.delete').extend({ items: z.array(myInfoItemSchema).min(1) }),
  request('my_info.set_enabled').extend({ enabled: z.boolean() }),
  /** 허용한 사이트를 지웁니다. 다음에 입력할 때 다시 묻습니다. */
  request('my_info.forget_site').extend({ site: z.string().min(1) }),
  /**
   * PC의 이름을 바꿉니다. 비우면 컴퓨터 이름으로 돌아갑니다. 이 요청을 모르는 이전 버전은 메시지 전체를
   * 읽지 못하므로 `snapshot`에 `pc.computerName`이 있을 때만 보냅니다.
   */
  request('pc.rename').extend({ name: z.string() }),
  /** 같은 `id`가 있으면 바꿉니다. */
  request('template.save').extend({ template: templateSchema }),
  request('template.delete').extend({ templateId: uuidSchema }),
  /** 같은 `id`가 있으면 바꿉니다. 새 예약은 켜진 채로 저장합니다. */
  request('schedule.save').extend({ schedule: scheduleInputSchema }),
  request('schedule.delete').extend({ scheduleId: uuidSchema }),
  request('schedule.set_enabled').extend({ scheduleId: uuidSchema, enabled: z.boolean() }),
  /** 지금 한 번 실행합니다. 다음 실행 시각은 바뀌지 않습니다. */
  request('schedule.run').extend({ scheduleId: uuidSchema }),
  /** 결과는 `scheduleHistorySchema`입니다. */
  request('schedule.history').extend({ scheduleId: uuidSchema, limit: z.int().min(1).max(100) }),
]);
export type PhoneRequest = z.infer<typeof phoneRequestSchema>;
export type PhoneRequestType = PhoneRequest['type'];

/** 로그에 남겨도 되는 정보만 꺼냅니다. 요청 내용은 넣지 않습니다. */
export function describeRequest(value: PhoneRequest): { id: string; type: PhoneRequestType } {
  return { id: value.id, type: value.type };
}

export const roomStatusSchema = z.enum([
  'idle',
  'queued',
  'running',
  'waiting',
  'done',
  'failed',
  'interrupted',
]);
export type RoomStatus = z.infer<typeof roomStatusSchema>;

const percentSchema = z.int().min(0).max(100);

export const lastMessageSchema = z.object({
  from: z.enum(['user', 'assistant']),
  text: z.string(),
  ts: timestampSchema,
});
export type LastMessage = z.infer<typeof lastMessageSchema>;

export const roomSummarySchema = z.object({
  id: uuidSchema,
  title: z.string(),
  status: roomStatusSchema,
  /** 이 방의 마지막 순번입니다. 폰이 어디까지 받았는지 맞춰 보는 기준입니다. */
  lastSeq: cursorSchema,
  updatedAt: timestampSchema,
  pinned: z.boolean(),
  archived: z.boolean(),
  permissionMode: permissionModeSchema,
  connectorIds: connectorIdsSchema,
  workspaceId: uuidSchema.optional(),
  model: z.string().optional(),
  /** Claude가 한 번에 기억할 수 있는 양 중에서 이 대화가 쓰는 비율입니다. 아직 모르면 없습니다. */
  contextPercent: percentSchema.optional(),
  /** 방 목록에 보일 마지막 글입니다. 길면 앞부분만 있습니다. */
  lastMessage: lastMessageSchema.optional(),
});
export type RoomSummary = z.infer<typeof roomSummarySchema>;

/** 연동 하나의 정보와 상태입니다. 폰은 연동 목록을 따로 갖지 않고 이것만 보여 줍니다. */
export const connectorSummarySchema = z.object({
  id: connectorIdSchema,
  name: z.string(),
  status: z.enum(['connected', 'disconnected', 'auth_required', 'error']),
  description: z.string().optional(),
  /** 사람이 읽는 분류입니다. 예: "메일" */
  category: z.string().optional(),
  recommended: z.boolean().optional(),
  /** 공식 문서만 확인했고 실제 계정으로는 연결해 보지 않았습니다. */
  unverified: z.boolean().optional(),
  /** 연결한 계정입니다. 알 수 없으면 없습니다. */
  account: z.string().optional(),
  /** 로그인이나 승인을 기다리고 있습니다. */
  connecting: z.boolean().optional(),
  /** 승인 화면이 준비됐습니다. 주소는 넣지 않습니다. */
  approval: z
    .object({
      openOn: approvalDeviceSchema,
      /** claude.ai에서 승인할 때 써야 하는 계정입니다. 일부를 가립니다. */
      account: z.string().optional(),
      /** PC의 화면이 잠겨 있어 브라우저가 보이지 않습니다. */
      locked: z.boolean().optional(),
      /** `code`면 화면의 코드를 넣고, `redirect`면 앱으로 돌아온 답을 PC에 보냅니다. */
      signIn: z.string().optional(),
    })
    .optional(),
  /** 마지막으로 연결하지 못한 이유입니다. */
  problem: z.string().optional(),
  /** 무엇을 할 수 있고 언제 승인을 받는지입니다. */
  permissions: z.array(z.object({ title: z.string(), items: z.array(z.string()) })).optional(),
  methods: z
    .array(
      z.object({
        id: z.string().min(1),
        /** 버튼에 보일 말입니다. 예: "직접 로그인해서 연결" */
        name: z.string(),
        description: z.string(),
        /** `false`면 PC에서 먼저 설정해야 합니다. */
        ready: z.boolean(),
        /** 승인 화면을 열 수 있는 기기입니다. 없으면 PC에서만 엽니다. */
        openOn: z.array(z.string()).optional(),
        /**
         * 폰에서 직접 로그인하는 방법입니다(`code`, `redirect`). 7.2 이하의 폰은 끝낼 수 없으므로
         * `openOn`에 넣지 않습니다. `redirect`는 App Links를 받는 안드로이드 앱만 할 수 있습니다.
         */
        phoneSignIn: z.string().optional(),
        /** 지금 연결한 방식입니다. */
        active: z.boolean(),
      }),
    )
    .optional(),
  help: z.array(z.string()).optional(),
});
export type ConnectorSummary = z.infer<typeof connectorSummarySchema>;

const httpsUrlSchema = z.url({ protocol: /^https$/ });

/**
 * `connector.link`의 결과입니다. 폰의 브라우저로 여므로 다른 앱을 실행하는 주소를 받지 않습니다. 직접
 * 로그인할 때만 claude.ai가 아닌 주소가 옵니다.
 */
export const connectorLinkSchema = z.union([
  /** 화면에 보여 주고 사용자가 서비스에 넣을 코드입니다. */
  z.object({ url: httpsUrlSchema, code: z.string().min(1).max(20) }),
  /** 앱으로 돌아온 답이 이 로그인의 것인지 확인할 값입니다. */
  z.object({ url: httpsUrlSchema, state: z.string().min(20).max(200) }),
  z.object({ url: z.url({ protocol: /^https$/, hostname: /^claude\.ai$/ }) }),
]);
export interface ConnectorLink {
  url: string;
  code?: string;
  state?: string;
}

/** `connector.test`의 결과입니다. */
export const connectorTestResultSchema = z.object({ ok: z.boolean(), message: z.string() });
export type ConnectorTestResult = z.infer<typeof connectorTestResultSchema>;

export const snapshotSchema = z.object({
  rooms: z.array(roomSummarySchema),
  workspaces: z.array(
    z.object({
      id: uuidSchema,
      name: z.string(),
      /** 이 폴더로 시작하는 새 채팅의 기본 권한입니다. */
      permissionMode: permissionModeSchema,
    }),
  ),
  connectors: z.array(connectorSummarySchema),
  pendingRequests: z.array(pendingRequestSchema),
  templates: z.array(templateSchema),
  schedules: z.array(scheduleSummarySchema),
  pc: z.object({
    name: z.string(),
    /** 이름을 비우면 쓰는 컴퓨터 이름입니다. `pc.rename`을 모르는 이전 버전(7.1까지)에는 없습니다. */
    computerName: z.string().optional(),
    claude: z.enum(['ready', 'login_required', 'usage_limited']),
    browser: z.enum(['ready', 'unavailable']),
    /** 새 작업을 시작하지 않고 메시지만 보관하고 있습니다. 3.0에는 없습니다. */
    paused: z.boolean().optional(),
    /** 권한 `auto`를 아는 PC입니다. 7.3까지는 없으며, 없으면 `auto`를 보여 주거나 보내지 않습니다. */
    autoMode: z.boolean().optional(),
  }),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

const ephemeralBase = z.object({ roomId: uuidSchema, runId: uuidSchema });

/** 저장하지 않는 임시 상태입니다. 놓쳐도 저장된 이벤트로 최종 상태를 알 수 있어야 합니다. */
export const ephemeralSchema = z.discriminatedUnion('kind', [
  ephemeralBase.extend({
    kind: z.literal('text.delta'),
    /** 완성되면 같은 `id`의 `message.assistant` 이벤트로 저장됩니다. */
    messageId: uuidSchema,
    /** 이 답변에서 `text`가 시작하는 위치입니다. 0이면 처음부터입니다. */
    offset: z.int().nonnegative(),
    text: z.string(),
  }),
  ephemeralBase.extend({ kind: z.literal('browser.frame'), blobId: uuidSchema }),
  ephemeralBase.extend({ kind: z.literal('activity'), label: z.string() }),
]);
export type Ephemeral = z.infer<typeof ephemeralSchema>;

export const sha256HexSchema = z.string().regex(/^[0-9a-f]{64}$/);

export const responseSchema = z.object({
  type: z.literal('response'),
  /** 요청의 `id`입니다. */
  id: uuidSchema,
  outcome: z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), result: z.unknown() }),
    z.object({ ok: z.literal(false), error: appErrorSchema }),
  ]),
});
export type Response = z.infer<typeof responseSchema>;

/** `file.read`의 답입니다. 실패하면 대신 `response`로 오류를 보냅니다. */
export const blobChunkSchema = z.object({
  type: z.literal('blob.chunk'),
  requestId: uuidSchema,
  blobId: uuidSchema,
  offset: z.int().nonnegative(),
  totalSize: z.int().nonnegative(),
  /** 파일 전체의 SHA-256입니다. 마지막 조각까지 받은 뒤 비교합니다. */
  sha256: sha256HexSchema,
  data: bytesSchema,
});
export type BlobChunk = z.infer<typeof blobChunkSchema>;

/** PC가 폰에 보내는 메시지입니다. */
export const pcMessageSchema = z.discriminatedUnion('type', [
  responseSchema,
  z.object({
    type: z.literal('snapshot'),
    /** `sync.start`의 답이면 그 요청의 `id`입니다. 이때의 `lastSeq`부터 이벤트를 이어 받습니다. */
    syncId: uuidSchema.optional(),
    snapshot: snapshotSchema,
  }),
  z.object({ type: z.literal('room.event'), event: receivedRoomEventSchema }),
  // 새 버전의 임시 상태는 보여 주지 못해도 문제가 없으므로 모르는 것만 뺍니다.
  z.object({ type: z.literal('ephemeral'), items: z.array(z.unknown()).transform(knownItems) }),
  blobChunkSchema,
]);
export type PcMessage = z.infer<typeof pcMessageSchema>;

/** `file.write`의 결과입니다. PC가 지금까지 받은 크기이며, 폰은 여기부터 이어 보냅니다. */
export const fileWriteResultSchema = z.object({ received: z.int().nonnegative() });

/** `room.history`의 결과입니다. `beforeSeq` 바로 앞까지의 이벤트를 순번대로 담습니다. */
export const roomHistoryResultSchema = z.object({ events: z.array(receivedRoomEventSchema) });
export type RoomHistoryResult = z.infer<typeof roomHistoryResultSchema>;

export const searchHitSchema = z.object({
  roomId: uuidSchema,
  seq: seqSchema,
  ts: timestampSchema,
  from: z.enum(['user', 'assistant']),
  /** 찾은 말의 앞뒤입니다. 답변이면 마크다운의 일부입니다. */
  snippet: z.string(),
});
export type SearchHit = z.infer<typeof searchHitSchema>;
/** `room.search`의 결과입니다. */
export const searchResultSchema = z.object({ hits: z.array(searchHitSchema) });

/** `room.fork`의 결과입니다. `lastSeq`까지가 복사한 대화입니다. */
export const forkResultSchema = z.object({ lastSeq: cursorSchema });

export const usageLimitSchema = z.object({
  kind: z.enum(['five_hour', 'seven_day']),
  percent: percentSchema,
  /** 다시 0이 되는 시각입니다. 아직 쓰지 않았으면 없습니다. */
  resetsAt: timestampSchema.optional(),
});
export type UsageLimit = z.infer<typeof usageLimitSchema>;
/** `usage.read`의 결과입니다. 알 수 없는 한도는 뺍니다. */
export const usageSchema = z.object({ limits: z.array(usageLimitSchema) });

/** `files.undo`의 결과입니다. `conflict`면 아무것도 바꾸지 않았습니다. */
export const undoResultSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('done'),
    /** 다른 프로그램이 쓰고 있는 것처럼, 바꿀 수 없어 그대로 둔 파일입니다. */
    failed: z.array(z.string()),
  }),
  /** 작업 뒤에 바뀐 파일입니다. 되돌리면 그 내용이 사라집니다. */
  z.object({ status: z.literal('conflict'), paths: z.array(z.string()) }),
]);
export type UndoResult = z.infer<typeof undoResultSchema>;

/** `notification.open`의 결과입니다. */
export const notificationTargetSchema = z.object({ roomId: uuidSchema });
export type NotificationTarget = z.infer<typeof notificationTargetSchema>;

function knownItems(items: unknown[]): Ephemeral[] {
  return items.flatMap((item) => {
    const parsed = ephemeralSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}
