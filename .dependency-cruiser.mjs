// 의존 규칙입니다. 이유는 docs/adr/0001-monorepo-and-boundaries.md에 있습니다.
// 설치하지 않은 모듈은 경로가 아니라 import한 이름 그대로 `to.path`와 비교됩니다.

/** 내부 패키지를 이름으로 import했을 때와 파일 경로로 풀렸을 때를 모두 찾습니다. */
const internal = (names) => `^(@tethercat/|packages/)(${names})(/|$)`;

/** 외부 모듈을 설치 여부와 관계없이 찾습니다. */
const external = (names) => `(^|node_modules/)(${names})(/|$)`;

const anyInternal = '^(@tethercat/|packages/|apps/)';

/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'leaf-packages-have-no-internal-deps',
      comment: 'protocol과 ui는 다른 내부 패키지에 의존하지 않습니다.',
      severity: 'error',
      from: { path: '^packages/(protocol|ui)/' },
      to: { path: anyInternal, pathNot: '^(@tethercat|packages)/$1(/|$)' },
    },
    {
      name: 'middle-packages-only-use-protocol',
      comment: 'link, core, connectors는 protocol에만 의존합니다.',
      severity: 'error',
      from: { path: '^packages/(link|core|connectors)/' },
      to: { path: anyInternal, pathNot: ['^(@tethercat|packages)/$1(/|$)', internal('protocol')] },
    },
    {
      name: 'packages-do-not-use-apps',
      comment: '패키지는 앱을 참조하지 않습니다.',
      severity: 'error',
      from: { path: '^packages/' },
      to: { path: ['^apps/', '^@tethercat/(desktop|mobile|relay|storybook)(/|$)'] },
    },
    {
      name: 'apps-do-not-use-other-apps',
      comment: '앱끼리는 참조하지 않습니다.',
      severity: 'error',
      from: { path: '^apps/([^/]+)/' },
      to: {
        path: ['^apps/', '^@tethercat/(desktop|mobile|relay|storybook)(/|$)'],
        pathNot: '^apps/$1/',
      },
    },
    {
      name: 'no-relative-import-across-packages',
      comment: '다른 패키지는 상대 경로가 아니라 @tethercat/* 이름으로 import합니다.',
      severity: 'error',
      from: { path: '^((?:packages|apps)/[^/]+)/' },
      to: { path: '^(packages|apps)/', pathNot: '^$1/', dependencyTypes: ['local'] },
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
      to: { couldNotResolve: true },
    },
  ],
  options: {
    // 검사 대상은 glob 대신 폴더(`.`)로 넘깁니다. glob은 이 설정을 적용하기 전에 node_modules의
    // 링크까지 따라가서, 패키지끼리 순환 선언되면 검사가 끝나지 않습니다.
    // exclude를 쓰면 그쪽으로 향하는 위반까지 가려지므로 doNotFollow만 씁니다.
    doNotFollow: { path: ['node_modules', '^poc/', '(^|/)(dist|\\.turbo)/'] },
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
