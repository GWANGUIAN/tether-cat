import type { DatabaseSync } from 'node:sqlite';
import {
  type AppSettings,
  appSettingsSchema,
  isMessage,
  type Room,
  type RoomChanges,
  searchableText,
  type Store,
} from '@tethercat/core';
import { tr } from '@tethercat/i18n';
import {
  AppErrorException,
  createAppError,
  lastMessageSchema,
  notificationSettingsSchema,
  permissionModeSchema,
  roomEventSchema,
  roomStatusSchema,
  uuidSchema,
} from '@tethercat/protocol';
import { z } from 'zod';
import { transaction } from './database.js';
import { all, flag, json } from './rows.js';
import { createScheduleStore } from './schedule-store.js';
import { toIndexText, toMatchQuery } from './search-index.js';
import { createTemplateStore } from './template-store.js';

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

const pendingInput = z
  .object({
    id: z.string(),
    text: z.string(),
    images: z.array(z.string()).optional(),
    files: z.array(z.string()).optional(),
    scheduled: z.literal(true).optional(),
  })
  .transform(({ images, files, scheduled, ...input }) => ({
    ...input,
    ...(images && { images }),
    ...(files && { files }),
    ...(scheduled && { scheduled }),
  }));

const roomRow = z
  .object({
    id: z.string(),
    title: z.string(),
    title_source: z.enum(['default', 'auto', 'user']),
    status: roomStatusSchema,
    last_seq: z.int(),
    updated_at: z.int(),
    pinned: flag,
    archived: flag,
    permission_mode: permissionModeSchema,
    connector_ids: json.pipe(z.array(z.string())),
    workspace_id: z.string().nullable(),
    folder_id: z.string().nullable(),
    model: z.string().nullable(),
    session_id: z.string().nullable(),
    pending_inputs: json.pipe(z.array(pendingInput)),
    last_message: json.pipe(lastMessageSchema).nullable(),
    context_percent: z.int().nullable(),
  })
  .transform((row): Room => ({
    id: row.id,
    title: row.title,
    titleSource: row.title_source,
    status: row.status,
    lastSeq: row.last_seq,
    updatedAt: row.updated_at,
    pinned: row.pinned,
    archived: row.archived,
    permissionMode: row.permission_mode,
    connectorIds: row.connector_ids,
    ...(row.workspace_id !== null && { workspaceId: row.workspace_id }),
    ...(row.folder_id !== null && { folderId: row.folder_id }),
    ...(row.model !== null && { model: row.model }),
    ...(row.session_id !== null && { sessionId: row.session_id }),
    pendingInputs: row.pending_inputs,
    ...(row.last_message !== null && { lastMessage: row.last_message }),
    ...(row.context_percent !== null && { contextPercent: row.context_percent }),
  }));

const deviceRow = z
  .object({
    id: z.string(),
    name: z.string(),
    link_public_key: z.instanceof(Uint8Array),
    signing_public_key: z.instanceof(Uint8Array),
    paired_at: z.int(),
    last_seen_at: z.int().nullable(),
    revoked_at: z.int().nullable(),
    notifications: json.pipe(notificationSettingsSchema).nullable(),
  })
  .transform((row) => ({
    id: row.id,
    name: row.name,
    linkPublicKey: row.link_public_key,
    signingPublicKey: row.signing_public_key,
    pairedAt: row.paired_at,
    ...(row.last_seen_at !== null && { lastSeenAt: row.last_seen_at }),
    ...(row.revoked_at !== null && { revokedAt: row.revoked_at }),
    ...(row.notifications !== null && { notifications: row.notifications }),
  }));

const eventRow = z.object({ body: json.pipe(roomEventSchema) }).transform((row) => row.body);
const refRow = z.object({ room_id: z.string() }).transform((row) => row.room_id);
const blobRow = z.object({ blob_id: uuidSchema }).transform((row) => row.blob_id);
const settingRow = z.object({ key: z.string(), value: json });

export function createSqliteStore(db: DatabaseSync): Store {
  const sql = {
    rooms: db.prepare('SELECT * FROM rooms ORDER BY updated_at DESC'),
    insertRoom: db.prepare(
      `INSERT INTO rooms (id, title, status, last_seq, updated_at, pinned, archived,
         permission_mode, connector_ids, workspace_id, model, folder_id)
       VALUES (?, ?, 'idle', 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    room: db.prepare('SELECT * FROM rooms WHERE id = ?'),
    updateRoom: db.prepare(
      `UPDATE rooms SET title = ?, title_source = ?, status = ?, last_seq = ?, updated_at = ?,
         pinned = ?, archived = ?, permission_mode = ?, connector_ids = ?, model = ?,
         session_id = ?, pending_inputs = ?, last_message = ?, context_percent = ? WHERE id = ?`,
    ),
    deleteRoom: db.prepare('DELETE FROM rooms WHERE id = ?'),
    ownBlobs: db.prepare(
      `SELECT tree.atom AS blob_id FROM events, json_tree(body) AS tree
         WHERE room_id = ?1 AND tree.key = 'blobId'
       EXCEPT
       SELECT tree.atom FROM events, json_tree(body) AS tree
         WHERE room_id <> ?1 AND body LIKE '%"blobId"%' AND tree.key = 'blobId'`,
    ),
    insertEvent: db.prepare('INSERT INTO events (room_id, seq, body) VALUES (?, ?, ?)'),
    eventsAfter: db.prepare(
      'SELECT body FROM events WHERE room_id = ? AND seq > ? ORDER BY seq LIMIT ?',
    ),
    insertMessage: db.prepare(
      'INSERT INTO searchable_messages (room_id, seq, ts) VALUES (?, ?, ?)',
    ),
    indexMessage: db.prepare('INSERT INTO message_index (rowid, text) VALUES (?, ?)'),
    compactIndex: db.prepare("INSERT INTO message_index (message_index) VALUES ('optimize')"),
    search: db.prepare(
      `SELECT body FROM message_index
         JOIN searchable_messages AS message ON message.id = message_index.rowid
         JOIN events USING (room_id, seq)
       WHERE message_index MATCH ? ORDER BY message.ts DESC, message.id DESC LIMIT ?`,
    ),
    // 알림을 누르고 바로 찾는 것이라 대부분 마지막에 있습니다. 그래서 최근 것부터 봅니다.
    eventByRef: db.prepare(
      `SELECT room_id FROM events WHERE body ->> 'requestId' = ?1 OR body ->> 'runId' = ?1
       ORDER BY rowid DESC LIMIT 1`,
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
    saveDevice: db.prepare(
      `INSERT OR REPLACE INTO devices
         (id, name, link_public_key, signing_public_key, paired_at, last_seen_at, revoked_at,
          notifications)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ),
    deleteDevice: db.prepare('DELETE FROM devices WHERE id = ?'),
    settings: db.prepare('SELECT key, value FROM settings'),
    saveSetting: db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)'),
  };

  const readSettings = (): AppSettings =>
    appSettingsSchema.parse(
      Object.fromEntries(all(sql.settings.all(), settingRow).map(({ key, value }) => [key, value])),
    );

  const readRoom = (roomId: string): Room | undefined => all(sql.room.all(roomId), roomRow)[0];

  /** 트랜잭션 안에서 부릅니다. 바꾸기 전의 방을 돌려줍니다. */
  const changeRoom = (roomId: string, changes: RoomChanges, addedEvents = 0): Room => {
    const room = readRoom(roomId);
    if (!room) {
      throw new AppErrorException(
        createAppError('NOT_FOUND', tr('채팅방을 찾지 못했습니다.', 'Couldn’t find the chat.')),
      );
    }
    const next = { ...room, ...changes };
    sql.updateRoom.run(
      next.title,
      next.titleSource,
      next.status,
      room.lastSeq + addedEvents,
      next.updatedAt,
      Number(next.pinned),
      Number(next.archived),
      next.permissionMode,
      JSON.stringify(next.connectorIds),
      next.model ?? null,
      next.sessionId ?? null,
      JSON.stringify(next.pendingInputs),
      next.lastMessage ? JSON.stringify(next.lastMessage) : null,
      next.contextPercent ?? null,
      roomId,
    );
    return room;
  };

  return {
    rooms: {
      list: () => all(sql.rooms.all(), roomRow),
      get: readRoom,
      update: (roomId, changes) =>
        transaction(db, () => {
          changeRoom(roomId, changes);
        }),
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
          room.folderId ?? null,
        );
      },
      delete: (roomId) => {
        transaction(db, () => {
          sql.deleteRoom.run(roomId);
          // 지운 글의 조각은 색인을 합칠 때까지 파일에 남습니다.
          sql.compactIndex.run();
        });
        // 바뀌기 전 내용이 남은 WAL도 비웁니다. 다른 곳에서 읽는 중이면 다음에 비웁니다.
        db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
      },
      ownBlobs: (roomId) => all(sql.ownBlobs.all(roomId), blobRow),
      append: (roomId, drafts, changes) =>
        transaction(db, () => {
          const { lastSeq } = changeRoom(roomId, changes, drafts.length);
          const events = drafts.map((draft, index) =>
            roomEventSchema.parse({ ...draft, roomId, seq: lastSeq + index + 1 }),
          );
          for (const event of events) {
            sql.insertEvent.run(roomId, event.seq, JSON.stringify(event));
            if (!isMessage(event)) continue;
            const { lastInsertRowid } = sql.insertMessage.run(roomId, event.seq, event.ts);
            sql.indexMessage.run(lastInsertRowid, toIndexText(searchableText(event)));
          }
          return events;
        }),
      eventsAfter: (roomId, afterSeq, limit) =>
        all(sql.eventsAfter.all(roomId, afterSeq, limit), eventRow),
      search: (query, limit) => {
        const match = toMatchQuery(query);
        if (match === undefined) return [];
        return all(sql.search.all(match, limit), eventRow).filter(isMessage);
      },
      findByRef: (ref) => all(sql.eventByRef.all(ref), refRow)[0],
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
      save: ({ id, name, linkPublicKey, signingPublicKey, pairedAt, ...rest }) => {
        const { lastSeenAt, revokedAt, notifications } = rest;
        sql.saveDevice.run(
          id,
          name,
          linkPublicKey,
          signingPublicKey,
          pairedAt,
          lastSeenAt ?? null,
          revokedAt ?? null,
          notifications ? JSON.stringify(notifications) : null,
        );
      },
      delete: (id) => {
        sql.deleteDevice.run(id);
      },
    },
    schedules: createScheduleStore(db),
    templates: createTemplateStore(db),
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
