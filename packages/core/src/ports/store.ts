import type {
  LastMessage,
  NotificationSettings,
  PermissionMode,
  RoomEvent,
  RoomStatus,
  ScheduleInput,
  ScheduleRun,
  Template,
} from '@tethercat/protocol';
import type { AppSettings } from '../settings/app-settings.js';

/** 검색에서 찾는 글입니다. */
export type MessageEvent = Extract<RoomEvent, { type: 'message.user' | 'message.assistant' }>;

/**
 * 방, 이벤트, 폴더, 기기, 예약, 설정을 저장합니다. 로그인 값, 토큰, 키는 `SecretStore`에만 둡니다.
 * 앱 하나만 쓰는 로컬 저장소라 동기 방식입니다. 덕분에 여러 저장을 나누는 틈이 없습니다.
 */
export interface Store {
  readonly rooms: RoomStore;
  readonly workspaces: WorkspaceStore;
  readonly devices: DeviceStore;
  readonly schedules: ScheduleStore;
  readonly templates: TemplateStore;
  readonly settings: SettingsStore;
  close(): void;
}

/** 아직 에이전트에 전달되지 않은 지시입니다. `id`는 `message.user` 이벤트의 `id`입니다. */
export interface PendingInput {
  id: string;
  text: string;
  /** Claude에게 바로 보여 줄 사진의 `blobId`입니다. */
  images?: string[];
  /** 작업 폴더에 저장한 첨부 파일의 위치입니다. */
  files?: string[];
  /** 예약이 보낸 지시입니다. */
  scheduled?: true;
}

export interface Room {
  id: string;
  title: string;
  /** `user`면 자동 제목으로 덮어쓰지 않습니다. */
  titleSource: 'default' | 'auto' | 'user';
  status: RoomStatus;
  /** 마지막 이벤트의 순번입니다. 이벤트가 없으면 0입니다. */
  lastSeq: number;
  updatedAt: number;
  pinned: boolean;
  archived: boolean;
  permissionMode: PermissionMode;
  connectorIds: string[];
  workspaceId?: string;
  /** 다른 방의 전용 폴더를 함께 쓰면 그 방의 ID입니다. 그 방은 이미 지워졌을 수 있습니다. */
  folderId?: string;
  model?: string;
  /** 이전 대화를 이어 갈 때 쓰는 에이전트의 세션입니다. */
  sessionId?: string;
  pendingInputs: PendingInput[];
  /** 마지막으로 작업했을 때 에이전트의 기억에서 이 대화가 차지한 비율(0~100)입니다. */
  contextPercent?: number;
  /** 방 목록에 보일 마지막 글입니다. */
  lastMessage?: LastMessage;
}

export type NewRoom = Omit<
  Room,
  | 'lastSeq'
  | 'status'
  | 'titleSource'
  | 'sessionId'
  | 'pendingInputs'
  | 'contextPercent'
  | 'lastMessage'
>;

/** 순번은 이벤트를 더할 때만 바뀝니다. `sessionId`를 `null`로 주면 지웁니다. */
export type RoomChanges = Partial<
  Omit<Room, 'id' | 'lastSeq' | 'workspaceId' | 'folderId' | 'sessionId'> & {
    sessionId: string | null;
  }
>;

/** 종류마다 따로 뺍니다. 그냥 `Omit`을 쓰면 공통 필드만 남습니다. */
type WithoutPosition<T> = T extends unknown ? Omit<T, 'roomId' | 'seq'> : never;
/** 방과 순번은 저장할 때 정합니다. */
export type NewRoomEvent = WithoutPosition<RoomEvent>;

export interface RoomStore {
  /** 최근에 바뀐 방부터 돌려줍니다. */
  list(): Room[];
  get(roomId: string): Room | undefined;
  create(room: NewRoom): void;
  /** 이벤트 없이 방의 정보만 바꿉니다. 없는 방이면 `NOT_FOUND`입니다. */
  update(roomId: string, changes: RoomChanges): void;
  /** 방과 이벤트를 함께 지웁니다. 없는 방이면 아무 일도 하지 않습니다. */
  delete(roomId: string): void;
  /** 이 방의 대화에 나오는 파일 중 다른 방에는 나오지 않는 것의 `blobId`입니다. */
  ownBlobs(roomId: string): string[];
  /**
   * 이벤트를 순서대로 더하고 방의 순번과 `changes`를 함께 바꿉니다. 모두 저장되거나 하나도 저장되지
   * 않습니다. 없는 방이면 `NOT_FOUND`입니다.
   */
  append(roomId: string, events: readonly NewRoomEvent[], changes: RoomChanges): RoomEvent[];
  /** `afterSeq`보다 큰 이벤트를 순번대로 `limit`개까지 돌려줍니다. */
  eventsAfter(roomId: string, afterSeq: number, limit: number): RoomEvent[];
  /**
   * `query`의 낱말이 모두 들어 있는 메시지를 최근 것부터 돌려줍니다. 낱말은 `toSearchWords`로 나누며,
   * 한 글자나 낱말의 중간이어도 찾습니다.
   */
  search(query: string, limit: number): MessageEvent[];
  /** 이 요청(`requestId`)이나 실행(`runId`)이 있는 방입니다. */
  findByRef(ref: string): string | undefined;
}

export interface Workspace {
  id: string;
  name: string;
  /** 링크를 모두 푼 실제 경로 */
  path: string;
  /** 이 폴더로 방을 만들 때의 기본 권한 */
  permissionMode: PermissionMode;
  createdAt: number;
}

export interface WorkspaceStore {
  /** 추가한 순서대로 돌려줍니다. */
  list(): Workspace[];
  /** 같은 `id`가 있으면 바꿉니다. */
  save(workspace: Workspace): void;
  /** 이 폴더를 쓰던 방은 남고 폴더 연결만 풀립니다. */
  delete(id: string): void;
}

/** 등록한 폰입니다. 공개 키만 있어 비밀 값이 아닙니다. */
export interface Device {
  id: string;
  name: string;
  linkPublicKey: Uint8Array;
  signingPublicKey: Uint8Array;
  pairedAt: number;
  /** 마지막으로 연결돼 있던 시각입니다. 연결한 적이 없으면 없습니다. */
  lastSeenAt?: number;
  /** 해제했지만 중계 서버에는 아직 알리지 못했습니다. 이 폰의 연결은 받지 않습니다. */
  revokedAt?: number;
  /** 이 폰의 알림 설정입니다. 알림을 켜지 않았으면 없습니다. */
  notifications?: NotificationSettings;
}

export interface DeviceStore {
  list(): Device[];
  get(id: string): Device | undefined;
  save(device: Device): void;
  delete(id: string): void;
}

export interface Schedule extends ScheduleInput {
  enabled: boolean;
  /** 다음에 실행할 시각입니다. 꺼 두었거나 더 실행할 때가 없으면 없습니다. */
  nextRunAt?: number;
  /** 연달아 실패한 횟수입니다. */
  failures: number;
  /** 연달아 실패해 저절로 꺼졌습니다. */
  stopped: boolean;
  /** 결과를 남기는 방입니다. 이미 지워졌을 수 있습니다. */
  roomId?: string;
  createdAt: number;
}

/** 예약 하나의 실행 하나입니다. */
export interface StoredScheduleRun extends ScheduleRun {
  scheduleId: string;
}

export type ScheduleRunChanges = Partial<Pick<ScheduleRun, 'status' | 'message' | 'roomId'>>;

export interface ScheduleStore {
  /** 만든 순서대로 돌려줍니다. */
  list(): Schedule[];
  get(id: string): Schedule | undefined;
  /** 같은 `id`가 있으면 바꿉니다. */
  save(schedule: Schedule): void;
  /** 실행 기록도 함께 지웁니다. */
  delete(id: string): void;
  /**
   * 실행을 기록하고 다음 실행 시각을 함께 바꿉니다. 둘 다 저장되거나 하나도 저장되지 않습니다. 이
   * 예약에 `dueAt`이 같은 실행이 이미 있으면 다음 실행 시각만 바꾸고 `false`를 돌려줍니다.
   */
  claim(run: StoredScheduleRun, nextRunAt: number | undefined): boolean;
  /** 없는 실행이면 아무 일도 하지 않습니다. */
  updateRun(id: string, changes: ScheduleRunChanges): void;
  /** 최근 것부터 돌려줍니다. 예약마다 최근 `MAX_SCHEDULE_RUNS`개만 남깁니다. */
  runs(scheduleId: string, limit: number): StoredScheduleRun[];
  /** 끝나지 않은 실행입니다. */
  openRuns(): StoredScheduleRun[];
}

/** 예약마다 남기는 실행 기록의 수입니다. */
export const MAX_SCHEDULE_RUNS = 100;

export interface TemplateStore {
  /** 만든 순서대로 돌려줍니다. */
  list(): Template[];
  /** 같은 `id`가 있으면 순서는 두고 내용만 바꿉니다. */
  save(template: Template): void;
  delete(id: string): void;
}

export interface SettingsStore {
  /** 저장하지 않은 항목은 기본값입니다. */
  get(): AppSettings;
  update(changes: Partial<AppSettings>): AppSettings;
}
