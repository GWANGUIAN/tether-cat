import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describeStore } from '@tethercat/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MigrationError, NewerDatabaseError, openDatabase } from './database.js';
import { migrations } from './migrations.js';
import { createSqliteRequestLedger } from './sqlite-request-ledger.js';
import { createSqliteStore } from './sqlite-store.js';

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'tethercat-db-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const open = (versions: readonly string[] = migrations) =>
  openDatabase({
    file: join(dir, 'data', 'test.db'),
    backupDir: join(dir, 'backups'),
    migrations: versions,
  });
const backups = () => readdirSync(join(dir, 'backups'));

describeStore('SQLite', () => createSqliteStore(open()));

const room = {
  id: '0b7c2f0e-55a5-4c39-9d5b-3a1f1f0c8a01',
  title: '이전 대화',
  updatedAt: 1,
  pinned: false,
  archived: false,
  permissionMode: 'ask',
  connectorIds: [],
} as const;

describe('마이그레이션', () => {
  const addNote = `ALTER TABLE rooms ADD COLUMN note TEXT NOT NULL DEFAULT '없음'`;

  it('다시 열어도 저장한 내용이 남아 있고 백업을 만들지 않습니다', () => {
    const first = createSqliteStore(open());
    first.rooms.create({ ...room, connectorIds: [] });
    first.close();
    const second = createSqliteStore(open());
    expect(second.rooms.list()).toMatchObject([{ title: '이전 대화' }]);
    second.close();
    expect(readdirSync(dir)).not.toContain('backups');
  });

  it.each(migrations.map((_, index) => index + 1))(
    '버전 %i에서 다음 버전으로 바꿔도 내용을 지키고, 바꾸기 전 상태를 백업합니다',
    (version) => {
      const old = open(migrations.slice(0, version));
      old.exec(`INSERT INTO settings VALUES ('theme', '"dark"')`);
      old.close();

      const db = open([...migrations, addNote]);
      expect(createSqliteStore(db).settings.get().theme).toBe('dark');
      expect(db.prepare('PRAGMA user_version').get()).toEqual({
        user_version: migrations.length + 1,
      });
      db.close();

      const [name] = backups();
      expect(name).toMatch(new RegExp(`-v${String(version)}\\.db$`));
      const backup = new DatabaseSync(join(dir, 'backups', name ?? ''), { readOnly: true });
      expect(backup.prepare('PRAGMA user_version').get()).toEqual({ user_version: version });
      expect(backup.prepare('SELECT value FROM settings').all()).toEqual([{ value: '"dark"' }]);
      backup.close();
    },
  );

  it('이미 있던 방의 마지막 글을 기록에서 찾아 채웁니다', () => {
    const old = open(migrations.slice(0, 3));
    const insertRoom = old.prepare(
      `INSERT INTO rooms (id, title, title_source, status, last_seq, updated_at, pinned, archived,
        permission_mode, connector_ids, pending_inputs)
       VALUES (?, '방', 'default', 'done', 3, 1, 0, 0, 'ask', '[]', '[]')`,
    );
    const empty = '0b7c2f0e-55a5-4c39-9d5b-3a1f1f0c8a02';
    for (const id of [room.id, empty]) insertRoom.run(id);
    const insertEvent = old.prepare('INSERT INTO events (room_id, seq, body) VALUES (?, ?, ?)');
    const bodies = [
      { type: 'message.user', text: '질문', ts: 1 },
      { type: 'message.assistant', markdown: '가'.repeat(300), ts: 2 },
      { type: 'run.finished', ts: 3 },
    ];
    for (const [index, body] of bodies.entries()) {
      insertEvent.run(room.id, index + 1, JSON.stringify(body));
    }
    old.close();
    const store = createSqliteStore(open());
    expect(store.rooms.get(room.id)?.lastMessage).toEqual({
      from: 'assistant',
      text: '가'.repeat(200),
      ts: 2,
    });
    expect(store.rooms.get(empty)).not.toHaveProperty('lastMessage');
    store.close();
  });

  it('이미 있던 대화도 검색에서 찾습니다', () => {
    const old = open(migrations.slice(0, 5));
    old
      .prepare(
        `INSERT INTO rooms (id, title, title_source, status, last_seq, updated_at, pinned, archived,
          permission_mode, connector_ids, pending_inputs)
         VALUES (?, '방', 'default', 'done', 1, 1, 0, 0, 'ask', '[]', '[]')`,
      )
      .run(room.id);
    const event = { type: 'message.assistant', markdown: '회의는 3시입니다.', ts: 7 };
    old
      .prepare('INSERT INTO events (room_id, seq, body) VALUES (?, 1, ?)')
      .run(room.id, JSON.stringify({ ...event, roomId: room.id, seq: 1, id: room.id }));
    old.close();
    const store = createSqliteStore(open());
    expect(store.rooms.search('회의', 10)).toMatchObject([{ roomId: room.id, seq: 1, ts: 7 }]);
    store.close();
  });

  it('중간에 실패하면 이전 버전 그대로 남습니다', () => {
    const old = createSqliteStore(open());
    old.rooms.create({ ...room, connectorIds: [] });
    old.close();
    expect(() =>
      open([...migrations, `${addNote}; DELETE FROM rooms; SELECT * FROM nowhere;`]),
    ).toThrow(MigrationError);
    const store = createSqliteStore(open());
    expect(store.rooms.list()).toHaveLength(1);
    store.close();
  });

  it('여러 단계를 바꾸다 실패해도 이전 버전의 앱이 열 수 있습니다', () => {
    open().close();
    expect(() => open([...migrations, addNote, 'SELECT * FROM nowhere;'])).toThrow(MigrationError);
    open().close();
    expect(backups()).toHaveLength(1);
  });

  it('백업은 최근 5개만 남깁니다', () => {
    const versions = Array.from({ length: 8 }, (_, index) => `CREATE TABLE t${String(index)} (a)`);
    for (let count = 1; count <= versions.length; count++) open(versions.slice(0, count)).close();
    expect(backups()).toHaveLength(5);
    expect(backups().at(-1)).toMatch(/-v7\.db$/);
  });

  it('더 새 버전의 DB는 열지 않습니다', () => {
    open([...migrations, addNote]).close();
    expect(() => open()).toThrow(NewerDatabaseError);
  });
});

/** DB 파일과 WAL에 있는 글자 그대로입니다. */
const savedBytes = () =>
  readdirSync(join(dir, 'data'))
    .map((name) => readFileSync(join(dir, 'data', name)).toString('latin1'))
    .join('');

it('방을 지우면 대화의 글이 DB 파일 어디에도 남지 않습니다', () => {
  const store = createSqliteStore(open());
  const other = { ...room, id: '0b7c2f0e-55a5-4c39-9d5b-3a1f1f0c8a03' };
  for (const { id } of [room, other]) {
    store.rooms.create({ ...room, id, connectorIds: [] });
    const text = id === room.id ? '지울 비밀 이야기 topsecret' : '남길 이야기 keepthis';
    for (let index = 0; index < 20; index++) {
      store.rooms.append(
        id,
        [{ type: 'message.assistant', id: crypto.randomUUID(), ts: index, markdown: text }],
        { lastMessage: { from: 'assistant', text, ts: index } },
      );
    }
  }
  expect(savedBytes()).toContain('topsecret');
  store.rooms.delete(room.id);
  const left = savedBytes();
  for (const word of ['topsecret', '비밀', '밀 이']) {
    expect(left).not.toContain(Buffer.from(word).toString('latin1'));
  }
  expect(left).toContain('keepthis');
  store.close();
});

describe('요청 기록', () => {
  it('앱을 다시 켜도 같은 요청을 새 요청으로 보지 않습니다', async () => {
    const outcome = { ok: true, result: { roomId: 'a' } } as const;
    const db = open();
    const ledger = createSqliteRequestLedger(db);
    expect(await ledger.begin('done')).toEqual({ state: 'new' });
    await ledger.finish('done', outcome);
    expect(await ledger.begin('stopped')).toEqual({ state: 'new' });
    db.close();

    const reopened = open();
    const next = createSqliteRequestLedger(reopened);
    expect(await next.begin('done')).toEqual({ state: 'finished', outcome });
    expect(await next.begin('stopped')).toEqual({ state: 'unfinished' });
    reopened.close();
  });
});
