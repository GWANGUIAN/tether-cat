import { deleteOr, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';
import { t } from '../messages/index.js';

const { read, change, send, remove, publish, special } = rulesFor('GitHub');

export const github: CatalogEntry = {
  id: 'github',
  name: 'GitHub',
  category: t('github.development'),
  description: t('github.views-and-edits-repositories-issues'),
  recommended: true,
  methods: [
    {
      kind: 'remote-mcp',
      url: 'https://api.githubcopilot.com/mcp/',
      // 알림과 Actions는 기본 묶음에 없습니다. 이 값을 보내면 기본 묶음도 직접 적어야 합니다.
      headers: {
        'X-MCP-Toolsets': 'context,repos,issues,pull_requests,users,actions,notifications',
      },
      device: {
        issuer: 'https://github.com/login/oauth',
        clientId: 'Ov23liLDYt9rWqpNCBYp',
        // `offline_access`가 있어야 만료되는 토큰과 갱신 토큰을 받습니다.
        scopes: ['offline_access', 'repo', 'read:org', 'read:user', 'notifications'],
      },
    },
  ],
  abilities: {
    read: [
      t('github.find-and-read-repositories-code'),
      t('github.view-issues-and-pull-requests'),
      t('github.view-notifications-and-actions-results'),
    ],
    ask: [
      t('github.create-edit-and-merge-issues'),
      t('github.write-comments-and-reviews'),
      t('github.change-files-and-branches'),
      t('github.delete-files'),
    ],
  },
  tools: {
    ...read(t('github.looking-at-your-profile'), 'get_me', 'get_teams', 'get_team_members'),
    ...read(
      t('github.looking-at-repositories'),
      'search_repositories',
      'get_file_contents',
      'get_file_blame',
      'get_repository_tree',
      'search_code',
      'search_commits',
      'get_commit',
      'list_commits',
      'list_branches',
      'list_tags',
      'get_tag',
      'list_releases',
      'get_latest_release',
      'get_release_by_tag',
      'list_repository_collaborators',
      'list_starred_repositories',
    ),
    ...read(
      t('github.looking-at-issues'),
      'issue_read',
      'list_issues',
      'search_issues',
      'list_issue_types',
      'list_issue_fields',
      'get_label',
      'list_label',
    ),
    ...read(
      t('github.looking-at-pull-requests'),
      'pull_request_read',
      'list_pull_requests',
      'search_pull_requests',
    ),
    ...read(t('github.looking-at-actions'), 'actions_get', 'actions_list', 'get_job_logs'),
    ...read(t('github.looking-at-notifications'), 'list_notifications', 'get_notification_details'),
    ...read(t('github.looking-for-people-and-organizations'), 'search_users', 'search_orgs'),
    ...read(
      t('github.looking-at-discussions-and-projects'),
      'list_discussions',
      'get_discussion',
      'get_discussion_comments',
      'list_discussion_categories',
      'projects_get',
      'projects_list',
    ),
    ...change(t('github.create-or-edit-issue'), 'issue_write', 'update_issue_status'),
    ...special(t('github.change-sub-issues'), 'sub_issue_write', {
      risk: deleteOr('change'),
    }),
    ...special(t('github.change-labels'), 'label_write', { risk: deleteOr('change') }),
    ...special(t('github.change-project'), 'projects_write', {
      risk: deleteOr('change'),
    }),
    ...send(t('github.comment-on-issue-or-pull'), 'add_issue_comment', 'update_issue_comment'),
    ...send(t('github.reply-to-pull-request-comment'), 'add_reply_to_pull_request_comment'),
    ...send(t('github.add-comment-to-review'), 'add_comment_to_pending_review'),
    ...special(t('github.write-pull-request-review'), 'pull_request_review_write', {
      risk: deleteOr('send'),
    }),
    ...special(t('github.comment-on-discussion'), 'discussion_comment_write', {
      risk: deleteOr('send'),
    }),
    ...publish(t('github.create-pull-request'), 'create_pull_request'),
    ...change(t('github.edit-pull-request'), 'update_pull_request', 'update_pull_request_branch'),
    ...publish(t('github.merge-pull-request'), 'merge_pull_request'),
    ...change(t('github.create-branch'), 'create_branch'),
    ...change(t('github.change-file-and-commit'), 'create_or_update_file', 'push_files'),
    ...remove(t('github.delete-file-and-commit'), 'delete_file'),
    ...special(t('github.create-repository'), 'create_repository', {
      risk: (input) => (input.private === true ? 'change' : 'publish'),
    }),
    ...publish(t('github.fork-repository'), 'fork_repository'),
    ...special(t('github.create-gist'), 'create_gist', {
      risk: (input) => (input.public === true ? 'publish' : 'change'),
    }),
    ...change(t('github.edit-gist'), 'update_gist'),
    // 실행 기록을 지우는 일도 이 도구로 합니다.
    ...special(t('github.run-or-stop-actions'), 'actions_run_trigger', {
      risk: deleteOr('change'),
    }),
    ...change(
      t('github.change-notification-read-status'),
      'dismiss_notification',
      'mark_all_notifications_read',
    ),
    ...change(t('github.change-star'), 'star_repository', 'unstar_repository'),
  },
  off: [
    'delete_repository',
    'create_repository_ruleset',
    'custom_properties_write',
    // 유료 사용량을 쓰고, 맡긴 일은 여기에서 승인받을 수 없습니다.
    'assign_copilot_to_issue',
    'assign_copilot_to_issue_with_intent',
    'create_pull_request_with_copilot',
    'request_copilot_review',
    // 노출된 비밀 키가 에이전트에게 보입니다.
    'get_secret_scanning_alert',
    'list_secret_scanning_alerts',
    'update_secret_scanning_alert',
  ],
  fields: {
    owner: t('github.owner'),
    repo: t('github.repository'),
    title: t('github.title'),
    body: t('github.content'),
    issue_number: t('github.issue-number'),
    pullNumber: t('github.pull-request-number'),
    branch: t('github.branch'),
    path: t('github.file'),
    message: t('github.commit-message'),
    content: t('github.file-content'),
    files: t('github.files'),
    private: t('github.private'),
    method: t('github.action'),
  },
  bodyFields: ['body', 'content', 'files'],
  help: [
    t('github.click-connect-to-get-code'),
    t('github.only-enter-codes-from-connection'),
    t('github.after-disconnecting-also-remove-tether'),
    t('github.repositories-owned-by-company-organization'),
  ],
  source: { url: 'https://github.com/github/github-mcp-server', checkedAt: '2026-12-31' },
  verifiedAt: '2026-12-31',
};
