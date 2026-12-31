import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  createAppError,
  type NotificationTarget,
  type PhoneRequest,
  type RoomEvent,
  type RoomHistoryResult,
  type RoomSummary,
  type Snapshot,
  type UsageLimit,
} from '@tethercat/protocol';
import type { BlobStore } from '../ports/blob-store.js';
import type { ScheduleService } from '../automation/schedule-service.js';
import type { TemplateService } from '../automation/template-service.js';
import type { PcNameService } from '../pc-name/pc-name-service.js';
import type { ConnectorPort } from '../ports/connectors.js';
import type { Room, Store } from '../ports/store.js';
import type { MyInfoService } from '../my-info/my-info-service.js';
import type { ApprovalAnswer } from '../rooms/active-run.js';
import type { Notifier } from '../notifications/notifier.js';
import { toSearchHit } from '../rooms/message-search.js';
import type { RoomService } from '../rooms/room-service.js';

export interface ChatRequestsOptions {
  pcName: Pick<PcNameService, 'get' | 'computerName' | 'rename'>;
  store: Pick<Store, 'rooms' | 'workspaces' | 'devices'>;
  rooms: RoomService;
  notifier: Pick<Notifier, 'setView'>;
  blobs: BlobStore;
  myInfo: MyInfoService;
  schedules: Pick<
    ScheduleService,
    'list' | 'history' | 'save' | 'delete' | 'setEnabled' | 'runNow'
  >;
  templates: Pick<TemplateService, 'list' | 'save' | 'delete'>;
  /** 없으면 연동을 쓸 수 없는 PC입니다. */
  connectors?: ConnectorPort;
  /** Claude 구독의 사용 한도입니다. 알 수 없으면 비어 있습니다. */
  readUsage: () => Promise<UsageLimit[]>;
  isClaudeReady: () => boolean;
  isBrowserReady: () => boolean;
}

/** 이어받기와 파일 조각은 `link`가 처리하고, 나머지 요청만 넘깁니다. */
export type ExecutableChatRequest = Exclude<PhoneRequest, { type: 'sync.start' | 'file.read' }>;

/**
 * 폰과 PC 화면의 요청을 실행하고 화면이 볼 상태를 만듭니다. `link`의 `PcLinkHandler`로 그대로 쓸 수
 * 있습니다.
 */
export function createChatRequests({
  pcName,
  store,
  rooms,
  notifier,
  blobs,
  myInfo,
  schedules,
  templates,
  connectors,
  readUsage,
  isClaudeReady,
  isBrowserReady,
}: ChatRequestsOptions) {
  const history = (
    roomId: string,
    beforeSeq: number,
    limit: number,
  ): RoomHistoryResult & { events: RoomEvent[] } => {
    requireRoom(store, roomId);
    // 순번에는 빈 번호가 없으므로 개수로 시작 위치를 정합니다.
    const count = Math.min(limit, beforeSeq - 1);
    if (count === 0) return { events: [] };
    return { events: store.rooms.eventsAfter(roomId, beforeSeq - 1 - count, count) };
  };

  return {
    execute: async (
      request: ExecutableChatRequest,
      { deviceId }: { deviceId: string },
    ): Promise<unknown> => {
      switch (request.type) {
        case 'room.create': {
          const { roomId, workspaceId, permissionMode, connectorIds, model } = request;
          if (
            workspaceId !== undefined &&
            !store.workspaces.list().some(({ id }) => id === workspaceId)
          ) {
            throw failure(
              'NOT_FOUND',
              tr(
                '폴더를 찾지 못했습니다. PC에서 폴더를 확인해 주세요.',
                'Couldn’t find the folder. Check the folder on your PC.',
              ),
            );
          }
          rooms.create({
            id: roomId,
            permissionMode,
            connectorIds,
            ...(workspaceId !== undefined && { workspaceId }),
            ...(model !== undefined && { model }),
          });
          return null;
        }
        case 'room.update': {
          const { roomId, title, pinned, archived, permissionMode, connectorIds, model } = request;
          rooms.update(roomId, {
            ...(title !== undefined && { title }),
            ...(pinned !== undefined && { pinned }),
            ...(archived !== undefined && { archived }),
            ...(permissionMode !== undefined && { permissionMode }),
            ...(connectorIds !== undefined && { connectorIds }),
            ...(model !== undefined && { model }),
          });
          return null;
        }
        case 'room.delete':
          await rooms.delete(request.roomId);
          return null;
        case 'room.fork': {
          const { roomId, messageId, newRoomId } = request;
          const { lastSeq } = await rooms.fork({ roomId, messageId, newRoomId });
          return { lastSeq };
        }
        case 'room.history':
          return history(request.roomId, request.beforeSeq, request.limit);
        case 'room.search':
          return {
            hits: store.rooms
              .search(request.query, request.limit)
              .map((event) => toSearchHit(event, request.query)),
          };
        case 'usage.read':
          return { limits: isClaudeReady() ? await readUsage() : [] };
        case 'message.send': {
          const { id, roomId, text, delivery, attachments } = request;
          // 화면은 요청의 `id`로 자신이 보낸 메시지를 알아봅니다.
          await rooms.send({ roomId, text, attachments, delivery, clientMessageId: id });
          return null;
        }
        case 'message.cancel':
          rooms.cancelMessage(request.roomId, request.messageId);
          return null;
        case 'run.interrupt':
          await rooms.interrupt(request.roomId, request.runId);
          return null;
        case 'approval.respond':
          rooms.respondToApproval(request.requestId, toApprovalAnswer(request));
          return null;
        case 'files.undo': {
          const { roomId, runId, paths, overwrite } = request;
          return rooms.undoFiles(roomId, { runId, paths, overwrite });
        }
        case 'question.respond':
          rooms.respondToQuestions(request.requestId, request.answers);
          return null;
        case 'secret.respond': {
          const { requestId, response } = request;
          rooms.respondToSecrets(
            requestId,
            response.kind === 'values'
              ? { outcome: 'submitted', values: response.values }
              : { outcome: 'cancelled' },
          );
          return null;
        }
        case 'connector.connect':
          await requireConnectors(connectors).connect(
            request.connectorId,
            request.method,
            request.openOn,
          );
          return null;
        case 'connector.link':
          return requireConnectors(connectors).approvalLink(request.connectorId);
        case 'connector.finish':
          requireConnectors(connectors).finishLogin(request.connectorId, request.answer);
          return null;
        case 'connector.check':
          await requireConnectors(connectors).check(request.connectorId);
          return null;
        case 'connector.disconnect':
          await requireConnectors(connectors).disconnect(request.connectorId);
          return null;
        case 'connector.test':
          return requireConnectors(connectors).test(request.connectorId);
        case 'browser.watch':
          requireRoom(store, request.roomId);
          rooms.watch.set(request.roomId, deviceId, request.enabled);
          return null;
        case 'room.view':
          notifier.setView(deviceId, request.roomId);
          return null;
        case 'notification.update': {
          const device = store.devices.get(deviceId);
          if (!device)
            throw failure(
              'NOT_FOUND',
              tr('등록되지 않은 기기입니다.', 'This device isn’t registered.'),
            );
          const { notifications: _, ...rest } = device;
          store.devices.save({
            ...rest,
            ...(request.settings && { notifications: request.settings }),
          });
          return null;
        }
        case 'notification.open': {
          const roomId = store.rooms.findByRef(request.ref);
          if (roomId === undefined)
            throw failure(
              'NOT_FOUND',
              tr('알림의 작업을 찾지 못했습니다.', 'Couldn’t find the task for this notification.'),
            );
          return { roomId } satisfies NotificationTarget;
        }
        case 'file.write': {
          const { blobId, offset, totalSize, data } = request;
          return { received: await blobs.writeUpload(blobId, { offset, totalSize, data }) };
        }
        case 'my_info.read':
          return myInfo.read();
        // 아래 요청의 결과는 중복 실행 기록에 남으므로 값을 넣지 않습니다.
        case 'my_info.save':
          await myInfo.save(request.values);
          return null;
        case 'my_info.delete':
          await myInfo.delete(request.items);
          return null;
        case 'my_info.set_enabled':
          await myInfo.setEnabled(request.enabled);
          return null;
        case 'my_info.forget_site':
          await myInfo.forgetSite(request.site);
          return null;
        case 'pc.rename':
          pcName.rename(request.name);
          return null;
        case 'template.save':
          templates.save(request.template);
          return null;
        case 'template.delete':
          templates.delete(request.templateId);
          return null;
        case 'schedule.save':
          schedules.save(request.schedule);
          return null;
        case 'schedule.delete':
          schedules.delete(request.scheduleId);
          return null;
        case 'schedule.set_enabled':
          schedules.setEnabled(request.scheduleId, request.enabled);
          return null;
        case 'schedule.run':
          await schedules.runNow(request.scheduleId);
          return null;
        case 'schedule.history':
          return { runs: schedules.history(request.scheduleId, request.limit) };
      }
    },
    snapshot: async (): Promise<Snapshot> => ({
      rooms: store.rooms.list().map(toSummary),
      workspaces: store.workspaces
        .list()
        .map(({ id, name, permissionMode }) => ({ id, name, permissionMode })),
      connectors: connectors?.list() ?? [],
      pendingRequests: rooms.pendingRequests(),
      templates: templates.list(),
      schedules: schedules.list(),
      pc: {
        name: pcName.get(),
        computerName: pcName.computerName,
        claude: isClaudeReady() ? 'ready' : 'login_required',
        browser: isBrowserReady() ? 'ready' : 'unavailable',
        ...(rooms.work().paused && { paused: true }),
      },
    }),
    currentAnswers: () => rooms.currentAnswers(),
    eventsAfter: async (roomId: string, afterSeq: number, limit: number) =>
      store.rooms.eventsAfter(roomId, afterSeq, limit),
    /** 실시간 화면은 저장하지 않아 메모리에서 읽습니다. */
    readBlob: async (blobId: string, offset: number, maxBytes: number) =>
      rooms.watch.read(blobId, offset, maxBytes) ?? blobs.read(blobId, offset, maxBytes),
  };
}

function toApprovalAnswer({
  decision,
  note = '',
  allowEdits = false,
  allowSite = false,
}: Extract<PhoneRequest, { type: 'approval.respond' }>): ApprovalAnswer {
  if (decision === 'allow') {
    return {
      outcome: 'allowed',
      ...(allowEdits && { allowedEdits: true }),
      ...(allowSite && { allowedSite: true }),
    };
  }
  return { outcome: 'denied', ...(note.trim() !== '' && { note: note.trim() }) };
}

/** 세션 ID나 전달되지 않은 지시처럼 PC에서만 쓰는 값은 넣지 않습니다. */
function toSummary(room: Room): RoomSummary {
  const { id, title, status, lastSeq, updatedAt, pinned, archived, permissionMode } = room;
  return {
    id,
    title,
    status,
    lastSeq,
    updatedAt,
    pinned,
    archived,
    permissionMode,
    connectorIds: room.connectorIds,
    ...(room.workspaceId !== undefined && { workspaceId: room.workspaceId }),
    ...(room.model !== undefined && { model: room.model }),
    ...(room.contextPercent !== undefined && { contextPercent: room.contextPercent }),
    ...(room.lastMessage !== undefined && { lastMessage: room.lastMessage }),
  };
}

function requireRoom(store: ChatRequestsOptions['store'], roomId: string): void {
  if (!store.rooms.get(roomId))
    throw failure('NOT_FOUND', tr('채팅방을 찾지 못했습니다.', 'Couldn’t find the chat.'));
}

function requireConnectors(connectors: ConnectorPort | undefined): ConnectorPort {
  if (!connectors) throw unsupported();
  return connectors;
}

const unsupported = () =>
  failure(
    'INTERNAL',
    tr(
      '이 PC 앱에서는 아직 쓸 수 없는 기능입니다.',
      'This version of the PC app doesn’t support this yet.',
    ),
  );

function failure(...args: Parameters<typeof createAppError>): AppErrorException {
  return new AppErrorException(createAppError(...args));
}
