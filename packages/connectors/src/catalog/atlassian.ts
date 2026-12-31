import { directHelp, directOrClaude, rulesFor } from './tool-rules.js';
import type { CatalogEntry, ToolInput } from './types.js';
import { t } from '../messages/index.js';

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
  category: t('atlassian.work'),
  description: t('atlassian.finds-and-edits-jira-issues'),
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
    read: [t('atlassian.find-and-read-issues')],
    ask: [
      t('atlassian.create-and-edit-issues'),
      t('atlassian.create-and-edit-documents'),
      t('atlassian.write-comments'),
      t('atlassian.other-actions'),
    ],
  },
  tools: {
    ...read(
      t('atlassian.looking-at-account'),
      'atlassianUserInfo',
      'getAccessibleAtlassianResources',
    ),
    ...read(t('atlassian.looking-for-available-actions'), 'discover'),
    ...read(
      t('atlassian.looking-at-issues'),
      'getJiraIssue',
      'searchJiraIssuesUsingJql',
      'listJiraIssueComments',
    ),
    ...read(t('atlassian.looking-at-documents'), 'getConfluenceContent', 'searchConfluence'),
    ...change(t('atlassian.create-issue'), 'createJiraIssue'),
    ...change(t('atlassian.edit-issue'), 'editJiraIssue'),
    ...change(t('atlassian.change-issues-status'), 'transitionJiraIssue'),
    ...change(t('atlassian.create-document'), 'createConfluenceContent'),
    ...change(t('atlassian.edit-document'), 'updateConfluenceContent'),
    ...send(t('atlassian.write-or-edit-issue-comment'), 'addOrEditJiraIssueComment'),
    // 실제로 할 작업의 이름이 입력에 있는 도구입니다.
    ...special(t('atlassian.run-another-lookup'), 'executeRead', {
      risk: 'unknown',
      refuse,
    }),
    ...special(t('atlassian.run-another-change'), 'executeWrite', {
      risk: 'change',
      refuse,
    }),
    ...special(t('atlassian.run-another-deletion'), 'executeDestructive', {
      risk: 'delete',
      refuse,
    }),
  },
  fields: {
    cloudId: t('atlassian.site'),
    issueIdOrKey: t('atlassian.issue'),
    projectKey: t('atlassian.project'),
    summary: t('atlassian.title'),
    description: t('atlassian.description'),
    body: t('atlassian.content'),
  },
  bodyFields: ['description', 'body'],
  help: directHelp('Atlassian'),
  source: {
    url: 'https://developer.atlassian.com/cloud/rovo-mcp/guides/supported-tools/',
    checkedAt: '2026-12-29',
  },
};
