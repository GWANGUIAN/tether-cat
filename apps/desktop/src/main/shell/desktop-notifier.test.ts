import { randomUUID } from 'node:crypto';
import { createMemoryStore } from '@tethercat/core/testing';
import { roomEventSchema } from '@tethercat/protocol';
import { expect, it } from 'vitest';
import { DesktopNotifier } from './desktop-notifier.js';
import type { DesktopNotification } from './desktop-shell.js';

const runId = '6f1c1a52-0000-4000-8000-000000000001';
const room = '6f1c1a52-0000-4000-8000-000000000003';
const requestId = '6f1c1a52-0000-4000-8000-000000000002';

function start({ enabled = true, focused = false } = {}) {
  const shown: DesktopNotification[] = [];
  const notifier = new DesktopNotifier({
    shell: {
      isWindowFocused: () => focused,
      notify: (notification) => {
        shown.push(notification);
        return () => void shown.splice(shown.indexOf(notification), 1);
      },
    },
    settings: { get: () => ({ ...createMemoryStore().settings.get(), notifications: enabled }) },
  });
  const emit = (content: object, roomId: string = room) =>
    notifier.onEvent(
      roomEventSchema.parse({ id: randomUUID(), seq: 1, ts: 1, ...content, roomId }),
    );
  return { notifier, shown, emit };
}

const finished = (status: 'done' | 'failed' | 'interrupted') => ({
  type: 'run.finished',
  runId,
  status,
  durationMs: 1,
  stepCount: 1,
});
const question = {
  type: 'question.requested',
  runId,
  requestId,
  questions: [{ id: 'q', text: '비밀 질문', options: [], multiSelect: false, allowText: true }],
};

it('확인할 일과 끝난 작업을 내용 없이 알리고, 누르면 그 방을 엽니다', () => {
  const { shown, emit } = start();
  emit(question);
  expect(shown).toMatchObject([{ title: '확인이 필요해요', opens: { roomId: room } }]);
  expect(JSON.stringify(shown)).not.toContain('비밀');
  // 방마다 마지막 것만 남습니다.
  emit(finished('done'));
  emit(finished('failed'), randomUUID());
  expect(shown.map(({ title }) => title)).toEqual(['작업을 마쳤어요', '작업하지 못했어요']);
});

it('답했거나 앱을 끝내면 알림을 치웁니다', () => {
  const { notifier, shown, emit } = start();
  emit(question);
  emit({ type: 'request.resolved', runId, requestId, outcome: 'answered' });
  expect(shown).toEqual([]);
  emit(question);
  notifier.stop();
  expect(shown).toEqual([]);
});

it('창을 보고 있거나, 알림을 껐거나, 직접 멈춘 작업은 알리지 않습니다', () => {
  for (const app of [start({ focused: true }), start({ enabled: false })]) {
    app.emit(question);
    app.emit(finished('done'));
    expect(app.shown).toEqual([]);
  }
  const { shown, emit } = start();
  emit(finished('interrupted'));
  expect(shown).toEqual([]);
});
