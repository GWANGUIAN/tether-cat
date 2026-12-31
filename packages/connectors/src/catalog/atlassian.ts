import { tr } from '@tethercat/protocol';
import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry, ToolInput } from './types.js';

const { read, change, send, special } = rulesFor('Atlassian');

/**
 * 권한, 공개 범위, 프로젝트 설정을 바꾸거나 Rovo 크레딧을 쓰는 작업입니다. 이름은 공식 문서의 것입니다.
 * 어느 입력에 이름이 오는지 문서에 없어 입력 전체를 봅니다. 본문에 적힌 "workflow" 같은 낱말에 걸리지
 * 않도록 제품 이름과 이어진 작업 이름만 찾습니다.
 */
const RESTRICTED =
  /(Jira|Confluence|Loom|Goal|Project)[a-z]*(Permission|PublicLink|Restriction|Visibility|Access|Workflow|Screen|MauiApp|Infographic)|(create|update)JiraProject\b|createConfluenceSpace\b/i;

const refuse = (input: ToolInput) =>
  RESTRICTED.test(JSON.stringify(input))
    ? '권한, 공개 범위, 프로젝트 설정, 크레딧을 쓰는 작업은 이 앱에서 하지 않습니다. 사용자가 직접 해야 합니다.'
    : undefined;

export const atlassian: CatalogEntry = {
  id: 'atlassian',
  name: 'Jira · Confluence',
  category: tr('업무', 'Work'),
  description: tr(
    'Jira의 이슈와 Confluence의 문서를 찾고 고칩니다.',
    'Finds and edits Jira issues and Confluence documents.',
  ),
  methods: directOrClaude('https://mcp.atlassian.com/v2/mcp', {
    returnsToApp: true,
    directory: 'atlassian',
    scopes: [
      'offline_access',
      'read:me',
      'read:account',
      'read:jira:agent-interface',
      'search:jira:agent-interface',
      'write:jira:agent-interface',
      'read:confluence:agent-interface',
      'search:confluence:agent-interface',
      'write:confluence:agent-interface',
    ],
  }),
  abilities: {
    read: [tr('이슈와 문서 찾기, 읽기', 'Find and read issues and documents')],
    ask: [
      tr('이슈 만들기, 고치기, 상태 바꾸기', 'Create and edit issues, and change their status'),
      tr('문서 만들기와 고치기', 'Create and edit documents'),
      tr('댓글 쓰기', 'Write comments'),
      tr('그 밖의 작업', 'Other actions'),
    ],
  },
  tools: {
    ...read(
      tr('계정을 보는 중', 'Looking at the account'),
      'atlassianUserInfo',
      'getAccessibleAtlassianResources',
    ),
    ...read(tr('쓸 수 있는 작업을 찾는 중', 'Looking for available actions'), 'discover'),
    ...read(
      tr('이슈를 보는 중', 'Looking at issues'),
      'getJiraIssue',
      'searchJiraIssuesUsingJql',
      'listJiraIssueComments',
    ),
    ...read(
      tr('문서를 보는 중', 'Looking at documents'),
      'getConfluenceContent',
      'searchConfluence',
    ),
    ...change(tr('이슈 만들기', 'Create an issue'), 'createJiraIssue'),
    ...change(tr('이슈 고치기', 'Edit an issue'), 'editJiraIssue'),
    ...change(tr('이슈 상태 바꾸기', 'Change an issue’s status'), 'transitionJiraIssue'),
    ...change(tr('문서 만들기', 'Create a document'), 'createConfluenceContent'),
    ...change(tr('문서 고치기', 'Edit a document'), 'updateConfluenceContent'),
    ...send(
      tr('이슈에 댓글 쓰기나 고치기', 'Write or edit an issue comment'),
      'addOrEditJiraIssueComment',
    ),
    // 실제로 할 작업의 이름이 입력에 있는 도구입니다.
    ...special(tr('다른 조회 실행', 'Run another lookup'), 'executeRead', {
      risk: 'unknown',
      refuse,
    }),
    ...special(tr('다른 변경 실행', 'Run another change'), 'executeWrite', {
      risk: 'change',
      refuse,
    }),
    ...special(tr('다른 삭제 실행', 'Run another deletion'), 'executeDestructive', {
      risk: 'delete',
      refuse,
    }),
  },
  fields: {
    cloudId: tr('사이트', 'Site'),
    issueIdOrKey: tr('이슈', 'Issue'),
    projectKey: tr('프로젝트', 'Project'),
    summary: tr('제목', 'Title'),
    description: tr('설명', 'Description'),
    body: tr('내용', 'Content'),
  },
  bodyFields: ['description', 'body'],
  help: directHelp('Atlassian'),
  source: {
    url: 'https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/',
    checkedAt: '2026-12-29',
  },
};
