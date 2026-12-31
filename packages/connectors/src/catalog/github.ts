import { tr } from '@tethercat/protocol';
import { deleteOr, rulesFor } from './tool-rules.js';
import type { CatalogEntry } from './types.js';

const { read, change, send, remove, publish, special } = rulesFor('GitHub');

export const github: CatalogEntry = {
  id: 'github',
  name: 'GitHub',
  category: tr('개발', 'Development'),
  description: tr(
    '저장소, 이슈, PR을 보고 고칩니다.',
    'Views and edits repositories, issues and pull requests.',
  ),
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
      tr('저장소, 코드, 커밋 찾기와 읽기', 'Find and read repositories, code and commits'),
      tr('이슈와 PR 보기', 'View issues and pull requests'),
      tr('알림과 Actions 결과 보기', 'View notifications and Actions results'),
    ],
    ask: [
      tr('이슈와 PR 만들기, 고치기, 병합', 'Create, edit and merge issues and pull requests'),
      tr('댓글과 리뷰 쓰기', 'Write comments and reviews'),
      tr('파일과 브랜치 바꾸기', 'Change files and branches'),
      tr('파일 지우기', 'Delete files'),
    ],
  },
  tools: {
    ...read(
      tr('내 정보를 보는 중', 'Looking at your profile'),
      'get_me',
      'get_teams',
      'get_team_members',
    ),
    ...read(
      tr('저장소를 보는 중', 'Looking at repositories'),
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
      tr('이슈를 보는 중', 'Looking at issues'),
      'issue_read',
      'list_issues',
      'search_issues',
      'list_issue_types',
      'list_issue_fields',
      'get_label',
      'list_label',
    ),
    ...read(
      tr('PR을 보는 중', 'Looking at pull requests'),
      'pull_request_read',
      'list_pull_requests',
      'search_pull_requests',
    ),
    ...read(
      tr('Actions를 보는 중', 'Looking at Actions'),
      'actions_get',
      'actions_list',
      'get_job_logs',
    ),
    ...read(
      tr('알림을 보는 중', 'Looking at notifications'),
      'list_notifications',
      'get_notification_details',
    ),
    ...read(
      tr('사람과 조직을 찾는 중', 'Looking for people and organizations'),
      'search_users',
      'search_orgs',
    ),
    ...read(
      tr('토론과 프로젝트를 보는 중', 'Looking at discussions and projects'),
      'list_discussions',
      'get_discussion',
      'get_discussion_comments',
      'list_discussion_categories',
      'projects_get',
      'projects_list',
    ),
    ...change(
      tr('이슈 만들기나 고치기', 'Create or edit an issue'),
      'issue_write',
      'update_issue_status',
    ),
    ...special(tr('하위 이슈 바꾸기', 'Change sub-issues'), 'sub_issue_write', {
      risk: deleteOr('change'),
    }),
    ...special(tr('라벨 바꾸기', 'Change labels'), 'label_write', { risk: deleteOr('change') }),
    ...special(tr('프로젝트 바꾸기', 'Change a project'), 'projects_write', {
      risk: deleteOr('change'),
    }),
    ...send(
      tr('이슈나 PR에 댓글 쓰기', 'Comment on an issue or pull request'),
      'add_issue_comment',
      'update_issue_comment',
    ),
    ...send(
      tr('PR 댓글에 답하기', 'Reply to a pull request comment'),
      'add_reply_to_pull_request_comment',
    ),
    ...send(tr('리뷰에 댓글 더하기', 'Add a comment to a review'), 'add_comment_to_pending_review'),
    ...special(tr('PR 리뷰 쓰기', 'Write a pull request review'), 'pull_request_review_write', {
      risk: deleteOr('send'),
    }),
    ...special(tr('토론 댓글 쓰기', 'Comment on a discussion'), 'discussion_comment_write', {
      risk: deleteOr('send'),
    }),
    ...publish(tr('PR 만들기', 'Create a pull request'), 'create_pull_request'),
    ...change(
      tr('PR 고치기', 'Edit a pull request'),
      'update_pull_request',
      'update_pull_request_branch',
    ),
    ...publish(tr('PR 병합하기', 'Merge a pull request'), 'merge_pull_request'),
    ...change(tr('브랜치 만들기', 'Create a branch'), 'create_branch'),
    ...change(
      tr('파일을 바꾸고 커밋하기', 'Change a file and commit'),
      'create_or_update_file',
      'push_files',
    ),
    ...remove(tr('파일을 지우고 커밋하기', 'Delete a file and commit'), 'delete_file'),
    ...special(tr('저장소 만들기', 'Create a repository'), 'create_repository', {
      risk: (input) => (input.private === true ? 'change' : 'publish'),
    }),
    ...publish(tr('저장소 포크하기', 'Fork a repository'), 'fork_repository'),
    ...special(tr('Gist 만들기', 'Create a gist'), 'create_gist', {
      risk: (input) => (input.public === true ? 'publish' : 'change'),
    }),
    ...change(tr('Gist 고치기', 'Edit a gist'), 'update_gist'),
    // 실행 기록을 지우는 일도 이 도구로 합니다.
    ...special(tr('Actions 실행하거나 멈추기', 'Run or stop Actions'), 'actions_run_trigger', {
      risk: deleteOr('change'),
    }),
    ...change(
      tr('알림 읽음 표시 바꾸기', 'Change notification read status'),
      'dismiss_notification',
      'mark_all_notifications_read',
    ),
    ...change(tr('별표 바꾸기', 'Change a star'), 'star_repository', 'unstar_repository'),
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
    owner: tr('소유자', 'Owner'),
    repo: tr('저장소', 'Repository'),
    title: tr('제목', 'Title'),
    body: tr('내용', 'Content'),
    issue_number: tr('이슈 번호', 'Issue number'),
    pullNumber: tr('PR 번호', 'Pull request number'),
    branch: tr('브랜치', 'Branch'),
    path: tr('파일', 'File'),
    message: tr('커밋 메시지', 'Commit message'),
    content: tr('파일 내용', 'File content'),
    files: tr('파일', 'Files'),
    private: tr('비공개', 'Private'),
    method: tr('할 일', 'Action'),
  },
  bodyFields: ['body', 'content', 'files'],
  help: [
    tr(
      '연결을 누르면 코드가 나옵니다. GitHub를 열어 코드를 넣고 허용합니다.',
      'Click Connect to get a code. Open GitHub, enter the code and allow access.',
    ),
    tr(
      '내가 시작한 연결의 코드만 넣으세요. 다른 사람이 보낸 코드를 넣으면 내 저장소를 볼 수 있게 됩니다.',
      'Only enter codes from a connection you started. A code sent by someone else could give them access to your repositories.',
    ),
    tr(
      '해제한 뒤 GitHub의 Settings > Applications > Authorized OAuth Apps에서도 TetherCat을 지우면 권한이 모두 사라집니다.',
      'After disconnecting, also remove TetherCat in GitHub under Settings > Applications > Authorized OAuth Apps to revoke all access.',
    ),
    tr(
      '회사 조직의 저장소는 관리자의 승인이 필요할 수 있습니다.',
      'Repositories owned by a company organization may need an administrator’s approval.',
    ),
  ],
  source: { url: 'https://github.com/github/github-mcp-server', checkedAt: '2026-12-31' },
  verifiedAt: '2026-12-31',
};
