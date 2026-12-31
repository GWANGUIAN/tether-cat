// 의존 규칙이 실제로 위반을 잡는지 시험합니다. 아직 없는 패키지도 시험할 수 있도록
// 임시 폴더에 가짜 저장소를 만들고 실제 설정 파일로 검사합니다.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const depcruise = join(root, 'node_modules/dependency-cruiser/bin/dependency-cruiser.mjs');

/** 패키지마다 공개하는 진입점입니다. */
const packages = {
  i18n: ['index'],
  protocol: ['index', 'relay'],
  link: ['index', 'device-auth', 'testing/index'],
  core: ['index', 'testing/index'],
  client: ['index'],
  chat: ['index'],
  agent: ['index'],
  browser: ['index'],
  connectors: ['index'],
  ui: ['index'],
};

/** [파일, import할 대상, 위반해야 하는 규칙] */
const violations = [
  ['packages/i18n/src/a.ts', '@tethercat/protocol', 'leaf-packages-have-no-internal-deps'],
  ['packages/protocol/src/a.ts', '@tethercat/link', 'protocol-only-uses-i18n'],
  ['packages/ui/src/a.ts', '@tethercat/protocol', 'leaf-packages-have-no-internal-deps'],
  ['packages/link/src/a.ts', '@tethercat/core', 'link-and-core-only-use-protocol'],
  ['packages/core/src/a.ts', '@tethercat/link', 'link-and-core-only-use-protocol'],
  ['packages/core/src/b.ts', '@tethercat/agent', 'link-and-core-only-use-protocol'],
  ['packages/client/src/a.ts', '@tethercat/core', 'client-only-uses-protocol-and-link'],
  ['packages/client/src/b.ts', '@tethercat/ui', 'client-only-uses-protocol-and-link'],
  ['packages/chat/src/a.ts', '@tethercat/link', 'chat-only-uses-protocol-client-and-ui'],
  ['packages/chat/src/b.ts', '@tethercat/core', 'chat-only-uses-protocol-client-and-ui'],
  ['packages/chat/src/c.ts', '@capacitor/app', 'chat-has-no-platform-deps'],
  ['packages/chat/src/d.ts', 'electron', 'chat-has-no-platform-deps'],
  ['packages/chat/src/e.ts', 'node:fs', 'chat-has-no-node-builtins'],
  ['packages/chat/src/f.ts', '../../../apps/mobile/src/main.js', 'packages-do-not-use-apps'],
  ['packages/client/src/f.ts', '@tethercat/chat', 'client-only-uses-protocol-and-link'],
  ['packages/agent/src/a.ts', '@tethercat/browser', 'adapters-only-use-protocol-and-core'],
  ['packages/browser/src/a.ts', '@tethercat/connectors', 'adapters-only-use-protocol-and-core'],
  ['packages/connectors/src/a.ts', '@tethercat/link', 'adapters-only-use-protocol-and-core'],
  ['packages/client/src/c.ts', '../../../apps/mobile/src/main.js', 'packages-do-not-use-apps'],
  ['packages/core/src/c.ts', '../../../e2e/src/run.js', 'packages-do-not-use-apps'],
  ['apps/desktop/src/a.ts', '../../mobile/src/main.js', 'apps-do-not-use-other-apps'],
  ['e2e/src/a.ts', '../../apps/relay/src/main.js', 'e2e-does-not-import-apps'],
  ['e2e/src/b.ts', '../../packages/protocol/src/index.js', 'no-relative-import-across-packages'],
  ['packages/i18n/src/b.ts', 'node:fs', 'protocol-link-client-have-no-node-builtins'],
  ['packages/protocol/src/b.ts', 'node:crypto', 'protocol-link-client-have-no-node-builtins'],
  ['packages/link/src/b.ts', 'fs', 'protocol-link-client-have-no-node-builtins'],
  ['packages/link/src/c.ts', 'electron', 'protocol-link-client-run-anywhere'],
  ['packages/link/src/e.ts', 'cloudflare:workers', 'protocol-link-client-run-anywhere'],
  ['packages/client/src/d.ts', '@capacitor/core', 'protocol-link-client-run-anywhere'],
  ['packages/core/src/d.ts', 'electron', 'core-has-no-platform-deps'],
  ['packages/connectors/src/b.ts', '@anthropic-ai/sdk', 'claude-sdk-only-in-agent'],
  ['apps/desktop/src/b.ts', '@anthropic-ai/claude-agent-sdk', 'claude-sdk-only-in-agent'],
  ['apps/desktop/src/c.ts', 'playwright', 'playwright-only-in-browser'],
  ['packages/agent/src/b.ts', 'playwright-core', 'playwright-only-in-browser'],
  ['packages/agent/src/d.ts', 'electron', 'adapters-have-no-electron'],
  ['apps/desktop/src/renderer/a.ts', '../main/main.js', 'desktop-renderer-is-isolated'],
  ['apps/desktop/src/renderer/b.ts', 'electron', 'desktop-renderer-is-isolated'],
  ['apps/desktop/src/renderer/c.ts', 'node:fs', 'desktop-renderer-has-no-node-builtins'],
  ['apps/mobile/src/app/a.ts', '@capacitor/app', 'capacitor-only-in-mobile-platform'],
  [
    'apps/mobile/src/features/chat/a.ts',
    '@aparajita/capacitor-secure-storage',
    'capacitor-only-in-mobile-platform',
  ],
  ['apps/relay/src/a.ts', '@tethercat/protocol', 'relay-only-uses-relay-entries'],
  ['apps/relay/src/b.ts', '@tethercat/link', 'relay-only-uses-relay-entries'],
  ['apps/relay/src/c.ts', '@tethercat/core', 'relay-only-uses-relay-entries'],
  // 진입점이 다른 파일을 거쳐 금지된 코드에 닿는 경우입니다.
  ['packages/protocol/src/relay.ts', './events.js', 'relay-entry-does-not-reach-chat-schemas'],
  ['packages/link/src/device-auth.ts', './session.js', 'device-auth-does-not-reach-encryption'],
  ['packages/client/src/e.ts', 'salty-crypto', 'noise-library-only-in-link-crypto'],
  ['packages/link/src/d.ts', 'salty-crypto', 'noise-library-only-in-link-crypto'],
  ['packages/agent/src/c.ts', '@tethercat/core/testing', 'testing-entries-only-in-tests'],
  ['apps/mobile/src/a.ts', '@tethercat/link/testing', 'testing-entries-only-in-tests'],
];

/** 규칙이 정상 코드까지 막지 않는지 확인합니다. */
const allowed = [
  ['packages/protocol/src/ok.ts', '@tethercat/i18n'],
  ['packages/link/src/ok.ts', '@tethercat/protocol'],
  ['packages/link/src/ok2.ts', '@tethercat/i18n'],
  ['packages/client/src/ok2.ts', '@tethercat/i18n'],
  ['packages/chat/src/ok4.ts', '@tethercat/i18n'],
  ['packages/agent/src/ok3.ts', '@tethercat/i18n'],
  ['packages/client/src/ok.ts', '@tethercat/link'],
  ['packages/chat/src/ok.ts', '@tethercat/protocol'],
  ['packages/chat/src/ok2.ts', '@tethercat/client'],
  ['packages/chat/src/ok3.ts', '@tethercat/ui'],
  ['packages/agent/src/ok.ts', '@anthropic-ai/claude-agent-sdk'],
  ['packages/agent/src/ok2.ts', '@tethercat/core'],
  ['packages/browser/src/ok.ts', 'playwright'],
  ['packages/connectors/src/ok.ts', '@tethercat/core'],
  ['packages/link/src/crypto/ok.ts', 'salty-crypto'],
  ['packages/client/src/ok.test.ts', '@tethercat/link/testing'],
  ['apps/relay/src/ok.ts', '@tethercat/protocol/relay'],
  ['apps/relay/src/ok2.ts', '@tethercat/link/device-auth'],
  ['apps/relay/test/ok.ts', '@tethercat/link'],
  ['apps/relay/test/ok2.ts', '@tethercat/link/testing'],
  ['apps/mobile/src/platform/ok.ts', '@capacitor/app'],
  ['apps/mobile/capacitor.config.ts', '@capacitor/cli'],
  ['apps/desktop/src/main/ok.ts', 'electron'],
  ['apps/desktop/src/ok.test.ts', 'playwright'],
  ['e2e/src/ok.ts', '@tethercat/core/testing'],
  ['e2e/src/ok2.ts', 'playwright'],
];

const dir = mkdtempSync(join(tmpdir(), 'tethercat-deps-'));
try {
  const failures = check(dir);
  if (failures.length > 0) {
    console.error(`의존 규칙 시험 실패\n${failures.map((line) => `  - ${line}`).join('\n')}`);
    process.exitCode = 1;
  } else {
    console.log(`✔ 의존 규칙 시험 통과 (위반 ${violations.length}건, 허용 ${allowed.length}건)`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}

function check(repo) {
  createRepo(repo);
  const run = spawnSync(
    process.execPath,
    [depcruise, '--config', '.dependency-cruiser.mjs', '--output-type', 'json', '.'],
    { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (run.error) throw run.error;
  let found;
  try {
    found = JSON.parse(run.stdout).summary.violations;
  } catch {
    throw new Error(`dependency-cruiser를 실행하지 못했습니다.\n${run.stderr}`);
  }
  const rulesOf = (file) => found.filter((v) => v.from === file).map((v) => v.rule.name);

  return [
    ...violations
      .filter(([file, , rule]) => !rulesOf(file).includes(rule))
      .map(([file, target, rule]) => `${file} → ${target}: ${rule} 위반을 잡지 못함`),
    ...allowed.flatMap(([file, target]) =>
      rulesOf(file)
        // 외부 라이브러리를 설치하지 않으므로 찾을 수 없다는 위반은 무시합니다.
        .filter((rule) => rule !== 'no-unresolvable')
        .map((rule) => `${file} → ${target}: 허용해야 하는데 ${rule} 위반`),
    ),
  ];
}

function createRepo(repo) {
  const write = (file, content) => {
    mkdirSync(dirname(join(repo, file)), { recursive: true });
    writeFileSync(join(repo, file), content);
  };
  for (const file of ['.dependency-cruiser.mjs', 'tsconfig.base.json']) {
    copyFileSync(join(root, file), join(repo, file));
  }
  write('package.json', JSON.stringify({ name: 'fake', private: true, type: 'module' }));
  mkdirSync(join(repo, 'node_modules/@tethercat'), { recursive: true });

  for (const [name, entries] of Object.entries(packages)) {
    const exports = Object.fromEntries(
      entries.map((entry) => [
        entry === 'index' ? '.' : `./${entry.replace('/index', '')}`,
        { '@tethercat/source': `./src/${entry}.ts` },
      ]),
    );
    write(
      `packages/${name}/package.json`,
      JSON.stringify({ name: `@tethercat/${name}`, type: 'module', exports }),
    );
    for (const entry of entries) write(`packages/${name}/src/${entry}.ts`, 'export {};\n');
    symlinkSync(
      join(repo, 'packages', name),
      join(repo, 'node_modules/@tethercat', name),
      'junction',
    );
  }
  for (const app of ['desktop', 'mobile', 'relay']) {
    write(`apps/${app}/src/main.ts`, 'export {};\n');
  }
  write('apps/desktop/src/main/main.ts', 'export {};\n');
  write('e2e/src/run.ts', 'export {};\n');
  write('packages/protocol/src/events.ts', 'export {};\n');
  write('packages/link/src/session.ts', "import './crypto/ok.js';\n");
  for (const [file, target] of [...violations, ...allowed]) write(file, `import '${target}';\n`);
}
