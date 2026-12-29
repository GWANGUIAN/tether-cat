// 공개한 저장소의 보호 설정을 확인합니다. --apply를 주면 먼저 적용합니다. 여러 번 실행해도 됩니다.
// 저장소를 공개로 바꾸거나 비밀 값을 옮기지는 않습니다. gh에 로그인한 저장소 주인이 실행합니다.
import { spawnSync } from 'node:child_process';

const repo = 'GWANGUIAN/tether-cat';
const apply = process.argv.includes('--apply');
const deploySecrets = [
  'ANDROID_KEYSTORE_BASE64',
  'ANDROID_SIGNING_PROPERTIES',
  'CLOUDFLARE_API_TOKEN',
  'GOOGLE_SERVICES_JSON',
  'UPDATE_SIGNING_KEY',
];
const deployRefs = [
  { name: 'main', type: 'branch' },
  { name: 'v*', type: 'tag' },
];

/** 실패하면 멈춥니다. `missing`을 주면 404일 때 그 값을 돌려줍니다. */
function api(path, { method = 'GET', body, missing } = {}) {
  const result = spawnSync('gh', ['api', '-X', method, path, ...(body ? ['--input', '-'] : [])], {
    input: body && JSON.stringify(body),
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    if (missing !== undefined && result.stderr.includes('HTTP 404')) return missing;
    console.error(`${method} ${path || '저장소'}: ${result.stderr.trim()}`);
    process.exit(1);
  }
  return result.stdout.trim() ? JSON.parse(result.stdout) : true;
}
const at = (path) => `repos/${repo}${path}`;

const rulesets = [
  {
    name: 'main',
    target: 'branch',
    enforcement: 'active',
    bypass_actors: [],
    conditions: { ref_name: { include: ['refs/heads/main'], exclude: [] } },
    rules: [
      { type: 'deletion' },
      { type: 'non_fast_forward' },
      {
        type: 'pull_request',
        parameters: {
          required_approving_review_count: 0,
          dismiss_stale_reviews_on_push: false,
          require_code_owner_review: false,
          require_last_push_approval: false,
          required_review_thread_resolution: false,
        },
      },
      {
        type: 'required_status_checks',
        parameters: {
          strict_required_status_checks_policy: false,
          // 15368은 GitHub Actions입니다. 다른 앱이 같은 이름으로 통과를 알려도 받지 않습니다.
          required_status_checks: [{ context: 'check', integration_id: 15368 }],
        },
      },
    ],
  },
  {
    name: 'release-tags',
    target: 'tag',
    enforcement: 'active',
    bypass_actors: [],
    conditions: { ref_name: { include: ['refs/tags/v*'], exclude: [] } },
    rules: [{ type: 'deletion' }, { type: 'non_fast_forward' }, { type: 'update' }],
  },
];

const repository = api(at(''));
if (repository.private) {
  console.error('아직 비공개 저장소입니다. 공개로 바꾼 뒤 실행하세요.');
  process.exit(1);
}
const owner = repository.owner.id;

if (apply) {
  // 외부 PR은 누가 보냈든 승인해야 실행합니다.
  api(at('/actions/permissions/fork-pr-contributor-approval'), {
    method: 'PUT',
    body: { approval_policy: 'all_external_contributors' },
  });
  for (const [name, reviewers] of [
    ['deploy', null],
    ['production', [{ type: 'User', id: owner }]],
  ]) {
    api(at(`/environments/${name}`), {
      method: 'PUT',
      body: {
        reviewers,
        deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
      },
    });
    const policies = at(`/environments/${name}/deployment-branch-policies`);
    const existing = api(policies).branch_policies;
    for (const ref of deployRefs) {
      if (!existing.some((it) => it.name === ref.name && it.type === ref.type)) {
        api(policies, { method: 'POST', body: ref });
      }
    }
  }
  const existing = api(at('/rulesets'));
  for (const ruleset of rulesets) {
    const id = existing.find((it) => it.name === ruleset.name)?.id;
    if (id) api(at(`/rulesets/${id}`), { method: 'PUT', body: ruleset });
    else api(at('/rulesets'), { method: 'POST', body: ruleset });
  }
  api(at(''), {
    method: 'PATCH',
    body: {
      security_and_analysis: {
        secret_scanning: { status: 'enabled' },
        secret_scanning_push_protection: { status: 'enabled' },
      },
    },
  });
  api(at('/vulnerability-alerts'), { method: 'PUT' });
  api(at('/private-vulnerability-reporting'), { method: 'PUT' });
}

const results = [];
const expect = (label, ok) => results.push([label, ok]);

expect(
  '외부 PR은 모두 승인한 뒤 실행',
  api(at('/actions/permissions/fork-pr-contributor-approval')).approval_policy ===
    'all_external_contributors',
);
const workflow = api(at('/actions/permissions/workflow'));
expect('워크플로의 기본 권한은 읽기', workflow.default_workflow_permissions === 'read');
for (const name of ['deploy', 'production']) {
  const environment = api(at(`/environments/${name}`), { missing: null });
  const policies = environment?.deployment_branch_policy?.custom_branch_policies
    ? api(at(`/environments/${name}/deployment-branch-policies`)).branch_policies
    : [];
  expect(
    `${name} 환경은 main과 v* 태그에서만 사용`,
    policies.length === deployRefs.length &&
      deployRefs.every((ref) =>
        policies.some((it) => it.name === ref.name && it.type === ref.type),
      ),
  );
  if (name === 'production') {
    const reviewers = environment?.protection_rules?.flatMap((rule) => rule.reviewers ?? []) ?? [];
    expect(
      'production은 저장소 주인이 승인',
      reviewers.length === 1 && reviewers[0].reviewer.id === owner,
    );
  }
}
const names = (path) => api(at(path), { missing: { secrets: [] } }).secrets.map((it) => it.name);
const inDeploy = names('/environments/deploy/secrets');
expect(
  '배포용 비밀 값이 deploy 환경에 있음',
  deploySecrets.every((name) => inDeploy.includes(name)),
);
expect('저장소 전체에 열린 비밀 값이 없음', names('/actions/secrets').length === 0);

const saved = api(at('/rulesets')).map((it) => api(at(`/rulesets/${it.id}`)));
for (const wanted of rulesets) {
  const found = saved.find((it) => it.name === wanted.name);
  const types = found?.rules.map((rule) => rule.type) ?? [];
  const checks = found?.rules.find((rule) => rule.type === 'required_status_checks');
  expect(
    wanted.target === 'branch' ? 'main은 PR과 검사 통과가 필요' : 'v* 태그는 옮기거나 지울 수 없음',
    found?.enforcement === 'active' &&
      found.bypass_actors?.length === 0 &&
      found.conditions.ref_name.include.join() === wanted.conditions.ref_name.include.join() &&
      wanted.rules.every((rule) => types.includes(rule.type)) &&
      (wanted.target === 'tag' ||
        checks?.parameters.required_status_checks.some((it) => it.context === 'check')),
  );
}
const security = api(at('')).security_and_analysis ?? {};
expect('비밀 값 검색', security.secret_scanning?.status === 'enabled');
expect('비밀 값 푸시 차단', security.secret_scanning_push_protection?.status === 'enabled');
expect('의존성 경고', api(at('/vulnerability-alerts'), { missing: false }) !== false);
expect(
  '비공개 취약점 신고',
  api(at('/private-vulnerability-reporting'), { missing: {} }).enabled === true,
);
expect('GitHub Release 없음', api(at('/releases')).length === 0);
expect('Actions 결과물 없음', api(at('/actions/artifacts')).total_count === 0);

for (const [label, ok] of results) console.log(`${ok ? '통과' : '실패'}  ${label}`);
if (results.some(([, ok]) => !ok)) process.exit(1);
