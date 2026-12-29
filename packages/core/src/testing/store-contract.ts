import { randomUUID } from 'node:crypto';
import { AppErrorException, type FileRef } from '@tethercat/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MAX_SCHEDULE_RUNS,
  type NewRoom,
  type NewRoomEvent,
  type Schedule,
  type Store,
  type StoredScheduleRun,
  type Workspace,
} from '../ports/store.js';

const newRoom = (changes: Partial<NewRoom> = {}): NewRoom => ({
  id: randomUUID(),
  title: '새 채팅',
  updatedAt: 1,
  pinned: false,
  archived: false,
  permissionMode: 'ask',
  connectorIds: [],
  ...changes,
});

const initial = { status: 'idle', titleSource: 'default', pendingInputs: [], lastSeq: 0 };

const message = (markdown: string): NewRoomEvent => ({
  type: 'message.assistant',
  id: randomUUID(),
  ts: 1,
  markdown,
});

const newFile = (blobId: string, name = 'a.txt'): FileRef => ({
  blobId,
  name,
  size: 1,
  mime: 'a/b',
});

const userMessage = (text: string, ts: number, attachments: FileRef[] = []): NewRoomEvent => ({
  type: 'message.user',
  id: randomUUID(),
  clientMessageId: randomUUID(),
  ts,
  text,
  attachments,
});

/** 찾은 메시지의 시각입니다. */
const search = (store: Store, query: string, limit = 10) =>
  store.rooms.search(query, limit).map(({ ts }) => ts);

const newWorkspace = (changes: Partial<Workspace> = {}): Workspace => ({
  id: randomUUID(),
  name: '문서',
  path: `C:\\work\\${randomUUID()}`,
  permissionMode: 'ask',
  createdAt: 1,
  ...changes,
});

const newSchedule = (changes: Partial<Schedule> = {}): Schedule => ({
  id: randomUUID(),
  name: '아침 일정',
  prompt: '오늘 일정을 알려 줘',
  timing: { kind: 'weekly', days: [1, 3], time: 480 },
  timeZone: 'Asia/Seoul',
  connectorIds: ['google-calendar'],
  permissionMode: 'ask',
  missed: 'skip',
  enabled: true,
  nextRunAt: 1000,
  failures: 0,
  stopped: false,
  createdAt: 1,
  ...changes,
});

const newRun = (scheduleId: string, dueAt: number): StoredScheduleRun => ({
  id: randomUUID(),
  scheduleId,
  dueAt,
  status: 'running',
  manual: false,
});

/** 모든 `Store` 구현이 통과해야 하는 규격입니다. */
export function describeStore(name: string, open: () => Store): void {
  describe(`${name}: Store 규격`, () => {
    let store: Store;
    beforeEach(() => {
      store = open();
    });
    afterEach(() => store.close());

    it('방을 만들고 최근에 바뀐 순서로 돌려줍니다', () => {
      const workspace = newWorkspace();
      store.workspaces.save(workspace);
      const older = newRoom({ updatedAt: 1 });
      const newer = newRoom({
        updatedAt: 2,
        pinned: true,
        connectorIds: ['gmail'],
        workspaceId: workspace.id,
        folderId: older.id,
        model: 'sonnet',
      });
      store.rooms.create(older);
      store.rooms.create(newer);
      expect(store.rooms.list()).toEqual([
        { ...newer, ...initial },
        { ...older, ...initial },
      ]);
      expect(store.rooms.get(older.id)).toEqual({ ...older, ...initial });
      expect(store.rooms.get(randomUUID())).toBeUndefined();
    });

    it('방의 정보만 바꾸고, 주지 않은 항목은 그대로 둡니다', () => {
      const room = newRoom();
      store.rooms.create(room);
      const pendingInputs = [{ id: randomUUID(), text: '아직 전달되지 않은 지시' }];
      store.rooms.update(room.id, { title: '여행', titleSource: 'user', sessionId: 's1' });
      const lastMessage = { from: 'user', text: '안녕', ts: 3 } as const;
      const contextPercent = 40;
      store.rooms.update(room.id, { pinned: true, model: 'haiku', pendingInputs, lastMessage });
      store.rooms.update(room.id, { contextPercent });
      const changed = {
        ...room,
        ...initial,
        title: '여행',
        titleSource: 'user',
        pinned: true,
        model: 'haiku',
        pendingInputs,
        lastMessage,
        contextPercent,
      };
      expect(store.rooms.get(room.id)).toEqual({ ...changed, sessionId: 's1' });
      store.rooms.append(room.id, [], { sessionId: null });
      expect(store.rooms.get(room.id)).toEqual(changed);
      expect(() => store.rooms.update(randomUUID(), { pinned: true })).toThrow(AppErrorException);
    });

    it('이벤트에 방마다 1부터 빈 번호 없이 순번을 매기고 방의 상태를 함께 바꿉니다', () => {
      const [a, b] = [newRoom(), newRoom()];
      store.rooms.create(a);
      store.rooms.create(b);
      const changes = { status: 'running', updatedAt: 5 } as const;
      store.rooms.append(a.id, [message('1'), message('2')], changes);
      store.rooms.append(b.id, [message('다른 방')], changes);
      const [added] = store.rooms.append(a.id, [message('3')], changes);
      expect(added).toMatchObject({ roomId: a.id, seq: 3, markdown: '3' });
      expect(store.rooms.eventsAfter(a.id, 1, 10)).toMatchObject([
        { seq: 2, markdown: '2' },
        { seq: 3, markdown: '3' },
      ]);
      expect(store.rooms.eventsAfter(a.id, 0, 1)).toHaveLength(1);
      expect(store.rooms.list().find((room) => room.id === a.id)).toMatchObject({
        lastSeq: 3,
        ...changes,
      });
    });

    it('일부 이벤트를 저장하지 못하면 하나도 저장하지 않습니다', () => {
      const room = newRoom();
      store.rooms.create(room);
      const broken = { ...message('깨짐'), id: 'not-a-uuid' };
      expect(() =>
        store.rooms.append(room.id, [message('1'), broken], { status: 'running', updatedAt: 9 }),
      ).toThrow(/uuid/i);
      expect(store.rooms.eventsAfter(room.id, 0, 10)).toEqual([]);
      expect(store.rooms.list()).toMatchObject([{ lastSeq: 0, status: 'idle', updatedAt: 1 }]);
    });

    it('없는 방에는 이벤트를 저장하지 않습니다', () => {
      expect(() =>
        store.rooms.append(randomUUID(), [message('1')], { status: 'idle', updatedAt: 1 }),
      ).toThrow(AppErrorException);
    });

    it('폴더를 추가한 순서대로 돌려주고, 바꿔도 순서를 지킵니다', () => {
      const [a, b] = [newWorkspace({ createdAt: 1 }), newWorkspace({ createdAt: 2 })];
      store.workspaces.save(a);
      store.workspaces.save(b);
      store.workspaces.save({ ...a, name: '바꾼 이름', permissionMode: 'read_only' });
      expect(store.workspaces.list()).toEqual([
        { ...a, name: '바꾼 이름', permissionMode: 'read_only' },
        b,
      ]);
    });

    it('폴더를 해제해도 방은 남고 폴더 연결만 풀립니다', () => {
      const workspace = newWorkspace();
      store.workspaces.save(workspace);
      const room = newRoom({ workspaceId: workspace.id });
      store.rooms.create(room);
      store.workspaces.delete(workspace.id);
      expect(store.workspaces.list()).toEqual([]);
      expect(store.rooms.list()).toHaveLength(1);
      expect(store.rooms.list()[0]).not.toHaveProperty('workspaceId');
    });

    it('기기의 공개 키를 그대로 돌려줍니다', () => {
      const device = {
        id: randomUUID(),
        name: '내 폰',
        linkPublicKey: Uint8Array.of(0, 1, 255),
        signingPublicKey: Uint8Array.of(9, 8),
        pairedAt: 3,
      };
      store.devices.save(device);
      expect(store.devices.get(device.id)).toEqual(device);
      expect(store.devices.list()).toEqual([device]);
      const changed = {
        ...device,
        lastSeenAt: 5,
        revokedAt: 6,
        notifications: {
          attention: true,
          done: false,
          failed: true,
          quietHours: { start: 1320, end: 420, timeZone: 'Asia/Seoul' },
          mutedRoomIds: [randomUUID()],
        },
      };
      store.devices.save(changed);
      expect(store.devices.list()).toEqual([changed]);
      store.devices.delete(device.id);
      expect(store.devices.get(device.id)).toBeUndefined();
    });

    it('요청이나 실행의 ID로 방을 찾습니다', () => {
      const rooms = [newRoom(), newRoom()];
      for (const room of rooms) store.rooms.create(room);
      const [requestId, runId] = [randomUUID(), randomUUID()];
      const [first, second] = rooms;
      if (!first || !second) throw new Error('방이 없습니다.');
      const step = { type: 'request.resolved', outcome: 'expired', requestId } as const;
      store.rooms.append(first.id, [{ ...step, id: randomUUID(), ts: 1 }], {});
      const finished = {
        type: 'run.finished',
        status: 'done',
        durationMs: 1,
        stepCount: 0,
      } as const;
      store.rooms.append(second.id, [{ ...finished, runId, id: randomUUID(), ts: 1 }], {});
      expect(store.rooms.findByRef(requestId)).toBe(first.id);
      expect(store.rooms.findByRef(runId)).toBe(second.id);
      expect(store.rooms.findByRef(randomUUID())).toBeUndefined();
    });

    it('방을 지우면 그 방의 기록만 사라집니다', () => {
      const [a, b] = [newRoom(), newRoom()];
      for (const { id } of [a, b]) {
        store.rooms.create(id === a.id ? a : b);
        store.rooms.append(id, [message('회의록')], {});
      }
      store.rooms.delete(a.id);
      store.rooms.delete(a.id);
      expect(store.rooms.get(a.id)).toBeUndefined();
      expect(store.rooms.eventsAfter(a.id, 0, 10)).toEqual([]);
      expect(store.rooms.list()).toMatchObject([{ id: b.id, lastSeq: 1 }]);
      expect(store.rooms.search('회의', 10)).toMatchObject([{ roomId: b.id }]);
    });

    it('다른 방에도 나오는 파일은 그 방만의 파일로 보지 않습니다', () => {
      const [a, b] = [newRoom(), newRoom()];
      store.rooms.create(a);
      store.rooms.create(b);
      const [sent, shown, captured, shared] = [
        randomUUID(),
        randomUUID(),
        randomUUID(),
        randomUUID(),
      ];
      const base = { id: randomUUID(), ts: 1, runId: randomUUID() };
      const card = { kind: 'files', version: 1, fallbackText: '파일' } as const;
      store.rooms.append(
        a.id,
        [
          userMessage('', 1, [newFile(sent), newFile(shared)]),
          userMessage('', 1, [newFile(sent)]),
          { ...base, type: 'card.presented', card: { ...card, files: [newFile(shown)] } },
          { ...base, type: 'image.captured', blobId: captured, alt: '' },
        ],
        {},
      );
      store.rooms.append(b.id, [userMessage('', 1, [newFile(shared)])], {});
      expect(store.rooms.ownBlobs(a.id).toSorted()).toEqual([sent, shown, captured].toSorted());
      expect(store.rooms.ownBlobs(b.id)).toEqual([]);
      store.rooms.delete(a.id);
      expect(store.rooms.ownBlobs(b.id)).toEqual([shared]);
    });

    describe('검색', () => {
      beforeEach(() => {
        const [a, b] = [newRoom(), newRoom()];
        store.rooms.create(a);
        store.rooms.create(b);
        store.rooms.append(
          a.id,
          [
            userMessage('내일 회의록을 정리해 줘', 1),
            { ...message('**회의**는 3시, 장소는 Seoul입니다.'), ts: 2 },
            { type: 'message.received', messageId: randomUUID(), id: randomUUID(), ts: 3 },
          ],
          {},
        );
        store.rooms.append(
          b.id,
          [userMessage('이거 봐 줘', 4, [newFile(randomUUID(), '여행 계획.pdf')])],
          {},
        );
      });

      it.each([
        ['두 글자', '회의', [2, 1]],
        ['한 글자', '록', [1]],
        ['낱말의 중간', '의록', [1]],
        ['조사가 붙은 말', '장소', [2]],
        ['떨어진 두 낱말', '정리 내일', [1]],
        ['대소문자', 'sEOUL', [2]],
        ['첨부한 파일의 이름', '계획', [4]],
        ['이어지지 않은 글자', '회록', []],
        ['없는 말', '저녁', []],
        ['기호', '"* OR -', []],
      ])('%s로 찾아 최근 것부터 돌려줍니다', (_, query, expected) => {
        expect(search(store, query)).toEqual(expected);
      });

      it('자모가 분리된 글로도 찾고, 개수를 지킵니다', () => {
        expect(search(store, '회의'.normalize('NFD'))).toEqual([2, 1]);
        expect(search(store, '회의', 1)).toEqual([2]);
      });
    });

    it('예약을 만든 순서대로 돌려주고, 바꾸고, 기록과 함께 지웁니다', () => {
      const first = newSchedule();
      const { nextRunAt: _, ...ended } = newSchedule({
        createdAt: 2,
        workspaceId: randomUUID(),
        roomId: randomUUID(),
        timing: { kind: 'once', date: '2027-01-05', time: 0 },
        enabled: false,
        failures: 3,
        stopped: true,
        missed: 'run_late',
      });
      store.schedules.save(first);
      store.schedules.save(ended);
      expect(store.schedules.claim(newRun(first.id, 1000), 2000)).toBe(true);
      store.schedules.save({ ...first, name: '바꾼 이름', nextRunAt: 3000 });
      expect(store.schedules.list()).toEqual([
        { ...first, name: '바꾼 이름', nextRunAt: 3000 },
        ended,
      ]);
      expect(store.schedules.runs(first.id, 10)).toHaveLength(1);
      store.schedules.delete(first.id);
      expect(store.schedules.get(first.id)).toBeUndefined();
      expect(store.schedules.runs(first.id, 10)).toEqual([]);
      expect(store.schedules.claim(newRun(first.id, 1), 2)).toBe(false);
    });

    it('예약의 같은 회차는 한 번만 기록하고, 그래도 다음 시각으로 넘어갑니다', () => {
      const [a, b] = [newSchedule(), newSchedule()];
      store.schedules.save(a);
      store.schedules.save(b);
      const run = newRun(a.id, 1000);
      expect(store.schedules.claim(run, 2000)).toBe(true);
      expect(store.schedules.claim(newRun(a.id, 1000), 3000)).toBe(false);
      expect(store.schedules.claim(newRun(b.id, 1000), undefined)).toBe(true);
      expect(store.schedules.get(a.id)).toMatchObject({ nextRunAt: 3000 });
      expect(store.schedules.get(b.id)).not.toHaveProperty('nextRunAt');
      expect(store.schedules.runs(a.id, 10)).toEqual([run]);
      expect(store.schedules.openRuns()).toHaveLength(2);

      const roomId = randomUUID();
      store.schedules.updateRun(run.id, { roomId });
      store.schedules.updateRun(run.id, { status: 'failed', message: '실패' });
      expect(store.schedules.runs(a.id, 10)).toEqual([
        { ...run, status: 'failed', message: '실패', roomId },
      ]);
      expect(store.schedules.openRuns()).toMatchObject([{ scheduleId: b.id }]);
    });

    it('실행 기록은 최근 것부터 정해진 수만큼만 남깁니다', () => {
      const schedule = newSchedule();
      store.schedules.save(schedule);
      for (let dueAt = 1; dueAt <= MAX_SCHEDULE_RUNS + 2; dueAt++) {
        store.schedules.claim(newRun(schedule.id, dueAt), undefined);
      }
      const dueTimes = store.schedules.runs(schedule.id, 1000).map(({ dueAt }) => dueAt);
      expect(dueTimes).toHaveLength(MAX_SCHEDULE_RUNS);
      expect([dueTimes[0], dueTimes.at(-1)]).toEqual([MAX_SCHEDULE_RUNS + 2, 3]);
      expect(store.schedules.runs(schedule.id, 1)).toHaveLength(1);
    });

    it('자주 쓰는 지시를 만든 순서대로 돌려주고, 바꿔도 순서를 지킵니다', () => {
      const first = { id: randomUUID(), name: '날씨', text: '{도시} 날씨', connectorIds: [] };
      const second = { ...first, id: randomUUID(), workspaceId: randomUUID(), name: '요약' };
      store.templates.save(first);
      store.templates.save(second);
      store.templates.save({ ...first, name: '오늘 날씨', connectorIds: ['gmail'] });
      expect(store.templates.list()).toEqual([
        { ...first, name: '오늘 날씨', connectorIds: ['gmail'] },
        second,
      ]);
      store.templates.delete(first.id);
      expect(store.templates.list()).toEqual([second]);
    });

    it('설정은 기본값에서 시작하고 바꾼 항목만 저장합니다', () => {
      expect(store.settings.get()).toMatchObject({ theme: 'system', relayUrl: null });
      store.settings.update({ theme: 'dark' });
      expect(store.settings.update({ onboardingDone: true })).toMatchObject({
        theme: 'dark',
        onboardingDone: true,
      });
      expect(store.settings.get()).toMatchObject({ theme: 'dark', onboardingDone: true });
    });
  });
}
