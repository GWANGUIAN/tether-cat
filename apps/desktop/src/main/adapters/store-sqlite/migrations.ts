/**
 * DB의 버전별 변경입니다. 순서가 곧 버전이라 이미 배포한 항목은 고치거나 지우지 않고 뒤에 더합니다.
 * 비밀 값을 담는 열을 만들지 않습니다.
 */
export const migrations: readonly string[] = [
  // 1: 방, 이벤트, 폴더, 기기, 설정, 처리한 요청
  `
  CREATE TABLE workspaces (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    path TEXT NOT NULL UNIQUE COLLATE NOCASE,
    permission_mode TEXT NOT NULL,
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE rooms (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    status TEXT NOT NULL,
    last_seq INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    pinned INTEGER NOT NULL,
    archived INTEGER NOT NULL,
    permission_mode TEXT NOT NULL,
    connector_ids TEXT NOT NULL,
    workspace_id TEXT REFERENCES workspaces (id) ON DELETE SET NULL,
    model TEXT
  ) STRICT;

  CREATE TABLE events (
    room_id TEXT NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    body TEXT NOT NULL,
    PRIMARY KEY (room_id, seq)
  ) STRICT;

  CREATE TABLE devices (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    link_public_key BLOB NOT NULL,
    signing_public_key BLOB NOT NULL,
    paired_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  ) STRICT;

  CREATE TABLE requests (
    key TEXT PRIMARY KEY,
    outcome TEXT
  ) STRICT;
  `,
  // 2: 에이전트 실행에 필요한 방 정보
  `
  ALTER TABLE rooms ADD COLUMN title_source TEXT NOT NULL DEFAULT 'default';
  ALTER TABLE rooms ADD COLUMN session_id TEXT;
  ALTER TABLE rooms ADD COLUMN pending_inputs TEXT NOT NULL DEFAULT '[]';
  `,
  // 3: 폰의 마지막 접속과 해제
  `
  ALTER TABLE devices ADD COLUMN last_seen_at INTEGER;
  ALTER TABLE devices ADD COLUMN revoked_at INTEGER;
  `,
  // 4: 방 목록에 보일 마지막 글. 이미 있는 방은 기록에서 찾아 채웁니다.
  `
  ALTER TABLE rooms ADD COLUMN last_message TEXT;
  UPDATE rooms SET last_message = (
    SELECT json_object(
      'from', CASE body ->> 'type' WHEN 'message.user' THEN 'user' ELSE 'assistant' END,
      'text', substr(coalesce(body ->> 'text', body ->> 'markdown'), 1, 200),
      'ts', body ->> 'ts'
    )
    FROM events
    WHERE room_id = rooms.id AND body ->> 'type' IN ('message.user', 'message.assistant')
    ORDER BY seq DESC LIMIT 1
  );
  `,
  // 5: 폰마다 정하는 알림 설정
  `
  ALTER TABLE devices ADD COLUMN notifications TEXT;
  `,
  // 6: 대화 검색. 글은 `events`에만 두고 여기에는 찾는 데 쓰는 조각만 넣습니다(`search-index.ts`).
  `
  CREATE TABLE searchable_messages (
    id INTEGER PRIMARY KEY,
    room_id TEXT NOT NULL REFERENCES rooms (id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    ts INTEGER NOT NULL,
    UNIQUE (room_id, seq)
  ) STRICT;
  CREATE VIRTUAL TABLE message_index USING fts5(
    text, content = '', contentless_delete = 1, tokenize = 'ascii'
  );
  CREATE TRIGGER searchable_messages_deleted AFTER DELETE ON searchable_messages BEGIN
    DELETE FROM message_index WHERE rowid = old.id;
  END;

  INSERT INTO searchable_messages (room_id, seq, ts)
    SELECT room_id, seq, body ->> 'ts' FROM events
    WHERE body ->> 'type' IN ('message.user', 'message.assistant');
  INSERT INTO message_index (rowid, text)
    SELECT id, to_index_text(coalesce(body ->> 'text', body ->> 'markdown'))
    FROM searchable_messages JOIN events USING (room_id, seq);
  `,
  // 7: 방의 문맥 사용량
  `
  ALTER TABLE rooms ADD COLUMN context_percent INTEGER;
  `,
  // 8: 나눈 방이 함께 쓰는 전용 폴더
  `
  ALTER TABLE rooms ADD COLUMN folder_id TEXT;
  `,
  // 9: 자주 쓰는 지시, 예약과 그 실행 기록. 같은 회차는 두 번 기록할 수 없습니다.
  `
  CREATE TABLE templates (
    id TEXT PRIMARY KEY,
    body TEXT NOT NULL
  ) STRICT;

  CREATE TABLE schedules (
    id TEXT PRIMARY KEY,
    body TEXT NOT NULL,
    enabled INTEGER NOT NULL,
    next_run_at INTEGER,
    failures INTEGER NOT NULL,
    stopped INTEGER NOT NULL,
    room_id TEXT,
    created_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE schedule_runs (
    id TEXT PRIMARY KEY,
    schedule_id TEXT NOT NULL REFERENCES schedules (id) ON DELETE CASCADE,
    due_at INTEGER NOT NULL,
    status TEXT NOT NULL,
    manual INTEGER NOT NULL,
    message TEXT,
    room_id TEXT,
    UNIQUE (schedule_id, due_at)
  ) STRICT;
  `,
];
