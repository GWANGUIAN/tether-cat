import { AppErrorException, createAppError, roomEventSchema } from '@tethercat/protocol';
import type { Device, Room, Store, Workspace } from '../ports/store.js';
import { appSettingsSchema } from '../settings/app-settings.js';

/** 메모리에 저장합니다. 돌려준 값을 바꿔도 저장된 값은 바뀌지 않습니다. */
export function createMemoryStore(): Store {
  const rooms = new Map<string, Room>();
  const events = new Map<string, ReturnType<Store['rooms']['eventsAfter']>>();
  const workspaces = new Map<string, Workspace>();
  const devices = new Map<string, Device>();
  let settings = appSettingsSchema.parse({});

  return {
    rooms: {
      list: () =>
        structuredClone([...rooms.values()].toSorted((a, b) => b.updatedAt - a.updatedAt)),
      create: (room) => {
        rooms.set(room.id, structuredClone({ ...room, status: 'idle', lastSeq: 0 }));
        events.set(room.id, []);
      },
      append: (roomId, drafts, changes) => {
        const room = rooms.get(roomId);
        const saved = events.get(roomId);
        if (!room || !saved) {
          throw new AppErrorException(createAppError('NOT_FOUND', '채팅방을 찾지 못했습니다.'));
        }
        const added = drafts.map((draft, index) =>
          roomEventSchema.parse({ ...draft, roomId, seq: room.lastSeq + index + 1 }),
        );
        saved.push(...added);
        rooms.set(roomId, { ...room, ...changes, lastSeq: room.lastSeq + added.length });
        return structuredClone(added);
      },
      eventsAfter: (roomId, afterSeq, limit) =>
        structuredClone((events.get(roomId) ?? []).slice(afterSeq, afterSeq + limit)),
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
