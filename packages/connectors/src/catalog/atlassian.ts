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
  category: '업무',
  description: 'Jira의 이슈와 Confluence의 문서를 찾고 고칩니다.',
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
    read: ['이슈와 문서 찾기, 읽기'],
    ask: ['이슈 만들기, 고치기, 상태 바꾸기', '문서 만들기와 고치기', '댓글 쓰기', '그 밖의 작업'],
  },
  tools: {
    ...read('계정을 보는 중', 'atlassianUserInfo', 'getAccessibleAtlassianResources'),
    ...read('쓸 수 있는 작업을 찾는 중', 'discover'),
    ...read('이슈를 보는 중', 'getJiraIssue', 'searchJiraIssuesUsingJql', 'listJiraIssueComments'),
    ...read('문서를 보는 중', 'getConfluenceContent', 'searchConfluence'),
    ...change('이슈 만들기', 'createJiraIssue'),
    ...change('이슈 고치기', 'editJiraIssue'),
    ...change('이슈 상태 바꾸기', 'transitionJiraIssue'),
    ...change('문서 만들기', 'createConfluenceContent'),
    ...change('문서 고치기', 'updateConfluenceContent'),
    ...send('이슈에 댓글 쓰기나 고치기', 'addOrEditJiraIssueComment'),
    // 실제로 할 작업의 이름이 입력에 있는 도구입니다.
    ...special('다른 조회 실행', 'executeRead', { risk: 'unknown', refuse }),
    ...special('다른 변경 실행', 'executeWrite', { risk: 'change', refuse }),
    ...special('다른 삭제 실행', 'executeDestructive', { risk: 'delete', refuse }),
  },
  fields: {
    cloudId: '사이트',
    issueIdOrKey: '이슈',
    projectKey: '프로젝트',
    summary: '제목',
    description: '설명',
    body: '내용',
  },
  bodyFields: ['description', 'body'],
  help: directHelp('Atlassian'),
  source: {
    url: 'https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/',
    checkedAt: '2026-12-29',
  },
};
