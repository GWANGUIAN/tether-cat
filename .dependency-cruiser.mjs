// 의존 규칙입니다. 이유는 docs/adr/의 0001, 0002, 0004에 있습니다.
// 규칙을 바꾸면 scripts/check-deps-rules.mjs에 위반 예시도 추가합니다.
// 설치하지 않은 모듈은 경로가 아니라 import한 이름 그대로 `to.path`와 비교됩니다.

/** 내부 패키지를 이름으로 import했을 때와 파일 경로로 풀렸을 때를 모두 찾습니다. */
const internal = (names) => `^(@tethercat/|packages/)(${names})(/|$)`;

/** 외부 모듈을 설치 여부와 관계없이 찾습니다. */
const external = (names) => `(^|node_modules/)(${names})(/|$)`;

const anyInternal = '^(@tethercat/|packages/|apps/|e2e/)';

const apps = '^@tethercat/(desktop|mobile|relay|site|storybook)(/|$)';

/** 배포하지 않는 코드입니다. testing 진입점은 테스트에서만 쓰입니다. */
const testCode = [
  '\\.(test|spec|stories)\\.tsx?$',
  '^packages/[^/]+/src/testing/',
  '^apps/[^/]+/test/',
  '^e2e/',
];

/** 플랫폼에 묶인 모듈입니다. Node 내장 모듈은 `dependencyTypes: ['core']`로 따로 찾습니다. */
const platform = external(
  'electron|@electron|@capacitor|@capacitor-community|@aparajita|react-native|cloudflare:workers',
);

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'leaf-packages-have-no-internal-deps',
      comment: 'i18n과 ui는 다른 내부 패키지에 의존하지 않습니다.',
      severity: 'error',
      from: { path: '^packages/(i18n|ui)/' },
      to: { path: anyInternal, pathNot: '^(@tethercat|packages)/$1(/|$)' },
    },
    {
      name: 'protocol-only-uses-i18n',
      comment: 'protocol은 i18n에만 의존합니다.',
      severity: 'error',
      from: { path: '^packages/protocol/' },
      to: { path: anyInternal, pathNot: internal('protocol|i18n') },
    },
    {
      name: 'link-and-core-only-use-protocol',
      comment: 'link와 core는 protocol과 i18n에만 의존합니다.',
      severity: 'error',
      from: { path: '^packages/(link|core)/' },
      to: {
        path: anyInternal,
        pathNot: ['^(@tethercat|packages)/$1(/|$)', internal('protocol|i18n')],
      },
    },
    {
      name: 'client-only-uses-protocol-and-link',
      comment: 'client는 protocol, link, i18n에만 의존합니다.',
      severity: 'error',
      from: { path: '^packages/client/' },
      to: { path: anyInternal, pathNot: internal('client|protocol|link|i18n') },
    },
    {
      name: 'chat-only-uses-protocol-client-and-ui',
      comment: 'chat은 protocol, client, ui, i18n에만 의존합니다. 암호화와 연결(link)은 모릅니다.',
      severity: 'error',
      from: { path: '^packages/chat/' },
      to: { path: anyInternal, pathNot: internal('chat|protocol|client|ui|i18n') },
    },
    {
      name: 'chat-has-no-platform-deps',
      comment: 'chat은 폰과 PC가 함께 씁니다. 플랫폼 기능은 앱이 ChatActions로 넘깁니다.',
      severity: 'error',
      from: { path: '^packages/chat/' },
      to: { path: platform },
    },
    {
      name: 'chat-has-no-node-builtins',
      comment: 'chat은 화면 코드라 Node 내장 모듈을 쓰지 않습니다.',
      severity: 'error',
      from: { path: '^packages/chat/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'adapters-only-use-protocol-and-core',
      comment:
        'agent, browser, connectors는 protocol, core, i18n에만 의존하고 서로 참조하지 않습니다.',
      severity: 'error',
      from: { path: '^packages/(agent|browser|connectors)/' },
      to: {
        path: anyInternal,
        pathNot: ['^(@tethercat|packages)/$1(/|$)', internal('protocol|core|i18n')],
      },
    },
    {
      name: 'packages-do-not-use-apps',
      comment: '패키지는 앱과 통합 테스트를 참조하지 않습니다.',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: ['^apps/', '^e2e/', apps] },
    },
    {
      name: 'apps-do-not-use-other-apps',
      comment: '앱끼리는 참조하지 않습니다.',
      severity: 'error',
      from: { path: '^apps/([^/]+)/' },
      to: {
        path: ['^apps/', '^e2e/', apps],
        pathNot: '^apps/$1/',
      },
    },
    {
      name: 'e2e-does-not-import-apps',
      comment: '통합 테스트는 앱을 import하지 않고 실행만 합니다.',
      severity: 'error',
      from: { path: '^e2e/' },
      to: { path: ['^apps/', apps] },
    },
    {
      name: 'no-relative-import-across-packages',
      comment: '다른 패키지는 상대 경로가 아니라 @tethercat/* 이름으로 import합니다.',
      severity: 'error',
      from: { path: '^((?:packages|apps)/[^/]+|e2e)/' },
      to: { path: '^(packages|apps|e2e)/', pathNot: '^$1/', dependencyTypes: ['local'] },
    },
    {
      name: 'core-has-no-platform-deps',
      comment: 'core는 플랫폼 구현을 모릅니다. apps/desktop/src/main/adapters/에 두세요.',
      severity: 'error',
      from: { path: '^packages/core/' },
      to: {
        path: [
          external('electron|@electron|@anthropic-ai|playwright[^/]*|@playwright'),
          external('better-sqlite3|sqlite3?|node:sqlite'),
        ],
      },
    },
    {
      name: 'adapters-have-no-electron',
      comment:
        'agent, browser, connectors는 Electron 없이 시험합니다. 필요한 위치와 값은 PC 앱이 넘깁니다.',
      severity: 'error',
      from: { path: '^packages/(agent|browser|connectors)/' },
      to: { path: external('electron|@electron') },
    },
    {
      name: 'desktop-renderer-is-isolated',
      comment:
        'PC 앱의 화면은 Node와 Electron을 쓸 수 없습니다. main과는 shared의 IPC로만 이어집니다.',
      severity: 'error',
      from: { path: '^apps/desktop/src/renderer/' },
      to: { path: ['^apps/desktop/src/(main|preload)/', external('electron|@electron')] },
    },
    {
      name: 'desktop-renderer-has-no-node-builtins',
      comment: 'PC 앱의 화면은 Node 내장 모듈을 쓰지 않습니다.',
      severity: 'error',
      from: { path: '^apps/desktop/src/renderer/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'protocol-link-client-run-anywhere',
      comment: 'i18n, protocol, link, client는 Node, WebView, Workers에서 모두 동작해야 합니다.',
      severity: 'error',
      from: { path: '^packages/(i18n|protocol|link|client)/src/', pathNot: '\\.test\\.ts$' },
      to: { path: platform },
    },
    {
      name: 'protocol-link-client-have-no-node-builtins',
      comment: 'i18n, protocol, link, client는 Node 내장 모듈을 쓰지 않습니다.',
      severity: 'error',
      from: { path: '^packages/(i18n|protocol|link|client)/src/', pathNot: '\\.test\\.ts$' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'claude-sdk-only-in-agent',
      comment: '배포되는 코드에서 @anthropic-ai/*는 packages/agent만 씁니다.',
      severity: 'error',
      from: { path: '^(packages|apps)/', pathNot: ['^packages/agent/', ...testCode] },
      to: { path: external('@anthropic-ai') },
    },
    {
      name: 'playwright-only-in-browser',
      comment: '배포되는 코드에서 Playwright는 packages/browser만 씁니다.',
      severity: 'error',
      from: { path: '^(packages|apps)/', pathNot: ['^packages/browser/', ...testCode] },
      to: { path: external('playwright[^/]*|@playwright') },
    },
    {
      name: 'capacitor-only-in-mobile-platform',
      comment: 'Capacitor 플러그인은 폰 앱의 platform 폴더에서만 씁니다.',
      severity: 'error',
      from: {
        path: '^(packages|apps|e2e)/',
        pathNot: ['^apps/mobile/src/platform/', '^apps/mobile/capacitor\\.config\\.ts$'],
      },
      to: { path: external('@capacitor|@capacitor-community|@aparajita') },
    },
    {
      name: 'relay-only-uses-relay-entries',
      comment: '중계 서버는 protocol/relay와 link/device-auth만 씁니다.',
      severity: 'error',
      // 테스트는 폰과 PC 역할을 하고, 배포 스크립트는 앱과 같은 코드로 서명을 확인하므로 link 전체를 씁니다.
      from: { path: '^apps/relay/', pathNot: '^apps/relay/(test|scripts)/' },
      to: {
        path: anyInternal,
        pathNot: [
          '^apps/relay/',
          '^@tethercat/(protocol/relay|link/device-auth)$',
          '^packages/protocol/(src|dist)/relay\\.(ts|js|d\\.ts)$',
          '^packages/link/(src|dist)/device-auth\\.(ts|js|d\\.ts)$',
        ],
      },
    },
    {
      name: 'relay-entry-does-not-reach-chat-schemas',
      comment: 'protocol/relay는 채팅 내용의 형식을 포함하지 않습니다.',
      severity: 'error',
      from: { path: '^packages/protocol/src/relay\\.ts$' },
      to: {
        path: '^packages/protocol/src/',
        pathNot: '^packages/protocol/src/(relay|ids|version|release)\\.ts$',
        reachable: true,
      },
    },
    {
      name: 'device-auth-does-not-reach-encryption',
      comment: 'link/device-auth는 암호화 전체를 포함하지 않습니다.',
      severity: 'error',
      from: { path: '^packages/link/src/device-auth\\.ts$' },
      to: {
        path: ['^packages/link/src/(?!device-auth\\.ts$|bytes\\.ts$)', external('salty-crypto')],
        reachable: true,
      },
    },
    {
      name: 'noise-library-only-in-link-crypto',
      comment: 'Noise 라이브러리는 packages/link/src/crypto/에서만 씁니다(ADR 0004).',
      severity: 'error',
      from: { path: '^(packages|apps|e2e)/', pathNot: '^packages/link/src/crypto/' },
      to: { path: external('salty-crypto') },
    },
    {
      name: 'testing-entries-only-in-tests',
      comment: '*/testing 진입점은 테스트와 e2e에서만 씁니다.',
      severity: 'error',
      from: { path: '^(packages|apps)/', pathNot: testCode },
      to: {
        path: ['^@tethercat/[^/]+/testing(/|$)', '^packages/[^/]+/(src|dist)/testing(/|\\.)'],
      },
    },
    {
      name: 'features-only-through-index',
      comment: '다른 기능은 그 기능의 index.ts로만 참조합니다.',
      severity: 'error',
      from: { path: '^(apps/.+/features)/([^/]+)/' },
      to: { path: '^$1/[^/]+/', pathNot: ['^$1/$2/', '^$1/[^/]+/index\\.tsx?$'] },
    },
    {
      name: 'features-only-through-index-from-outside',
      comment: '기능 폴더 밖에서도 그 기능의 index.ts로만 참조합니다.',
      severity: 'error',
      from: { path: '^apps/', pathNot: '/features/[^/]+/' },
      to: { path: '^apps/.+/features/[^/]+/', pathNot: '/features/[^/]+/index\\.tsx?$' },
    },
    {
      name: 'no-poc',
      comment: 'poc는 참고용이며 import하지 않습니다.',
      severity: 'error',
      from: {},
      to: { path: '^poc/' },
    },
    {
      name: 'no-circular',
      comment: '순환 의존을 금지합니다.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-unresolvable',
      comment: 'package.json에 없는 패키지나 exports로 공개하지 않은 내부 경로입니다.',
      severity: 'error',
      from: {},
      // Workers 런타임에 들어 있는 모듈이라 설치된 파일이 없습니다.
      to: { couldNotResolve: true, pathNot: '^cloudflare:' },
    },
  ],
  options: {
    // 검사 대상은 glob 대신 폴더(`.`)로 넘깁니다. glob은 이 설정을 적용하기 전에 node_modules의
    // 링크까지 따라가서, 패키지끼리 순환 선언되면 검사가 끝나지 않습니다.
    // exclude를 쓰면 그쪽으로 향하는 위반까지 가려지므로 doNotFollow만 씁니다.
    doNotFollow: {
      // `.claude/worktrees`는 Claude Code가 만든 다른 브랜치의 복사본이라 검사하지 않습니다.
      path: [
        'node_modules',
        '^poc/',
        '^\\.claude/',
        '(^|/)(dist|dist-web|dist-web-test|\\.turbo|\\.wrangler)/',
      ],
    },
    // import type도 의존으로 봅니다.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      // 빌드하지 않아도 내부 패키지를 소스로 찾습니다.
      conditionNames: ['@tethercat/source', 'import', 'types', 'node', 'default'],
      exportsFields: ['exports'],
    },
  },
};
