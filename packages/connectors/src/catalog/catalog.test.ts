import { describe, expect, it } from 'vitest';
import { inspectCall } from '../policy/inspect-call.js';
import { atlassian } from './atlassian.js';
import { cloudflare } from './cloudflare.js';
import { figma } from './figma.js';
import { github } from './github.js';
import { catalog } from './index.js';
import { stripe } from './stripe.js';
import { supabase } from './supabase.js';
import { gmail } from './gmail.js';
import { googleCalendar } from './google-calendar.js';
import { googleDrive } from './google-drive.js';
import type { CatalogEntry } from './types.js';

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

  it('15개 이상이고 모두 공식 문서 주소와 확인한 날짜가 있다', () => {
    expect(catalog.length).toBeGreaterThanOrEqual(15);
    for (const { source } of catalog) {
      expect(source.url).toMatch(/^https:\/\//);
      expect(source.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('켜 둔 도구와 꺼 둔 도구가 겹치지 않는다', () => {
    const both = catalog.flatMap(({ tools, off = [] }) =>
      off === 'unlisted' ? [] : off.filter((name) => Object.hasOwn(tools, name)),
    );
    expect(both).toEqual([]);
  });

  it('이름이 바꾸거나 지우는 일을 뜻하는 도구는 승인 없이 실행하지 않는다', () => {
    const writes =
      /(^|[-_])(create|update|delete|send|write|merge|push|publish|pay|transfer)([-_]|$)/;
    const silent = catalog.flatMap(({ id, tools }) =>
      Object.entries(tools)
        .filter(([name, rule]) => rule.risk === 'none' && writes.test(name))
        .map(([name]) => `${id}/${name}`),
    );
    // 자동화 만드는 방법, 만들기 작업의 상태, 규칙 글을 돌려줄 뿐 아무것도 바꾸지 않습니다.
    expect(silent).toEqual([
      'airtable/get_create_automation_instructions',
      'figma/create_design_system_rules',
      'canva/get-create-design-async-job',
    ]);
  });
});

const refused = (rules: CatalogEntry, tool: string, input: object = {}) =>
  inspectCall(rules, tool, input).refusal !== undefined;
const execute = (code: string) => inspectCall(cloudflare, 'execute', { code });
const riskOf = (rules: CatalogEntry, tool: string, input: object) =>
  inspectCall(rules, tool, input).risk;

describe('계정과 결제에 영향을 주는 도구', () => {
  it('Stripe는 조회만 하고 돈이 움직이는 도구는 막는다', () => {
    expect(Object.values(stripe.tools).every((rule) => rule.risk === 'none')).toBe(true);
    for (const tool of ['stripe_api_write', 'send_money', 'transfer_money', 'future_tool']) {
      expect(refused(stripe, tool)).toBe(true);
    }
    expect(refused(stripe, 'stripe_api_read')).toBe(false);
  });

  it('저장소 삭제, 유료 작업, 키를 보는 도구를 막는다', () => {
    expect(refused(github, 'delete_repository')).toBe(true);
    expect(refused(github, 'assign_copilot_to_issue')).toBe(true);
    expect(refused(supabase, 'create_project')).toBe(true);
    expect(refused(supabase, 'get_publishable_keys')).toBe(true);
  });

  it('Cloudflare의 코드는 모두 승인을 받고 결제와 토큰을 다루면 막는다', () => {
    expect(execute('cloudflare.request({ path: "/zones" })')).toMatchObject({ risk: 'change' });
    expect(execute('cloudflare.request({ method: "DELETE", path: "/x" })').risk).toBe('delete');
    expect(execute('cloudflare.request({ path: "/user/tokens" })').refusal).toBeDefined();
    expect(execute('1').preview().body).toBe('1');
  });

  it('Atlassian의 권한 작업은 다른 도구를 거쳐도 막는다', () => {
    expect(
      refused(atlassian, 'executeWrite', { toolName: 'addConfluenceContentPermissions' }),
    ).toBe(true);
    for (const toolName of [
      'setConfluenceContentRestrictionState',
      'enableConfluencePublicLink',
      'manageGoalAccess',
      'manageProjectAccess',
      'updateLoomObjectVisibility',
      'updateJiraProject',
      'updateJiraScreen',
      'createConfluenceInfographicForPage',
    ]) {
      expect(refused(atlassian, 'executeWrite', { request: JSON.stringify({ toolName }) })).toBe(
        true,
      );
    }
    expect(refused(atlassian, 'executeWrite', { toolName: 'createJiraIssueLink' })).toBe(false);
  });

  it('Atlassian의 본문에 권한이나 화면 이야기가 있어도 막지 않는다', () => {
    const body = 'Jira workflow와 login screen의 permission 오류, project_access 값 확인';
    expect(refused(atlassian, 'executeWrite', { toolName: 'createConfluenceComment', body })).toBe(
      false,
    );
  });

  it('실행할 SQL을 승인 화면에 보여 줄 수 없는 Supabase 노트북은 실행하지 않는다', () => {
    expect(refused(supabase, 'run_notebook', { project_id: 'p', notebook_id: 'n' })).toBe(true);
  });

  it('크레딧을 쓰는 Figma 도구는 승인 화면에 알린다', () => {
    expect(inspectCall(figma, 'generate_image', {}).title).toContain('크레딧');
  });
});

it('입력에 따라 위험도가 달라지는 도구를 가려낸다', () => {
  expect(riskOf(supabase, 'execute_sql', { query: 'select 1' })).toBe('change');
  expect(riskOf(supabase, 'execute_sql', { query: 'DROP TABLE a' })).toBe('delete');
  expect(riskOf(supabase, 'execute_sql', { query: 'select 1;\nDELETE FROM a' })).toBe('delete');
  expect(riskOf(supabase, 'apply_migration', { query: 'begin;\n\tdrop table a;' })).toBe('delete');
  expect(riskOf(github, 'label_write', { method: 'delete' })).toBe('delete');
  expect(riskOf(github, 'create_repository', { name: 'a' })).toBe('publish');
  expect(riskOf(github, 'create_repository', { name: 'a', private: true })).toBe('change');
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
