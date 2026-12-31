// 문구가 한국어와 영어 모두 있고 코드와 맞는지 확인합니다(ADR 0029).
// - 코드에 남은 한국어를 찾습니다. 개발자만 보는 `new Error(...)`는 넘어갑니다.
// - `messages/ko.json`과 `en.json`의 키, 넣을 값, 쓰지 않는 문구를 코드의 `t('키', { 값 })`와 비교합니다.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { PLACEHOLDER } from '../packages/i18n/src/format.ts';

const root = resolve(import.meta.dirname, '..');
// 코드를 읽는 도구는 이미 쓰는 Vite의 것을 씁니다.
const require = createRequire(join(root, 'apps', 'desktop', 'package.json'));
const { parseSync } = await import(pathToFileURL(require.resolve('vite')).href);

/** 영어에도 한국어가 들어가는 문구와 이유입니다. */
const KOREAN_IN_ENGLISH = {
  // 언어를 잘못 바꿔도 찾을 수 있게 두 언어로 적습니다.
  'apps/desktop/src': ['settings.language'],
  'apps/mobile/src': ['settings.language'],
  // 카카오 화면에 한국어로만 보이는 이름이 들어 있습니다.
  'packages/connectors/src': ['kakaotalk.first-sign-in-to-playmcp'],
};
/** 언어마다 넣는 값이 다른 문구입니다. 영어는 `Jan 5`처럼 만든 날짜를 넣습니다. */
const DIFFERENT_VALUES = {
  'packages/protocol/src': ['my-info.birth-date', 'schedule-time.once', 'schedule-time.moment'],
};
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
  const messages = readMessages(folder);
  for (const entry of readdirSync(join(root, folder), { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    const name = relative(root, path).replaceAll('\\', '/');
    if (!entry.isFile() || !/\.tsx?$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
    checkFile(path, name, messages);
  }
  for (const [key, message] of messages) {
    if (!message.isUsed) problems.push(`${folder}/messages: 쓰지 않는 문구입니다: ${key}`);
  }
}
for (const name of [...Object.keys(ALLOWED), ...FOR_CLAUDE]) {
  if (!used.has(name)) problems.push(`${name}: 예외가 더 필요 없습니다. 목록에서 빼 주세요.`);
}
if (problems.length > 0) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('✔ 모든 문구에 영어가 있고 코드와 맞습니다');

/** 두 언어의 문구를 비교하고, 키마다 넣을 값의 이름을 돌려줍니다. */
function readMessages(folder) {
  const messages = new Map();
  if (!existsSync(join(root, folder, 'messages'))) return messages;
  const [ko, en] = ['ko', 'en'].map((language) => {
    const name = `${folder}/messages/${language}.json`;
    const code = readFileSync(join(root, name), 'utf8');
    const texts = JSON.parse(code);
    // JSON은 같은 키가 또 있으면 앞의 것을 조용히 버립니다.
    const keys = [...code.matchAll(/^ {2}"([^"]+)":/gm)].map((match) => match[1]);
    for (const key of keys.filter((item, index) => keys.indexOf(item) !== index)) {
      problems.push(`${name}: 같은 키가 두 번 있습니다: ${key}`);
    }
    for (const [key, text] of Object.entries(texts)) {
      if (text.trim() === '') problems.push(`${name}: 문구가 비어 있습니다: ${key}`);
      if (/[{}]/.test(text.replaceAll(PLACEHOLDER, ''))) {
        problems.push(`${name}: 중괄호의 짝이나 형식이 틀렸습니다: ${key}`);
      }
      const isAllowed = (KOREAN_IN_ENGLISH[folder] ?? []).includes(key);
      if (language === 'en' && hangul.test(text) !== isAllowed) {
        const reason = isAllowed
          ? '한국어 예외가 더 필요 없습니다'
          : '영어 자리에 한국어가 있습니다';
        problems.push(`${name}: ${reason}: ${key}`);
      }
    }
    return texts;
  });
  for (const key of new Set([...Object.keys(ko), ...Object.keys(en)])) {
    if (!(key in ko) || !(key in en)) {
      problems.push(`${folder}/messages: ${key in ko ? '영어' : '한국어'}가 없습니다: ${key}`);
      continue;
    }
    const [koValues, enValues] = [valuesOf(ko[key]), valuesOf(en[key])];
    const isDifferent = koValues.join() !== enValues.join();
    if (isDifferent !== (DIFFERENT_VALUES[folder] ?? []).includes(key)) {
      problems.push(
        isDifferent
          ? `${folder}/messages: 두 언어에 넣는 값이 다릅니다: ${key}`
          : `${folder}/messages: 넣는 값이 같아 예외가 더 필요 없습니다: ${key}`,
      );
    }
    const values = [...new Set([...koValues, ...enValues])].toSorted();
    messages.set(key, { values, isUsed: false });
  }
  return messages;
}

function valuesOf(text) {
  const names = [...text.matchAll(PLACEHOLDER)].flatMap((match) => match[2] ?? []);
  return [...new Set(names)].toSorted();
}

function checkFile(path, name, messages) {
  const code = readFileSync(path, 'utf8');
  const hasMessages = /\/messages\/index\.js'/.test(code);
  // 가짜 구현의 한국어는 사용자에게 보이지 않습니다.
  const isTesting = /\/testing(\/|\.ts)/.test(name);
  if (!hasMessages && (isTesting || !hangul.test(code))) return;
  const { program, errors } = parseSync(path, code);
  if (errors.length > 0) throw new Error(`${name}을 읽지 못했습니다: ${errors[0].message}`);
  const allowed = name in ALLOWED ? name : FOR_CLAUDE.find((start) => name.startsWith(start));
  const report = (node, reason) => {
    const line = code.slice(0, node.start).split('\n').length;
    problems.push(`${name}:${line} ${reason}`);
  };
  const visit = (node) => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (typeof node?.type !== 'string') return;
    if (node.type === 'NewExpression' && node.callee.name === 'Error') {
      visit(node.arguments.filter((argument) => argument.type === 'CallExpression'));
      return;
    }
    if (hasMessages && node.type === 'CallExpression' && node.callee.name === 't') {
      checkCall(node, messages, (reason) => report(node, reason));
    }
    const text = textOf(node);
    if (text !== undefined && hangul.test(text) && !isTesting) {
      if (allowed) used.add(allowed);
      else report(node, `한국어는 messages에 적어 주세요: ${text.trim().slice(0, 60)}`);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== 'type' && typeof value === 'object') visit(value);
    }
  };
  visit(program);
}

/** `t('키', { 값 })`의 키가 있고, 넘긴 값의 이름이 문구와 같은지 봅니다. */
function checkCall(node, messages, report) {
  const [key, values] = node.arguments;
  if (key?.type !== 'Literal') {
    report('문구의 키는 바로 적어 주세요. 쓰는 곳을 찾을 수 있어야 합니다.');
    return;
  }
  const message = messages.get(key.value);
  if (!message) {
    report(`없는 문구입니다: ${key.value}`);
    return;
  }
  message.isUsed = true;
  const names = (values?.properties ?? []).map((property) => property.key?.name);
  if ((values && values.type !== 'ObjectExpression') || names.includes(undefined)) {
    report('문구에 넣을 값은 { 이름: 값 }으로 바로 적어 주세요.');
  } else if (names.toSorted().join() !== message.values.join()) {
    report(`넣을 값이 문구와 다릅니다: ${key.value}에는 { ${message.values.join(', ')} }`);
  }
}

function textOf(node) {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateElement') return node.value.cooked ?? '';
  if (node.type === 'JSXText') return node.value;
  return undefined;
}
