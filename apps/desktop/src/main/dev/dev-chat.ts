import { randomUUID } from 'node:crypto';
import type { RoomService, Store } from '@tethercat/core';
import {
  emptyRoomState,
  type Ephemeral,
  reduceRoom,
  type RoomEvent,
  type RoomState,
} from '@tethercat/protocol';
import type { DevChatRequest, DevChatView } from '../../shared/dev-chat.js';

const DEV_MODEL = 'haiku';
const MAX_ROOMS = 10;
const HISTORY_PAGE = 500;

const statusLabels = { running: '진행 중', done: '완료', failed: '실패', interrupted: '중단됨' };

/** 폰 없이 엔진을 확인하는 개발용 채팅입니다. 폰처럼 이벤트로 화면 상태를 계산합니다. */
export class DevChat {
  readonly #rooms: RoomService;
  readonly #store: Store['rooms'];
  readonly #states = new Map<string, RoomState>();
  readonly #partials = new Map<string, string>();

  constructor(rooms: RoomService, store: Store['rooms']) {
    this.#rooms = rooms;
    this.#store = store;
  }

  onEvent({ type, roomId }: RoomEvent): void {
    if (type === 'message.assistant' || type === 'run.finished') this.#partials.delete(roomId);
  }

  onEphemeral(item: Ephemeral): void {
    if (item.kind !== 'text.delta') return;
    const written = this.#partials.get(item.roomId) ?? '';
    this.#partials.set(item.roomId, written.slice(0, item.offset) + item.text);
  }

  async handle(request: DevChatRequest): Promise<DevChatView> {
    switch (request.action) {
      case 'read':
        break;
      case 'create': {
        const { id } = this.#rooms.create({
          permissionMode: 'read_only',
          connectorIds: [],
          ...(request.workspaceId !== undefined && { workspaceId: request.workspaceId }),
        });
        this.#rooms.update(id, { model: DEV_MODEL });
        break;
      }
      case 'send': {
        const { roomId, text, delivery } = request;
        await this.#rooms.send({ roomId, text, delivery, clientMessageId: randomUUID() });
        break;
      }
      case 'interrupt':
        await this.#rooms.interrupt(request.roomId);
        break;
      case 'rename':
        this.#rooms.update(request.roomId, { title: request.title });
        break;
    }
    return this.#view();
  }

  #view(): DevChatView {
    const rooms = this.#store.list().slice(0, MAX_ROOMS);
    return {
      rooms: rooms.map(({ id, title, status }) => ({
        id,
        title,
        status,
        lines: this.#lines(this.#replay(id)),
        partial: this.#partials.get(id) ?? '',
      })),
    };
  }

  #lines({ items, runs }: RoomState): DevChatView['rooms'][number]['lines'] {
    return items.flatMap((item): DevChatView['rooms'][number]['lines'] => {
      if (item.kind === 'user') return [{ id: item.id, kind: 'user', text: item.text }];
      if (item.kind === 'assistant') {
        return [{ id: item.id, kind: 'assistant', text: item.markdown }];
      }
      const run = item.kind === 'run' ? runs[item.runId] : undefined;
      if (!run) return [];
      const text = [
        `${statusLabels[run.status]}${run.error ? `: ${run.error.message}` : ''}`,
        ...run.plan.map((task) => `할 일: ${task.text} (${task.status})`),
        ...run.steps.map((step) => `${step.label} (${step.status}) ${step.detail ?? ''}`),
      ].join('\n');
      return [{ id: item.id, kind: 'run', text }];
    });
  }

  #replay(roomId: string): RoomState {
    let state = this.#states.get(roomId) ?? emptyRoomState;
    for (;;) {
      const events = this.#store.eventsAfter(roomId, state.lastSeq, HISTORY_PAGE);
      if (events.length === 0) break;
      state = reduceRoom(events, state);
    }
    this.#states.set(roomId, state);
    return state;
  }
}
