import { describe, expect, it } from 'vitest';
import { inspectCall } from '../policy/inspect-call.js';
import { catalog } from './index.js';
import { gmail } from './gmail.js';
import { googleCalendar } from './google-calendar.js';
import { googleDrive } from './google-drive.js';

const risk = (tool: string, input: object = {}) => inspectCall(gmail, tool, input).risk;
const inspectDrive = (tool: string, input: object) => inspectCall(googleDrive, tool, input);
const refusal = (tool: string, input: object) => inspectCall(gmail, tool, input).refusal;
const eventRisk = (input: object) => inspectCall(googleCalendar, 'create_event', input).risk;

describe('연동 목록', () => {
  it('이름이 겹치지 않고 저장소와 도구 이름에 쓸 수 있다', () => {
    const ids = catalog.map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z][a-z0-9-]{1,30}$/);
      expect(id).not.toMatch(/^(client|custom)-|^(connectors|tethercat)$/);
    }
  });

  it('승인을 받는 도구에는 제목이 있다', () => {
    const untitled = catalog.flatMap(({ tools }) =>
      Object.entries(tools)
        .filter(([, rule]) => rule.risk !== 'none' && !rule.title)
        .map(([name]) => name),
    );
    expect(untitled).toEqual([]);
  });
});

describe('Gmail', () => {
  it('조회는 자동, 발송과 삭제는 승인 대상이다', () => {
    expect(risk('search_threads')).toBe('none');
    expect(risk('create_draft')).toBe('change');
    expect(risk('send_message')).toBe('send');
    expect(risk('trash_thread')).toBe('delete');
    expect(risk('future_tool')).toBe('unknown');
  });

  it('라벨로 휴지통에 넣는 것은 삭제로 본다', () => {
    expect(risk('label_message', { labelIds: ['STARRED'] })).toBe('change');
    expect(risk('label_message', { labelIds: ['TRASH'] })).toBe('delete');
  });

  it('승인 화면에 내용이 다 보이지 않는 발송은 막는다', () => {
    expect(refusal('send_message', { to: ['a@b.c'], body: 'x', draftId: 'd1' })).toBeDefined();
    expect(refusal('send_message', { to: ['a@b.c'], body: 'x', draft_id: 'd1' })).toBeDefined();
    expect(refusal('send_message', { to: ['a@b.c'], body: 'x' })).toBeUndefined();
    expect(refusal('reply', { messageId: 'm', body: 'x' })).toBeDefined();
    expect(refusal('reply', { messageId: 'm', to: ['a@b.c'], replyAll: true })).toBeDefined();
    expect(refusal('reply', { messageId: 'm', to: ['a@b.c'] })).toBeUndefined();
  });

  it('보낼 내용을 모두 보여 주고 첨부는 이름과 크기로 보여 준다', () => {
    const { title, preview } = inspectCall(gmail, 'send_message', {
      to: ['a@b.c', 'd@e.f'],
      subject: '안녕',
      body: '본문',
      attachments: [{ filename: 'a.txt', content: 'aGVsbG8=', mimeType: 'text/plain' }],
      surprise: { hidden: true },
    });
    expect(title).toBe('Gmail: 메일 보내기');
    expect(preview()).toEqual({
      facts: [
        { label: '받는 사람', value: 'a@b.c, d@e.f' },
        { label: '제목', value: '안녕' },
        { label: '첨부', value: 'a.txt (1KB)' },
        { label: 'surprise', value: '{"hidden":true}' },
      ],
      body: '본문',
    });
  });
});

it('참석자가 있는 일정은 발송으로 본다', () => {
  expect(eventRisk({ summary: '점심' })).toBe('change');
  expect(eventRisk({ summary: '점심', attendees: [{ email: 'a@b.c' }] })).toBe('send');
});

it('드라이브의 공유 설정을 바꾸는 것은 게시로 보고, 공개 링크는 알아볼 수 있게 보여 준다', () => {
  expect(inspectDrive('update_file', { fileId: 'f', title: '새 이름' }).risk).toBe('change');
  expect(inspectDrive('update_file', { fileId: 'f', writersCanShare: true }).risk).toBe('publish');
  const input = { fileId: 'f', role: 'reader', permissionId: 'anyoneWithLink' };
  expect(inspectDrive('share_file', input).preview().facts).toContainEqual({
    label: '공유 대상',
    value: '링크가 있는 모든 사람',
  });
});

it('드라이브에 올리는 파일은 크기로, 댓글의 글은 그대로 보여 준다', () => {
  const base64Content = Buffer.alloc(2048).toString('base64');
  expect(inspectDrive('create_file', { base64Content }).preview().facts).toEqual([
    { label: '올릴 파일의 크기', value: '2KB' },
  ]);
  expect(inspectDrive('add_comment_reply', { content: '확인했습니다' }).preview().facts).toEqual([
    { label: '내용', value: '확인했습니다' },
  ]);
});
