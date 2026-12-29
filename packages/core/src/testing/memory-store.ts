import {
  AppErrorException,
  createAppError,
  type RoomEvent,
  roomEventSchema,
  type Template,
} from '@tethercat/protocol';
import {
  type Device,
  MAX_SCHEDULE_RUNS,
  type Room,
  type RoomChanges,
  type Schedule,
  type Store,
  type StoredScheduleRun,
  type Workspace,
} from '../ports/store.js';
import { isMessage, searchableText, toSearchWords } from '../rooms/message-search.js';
import { appSettingsSchema } from '../settings/app-settings.js';

/** 메모리에 저장합니다. 돌려준 값을 바꿔도 저장된 값은 바뀌지 않습니다. */
export function createMemoryStore(): Store {
  const rooms = new Map<string, Room>();
  const events = new Map<string, ReturnType<Store['rooms']['eventsAfter']>>();
  const workspaces = new Map<string, Workspace>();
  const devices = new Map<string, Device>();
  const schedules = new Map<string, Schedule>();
  const templates = new Map<string, Template>();
  /** 최근 것이 앞입니다. */
  let scheduleRuns: StoredScheduleRun[] = [];
  let settings = appSettingsSchema.parse({});

  const changeRoom = (roomId: string, { sessionId, ...changes }: RoomChanges): Room => {
    const room = rooms.get(roomId);
    if (!room) {
      throw new AppErrorException(createAppError('NOT_FOUND', '채팅방을 찾지 못했습니다.'));
    }
    const next: Room = { ...room, ...structuredClone(changes) };
    if (sessionId === null) delete next.sessionId;
    else if (sessionId !== undefined) next.sessionId = sessionId;
    return next;
  };

  return {
    rooms: {
      list: () =>
        structuredClone([...rooms.values()].toSorted((a, b) => b.updatedAt - a.updatedAt)),
      get: (roomId) => structuredClone(rooms.get(roomId)),
      create: (room) => {
        rooms.set(
          room.id,
          structuredClone({
            ...room,
            status: 'idle',
            titleSource: 'default',
            pendingInputs: [],
            lastSeq: 0,
          }),
        );
        events.set(room.id, []);
      },
      update: (roomId, changes) => void rooms.set(roomId, changeRoom(roomId, changes)),
      append: (roomId, drafts, changes) => {
        const room = changeRoom(roomId, changes);
        const saved = events.get(roomId) ?? [];
        const added = drafts.map((draft, index) =>
          roomEventSchema.parse({ ...draft, roomId, seq: room.lastSeq + index + 1 }),
        );
        saved.push(...added);
        rooms.set(roomId, { ...room, lastSeq: room.lastSeq + added.length });
        return structuredClone(added);
      },
      delete: (roomId) => {
        rooms.delete(roomId);
        events.delete(roomId);
      },
      ownBlobs: (roomId) => {
        const others = [...events].flatMap(([id, saved]) => (id === roomId ? [] : saved));
        const shared = new Set(others.flatMap(blobIdsOf));
        const own = new Set((events.get(roomId) ?? []).flatMap(blobIdsOf));
        return [...own].filter((blobId) => !shared.has(blobId));
      },
      eventsAfter: (roomId, afterSeq, limit) =>
        structuredClone((events.get(roomId) ?? []).slice(afterSeq, afterSeq + limit)),
      search: (query, limit) => {
        const words = toSearchWords(query);
        if (words.length === 0) return [];
        // SQLite처럼 같은 때의 글은 나중에 저장한 것을 앞에 둡니다.
        const found = [...events.values()]
          .flat()
          .toReversed()
          .filter(isMessage)
          .filter((event) => {
            const text = toSearchWords(searchableText(event)).join(' ');
            return words.every((word) => text.includes(word));
          });
        return structuredClone(found.toSorted((a, b) => b.ts - a.ts).slice(0, limit));
      },
      findByRef: (ref) =>
        [...events.values()]
          .flat()
          .find(
            (event) =>
              ('requestId' in event && event.requestId === ref) ||
              ('runId' in event && event.runId === ref),
          )?.roomId,
    },
    workspaces: {
      list: () => structuredClone([...workspaces.values()]),
      save: (workspace) => void workspaces.set(workspace.id, structuredClone(workspace)),
      delete: (id) => {
        workspaces.delete(id);
        for (const [roomId, room] of rooms) {
          if (room.workspaceId !== id) continue;
          const { workspaceId: _, ...rest } = room;
          rooms.set(roomId, rest);
        }
      },
    },
    devices: {
      list: () => structuredClone([...devices.values()]),
      get: (id) => structuredClone(devices.get(id)),
      save: (device) => void devices.set(device.id, structuredClone(device)),
      delete: (id) => void devices.delete(id),
    },
    schedules: {
      list: () => structuredClone([...schedules.values()]),
      get: (id) => structuredClone(schedules.get(id)),
      save: (schedule) => void schedules.set(schedule.id, structuredClone(schedule)),
      delete: (id) => {
        schedules.delete(id);
        scheduleRuns = scheduleRuns.filter(({ scheduleId }) => scheduleId !== id);
      },
      claim: (run, nextRunAt) => {
        const schedule = schedules.get(run.scheduleId);
        if (!schedule) return false;
        const { nextRunAt: _, ...rest } = schedule;
        schedules.set(schedule.id, { ...rest, ...(nextRunAt !== undefined && { nextRunAt }) });
        const own = scheduleRuns.filter(({ scheduleId }) => scheduleId === run.scheduleId);
        if (own.some(({ dueAt }) => dueAt === run.dueAt)) return false;
        const kept = new Set(own.slice(0, MAX_SCHEDULE_RUNS - 1));
        const others = scheduleRuns.filter(
          (other) => other.scheduleId !== run.scheduleId || kept.has(other),
        );
        scheduleRuns = [structuredClone(run), ...others];
        return true;
      },
      updateRun: (id, changes) => {
        scheduleRuns = scheduleRuns.map((run) => (run.id === id ? { ...run, ...changes } : run));
      },
      runs: (id, limit) =>
        structuredClone(scheduleRuns.filter(({ scheduleId }) => scheduleId === id).slice(0, limit)),
      openRuns: () => structuredClone(scheduleRuns.filter(({ status }) => status === 'running')),
    },
    templates: {
      list: () => structuredClone([...templates.values()]),
      save: (template) => void templates.set(template.id, structuredClone(template)),
      delete: (id) => void templates.delete(id),
    },
    settings: {
      get: () => ({ ...settings }),
      update: (changes) => {
        settings = appSettingsSchema.parse({ ...settings, ...changes });
        return { ...settings };
      },
    },
    close: () => {},
  };
}

function blobIdsOf(event: RoomEvent): string[] {
  if (event.type === 'image.captured') return [event.blobId];
  if (event.type === 'message.user') return event.attachments.map(({ blobId }) => blobId);
  if (event.type !== 'card.presented' || event.card.kind !== 'files') return [];
  return event.card.files.map(({ blobId }) => blobId);
}
