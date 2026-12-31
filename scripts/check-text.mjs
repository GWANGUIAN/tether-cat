// 사용자에게 보이는 한국어 문구에 영어가 빠지지 않았는지 확인합니다(ADR 0029).
// `tr(한국어, 영어)` 밖의 한국어와, 영어 자리에 남은 한국어를 찾습니다. 개발자만 보는 `new Error(...)`는 넘어갑니다.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
// 코드를 읽는 도구는 이미 쓰는 Vite의 것을 씁니다.
const require = createRequire(join(root, 'apps', 'desktop', 'package.json'));
const { parseSync } = await import(pathToFileURL(require.resolve('vite')).href);

const FOLDERS = [
  'packages/agent/src',
  'packages/browser/src',
  'packages/chat/src',
  'packages/client/src',
  'packages/connectors/src',
  'packages/core/src',
  'packages/i18n/src',
  'packages/link/src',
  'packages/protocol/src',
  'packages/ui/src',
  'apps/desktop/src',
  'apps/mobile/src',
];
/** 한국어를 그대로 두는 파일과 이유입니다. 화면에 보이는 문구를 이 파일에 넣지 않습니다. */
const ALLOWED = {
  'apps/desktop/src/main/diagnostic-log.ts': '진단 로그에만 남습니다.',
  'apps/desktop/src/shared/app-name.ts': '언어마다 다른 앱 이름을 정하는 곳입니다.',
  'packages/i18n/src/language.ts': '언어의 이름은 언제나 그 언어로 적습니다.',
  'apps/desktop/src/renderer/features/settings/language-select.tsx':
    '잘못 바꿔도 찾을 수 있게 두 언어로 적습니다.',
  'apps/mobile/src/features/settings/settings-page.tsx':
    '잘못 바꿔도 찾을 수 있게 두 언어로 적습니다.',
  'packages/connectors/src/catalog/kakaotalk.ts':
    '카카오 화면에 한국어로만 보이는 이름이 들어 있습니다.',
  'packages/core/src/my-info/find-my-info.ts': '글에서 한국어 날짜를 찾는 규칙입니다.',
  'packages/connectors/src/check/check-entry.ts': '개발자가 실행하는 점검입니다.',
  'packages/connectors/src/check/run.ts': '개발자가 실행하는 점검입니다.',
};
/** Claude에게만 가는 지시문, 도구 설명, 도구 결과가 있는 파일입니다. 사용자에게 보이는 단계와 오류는 `tr`로 적습니다. */
const FOR_CLAUDE = [
  'packages/agent/src/prompt/',
  'packages/agent/src/runner/app-tools.ts',
  'packages/agent/src/runner/ask-user-question.ts',
  'packages/agent/src/runner/base-options.ts',
  'packages/agent/src/runner/title.ts',
  'packages/agent/src/runner/to-prompt.ts',
  'packages/agent/src/runner/tool-guard.ts',
  'packages/browser/src/chrome/browser-lock.ts',
  'packages/browser/src/my-info/fill-my-info-tool.ts',
  'packages/browser/src/my-info/plan-fill.ts',
  'packages/browser/src/my-info/write-field.ts',
  'packages/browser/src/page/describe-target.ts',
  'packages/browser/src/page/mask-snapshot.ts',
  'packages/browser/src/session/page-session.ts',
  'packages/browser/src/session/tabs.ts',
  'packages/browser/src/session/until-aborted.ts',
  'packages/browser/src/tools/ask-user-tool.ts',
  'packages/browser/src/tools/file-tools.ts',
  'packages/browser/src/tools/input-tools.ts',
  'packages/browser/src/tools/login-tool.ts',
  'packages/browser/src/tools/page-tools.ts',
  'packages/browser/src/tools/place.ts',
  'packages/browser/src/tools/press-tools.ts',
  'packages/browser/src/tools/ref.ts',
  'packages/connectors/src/catalog/atlassian.ts',
  'packages/connectors/src/catalog/cloudflare.ts',
  'packages/connectors/src/catalog/gmail.ts',
  'packages/connectors/src/connector-service.ts',
  'packages/connectors/src/mcp/to-result.ts',
  'packages/connectors/src/policy/inspect-call.ts',
  'packages/core/src/agent/agent-tool.ts',
  'packages/core/src/agent/describe-issues.ts',
  'packages/core/src/approvals/refusal.ts',
  'packages/core/src/automation/create-schedule-tool.ts',
  'packages/core/src/cards/card-guides.ts',
  'packages/core/src/cards/present-tool.ts',
  'packages/core/src/my-info/get-my-info-tool.ts',
  'packages/protocol/src/cards/links.ts',
  'packages/protocol/src/cards/table.ts',
];
const hangul = /[가-힣]/;
const problems = [];
const used = new Set();
for (const folder of FOLDERS) {
  for (const entry of readdirSync(join(root, folder), { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    const name = relative(root, path).replaceAll('\\', '/');
    if (!entry.isFile() || !/\.tsx?$/.test(name)) continue;
    if (/\.test\.tsx?$|\/testing(\/|\.ts)/.test(name)) continue;
    checkFile(path, name);
  }
}
for (const name of [...Object.keys(ALLOWED), ...FOR_CLAUDE]) {
  if (!used.has(name)) problems.push(`${name}: 예외가 더 필요 없습니다. 목록에서 빼 주세요.`);
}
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('✔ 모든 문구에 영어가 있습니다');

function checkFile(path, name) {
  const code = readFileSync(path, 'utf8');
  if (!hangul.test(code)) return;
  const { program, errors } = parseSync(path, code);
  if (errors.length > 0) throw new Error(`${name}을 읽지 못했습니다: ${errors[0].message}`);
  const allowed = name in ALLOWED ? name : FOR_CLAUDE.find((start) => name.startsWith(start));
  const report = (node, text, reason) => {
    if (allowed) {
      used.add(allowed);
      return;
    }
    const line = code.slice(0, node.start).split('\n').length;
    problems.push(`${name}:${line} ${reason}: ${text.trim().slice(0, 60)}`);
  };
  /** `place`는 지금 보는 곳입니다: 문구 밖, `tr`의 한국어 자리, `tr`의 영어 자리 */
  const visit = (node, place) => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item, place);
      return;
    }
    if (typeof node?.type !== 'string') return;
    if (node.type === 'NewExpression' && node.callee.name === 'Error' && place === 'outside') {
      for (const argument of node.arguments)
        if (argument.type === 'CallExpression') visit(argument, place);
      return;
    }
    if (node.type === 'CallExpression' && node.callee.name === 'tr') {
      visit(node.arguments[0], 'ko');
      visit(node.arguments.slice(1), 'en');
      return;
    }
    const text = textOf(node);
    if (text !== undefined && hangul.test(text)) {
      if (place === 'outside') report(node, text, '영어가 없습니다');
      if (place === 'en') report(node, text, '영어 자리에 한국어가 있습니다');
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== 'type' && typeof value === 'object') visit(value, place);
    }
  };
  visit(program, 'outside');
}

function textOf(node) {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateElement') return node.value.cooked ?? '';
  if (node.type === 'JSXText') return node.value;
  return undefined;
}
