import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import { type AppSettings, appSettingsSchema, type Room, type Store } from '@tethercat/core';
import {
  AppErrorException,
  createAppError,
  permissionModeSchema,
  roomEventSchema,
  roomStatusSchema,
} from '@tethercat/protocol';
import { z } from 'zod';
import { transaction } from './database.js';

const flag = z.int().transform((value) => value !== 0);
const json = z.string().transform((value): unknown => JSON.parse(value));

const workspaceRow = z
  .object({
    id: z.string(),
    name: z.string(),
    path: z.string(),
    permission_mode: permissionModeSchema,
    created_at: z.int(),
  })
  .transform(({ permission_mode: permissionMode, created_at: createdAt, ...rest }) => ({
    ...rest,
    permissionMode,
    createdAt,
  }));

const roomRow = z
  .object({
    id: z.string(),
    title: z.string(),
    status: roomStatusSchema,
    last_seq: z.int(),
    updated_at: z.int(),
    pinned: flag,
    archived: flag,
    permission_mode: permissionModeSchema,
    connector_ids: json.pipe(z.array(z.string())),
    workspace_id: z.string().nullable(),
    model: z.string().nullable(),
  })
  .transform((row): Room => ({
    id: row.id,
    title: row.title,
    status: row.status,
    lastSeq: row.last_seq,
    updatedAt: row.updated_at,
    pinned: row.pinned,
    archived: row.archived,
    permissionMode: row.permission_mode,
    connectorIds: row.connector_ids,
    ...(row.workspace_id !== null && { workspaceId: row.workspace_id }),
    ...(row.model !== null && { model: row.model }),
  }));

const deviceRow = z
  .object({
    id: z.string(),
    name: z.string(),
    link_public_key: z.instanceof(Uint8Array),
    signing_public_key: z.instanceof(Uint8Array),
    paired_at: z.int(),
  })
  .transform((row) => ({
    id: row.id,
    name: row.name,
    linkPublicKey: row.link_public_key,
    signingPublicKey: row.signing_public_key,
    pairedAt: row.paired_at,
  }));

const eventRow = z.object({ body: json.pipe(roomEventSchema) }).transform((row) => row.body);
const settingRow = z.object({ key: z.string(), value: json });

/** DB에서 읽은 값도 밖에서 들어온 값이므로 형식을 확인합니다. */
function all<T>(rows: Record<string, SQLOutputValue>[], schema: z.ZodType<T>): T[] {
  return rows.map((row) => schema.parse(row));
}

export function createSqliteStore(db: DatabaseSync): Store {
  const sql = {
    rooms: db.prepare('SELECT * FROM rooms ORDER BY updated_at DESC'),
    insertRoom: db.prepare(
      `INSERT INTO rooms (id, title, status, last_seq, updated_at, pinned, archived,
         permission_mode, connector_ids, workspace_id, model)
       VALUES (?, ?, 'idle', 0, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    lastSeq: db.prepare('SELECT last_seq FROM rooms WHERE id = ?'),
    updateRoom: db.prepare(
      'UPDATE rooms SET last_seq = ?, status = ?, updated_at = ? WHERE id = ?',
    ),
    insertEvent: db.prepare('INSERT INTO events (room_id, seq, body) VALUES (?, ?, ?)'),
    eventsAfter: db.prepare(
      'SELECT body FROM events WHERE room_id = ? AND seq > ? ORDER BY seq LIMIT ?',
    ),
    workspaces: db.prepare('SELECT * FROM workspaces ORDER BY created_at, rowid'),
    // REPLACE는 지웠다가 다시 넣어 방의 폴더 연결까지 풀므로 쓰지 않습니다.
    saveWorkspace: db.prepare(
      `INSERT INTO workspaces (id, name, path, permission_mode, created_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, path = excluded.path,
         permission_mode = excluded.permission_mode`,
    ),
    deleteWorkspace: db.prepare('DELETE FROM workspaces WHERE id = ?'),
    devices: db.prepare('SELECT * FROM devices ORDER BY paired_at'),
    device: db.prepare('SELECT * FROM devices WHERE id = ?'),
    saveDevice: db.prepare('INSERT OR REPLACE INTO devices VALUES (?, ?, ?, ?, ?)'),
    deleteDevice: db.prepare('DELETE FROM devices WHERE id = ?'),
    settings: db.prepare('SELECT key, value FROM settings'),
    saveSetting: db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)'),
  };

  const readSettings = (): AppSettings =>
    appSettingsSchema.parse(
      Object.fromEntries(all(sql.settings.all(), settingRow).map(({ key, value }) => [key, value])),
    );

  return {
    rooms: {
      list: () => all(sql.rooms.all(), roomRow),
      create: (room) => {
        sql.insertRoom.run(
          room.id,
          room.title,
          room.updatedAt,
          Number(room.pinned),
          Number(room.archived),
          room.permissionMode,
          JSON.stringify(room.connectorIds),
          room.workspaceId ?? null,
          room.model ?? null,
        );
      },
      append: (roomId, drafts, { status, updatedAt }) =>
        transaction(db, () => {
          const row = sql.lastSeq.get(roomId);
          if (!row) {
            throw new AppErrorException(createAppError('NOT_FOUND', '채팅방을 찾지 못했습니다.'));
          }
          const { last_seq: lastSeq } = z.object({ last_seq: z.int() }).parse(row);
          const events = drafts.map((draft, index) =>
            roomEventSchema.parse({ ...draft, roomId, seq: lastSeq + index + 1 }),
          );
          for (const event of events) {
            sql.insertEvent.run(roomId, event.seq, JSON.stringify(event));
          }
          sql.updateRoom.run(lastSeq + events.length, status, updatedAt, roomId);
          return events;
        }),
      eventsAfter: (roomId, afterSeq, limit) =>
        all(sql.eventsAfter.all(roomId, afterSeq, limit), eventRow),
    },
    workspaces: {
      list: () => all(sql.workspaces.all(), workspaceRow),
      save: ({ id, name, path, permissionMode, createdAt }) => {
        sql.saveWorkspace.run(id, name, path, permissionMode, createdAt);
      },
      delete: (id) => {
        sql.deleteWorkspace.run(id);
      },
    },
    devices: {
      list: () => all(sql.devices.all(), deviceRow),
      get: (id) => all(sql.device.all(id), deviceRow)[0],
      save: ({ id, name, linkPublicKey, signingPublicKey, pairedAt }) => {
        sql.saveDevice.run(id, name, linkPublicKey, signingPublicKey, pairedAt);
      },
      delete: (id) => {
        sql.deleteDevice.run(id);
      },
    },
    settings: {
      get: readSettings,
      update: (changes) =>
        transaction(db, () => {
          for (const [key, value] of Object.entries(changes)) {
            if (value !== undefined) sql.saveSetting.run(key, JSON.stringify(value));
          }
          // 형식에 맞지 않으면 여기서 오류가 나고 저장도 취소됩니다.
          return readSettings();
        }),
    },
    close: () => db.close(),
  };
}
