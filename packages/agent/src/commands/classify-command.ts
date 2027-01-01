import type { CareReason } from './care-reason.js';
import { bashPrograms } from './bash-programs.js';
import { carefulPrograms, developerPrograms, projectTools } from './developer-programs.js';
import { parseBash } from './parse-bash.js';
import { parsePowerShell } from './parse-powershell.js';
import { powershellPrograms } from './powershell-programs.js';
import { lookUp, type ProgramRule, riskyTask } from './program-rule.js';
import { type ShellCommand, UnreadableCommandError, type Word } from './shell-command.js';

export type Shell = 'bash' | 'powershell';

/** 명령이 가리키는 파일입니다. 적힌 순서대로입니다. */
export interface PathUse {
  path: string;
  /** `create`는 새로 쓰고, `append`는 뒤에 더하고, `enter`는 그 폴더로 옮겨 갑니다. */
  kind: 'use' | 'create' | 'append' | 'enter';
  isGlob: boolean;
}

export type CommandClass =
  | { care: CareReason }
  /** 파일이 모두 작업 폴더 안이면 묻지 않아도 됩니다. 디스크를 봐야 하므로 따로 확인합니다. */
  | { care?: undefined; paths: PathUse[] };

/**
 * 명령을 묻지 않고 실행해도 되는지 봅니다. 아는 프로그램과 아는 문법만 통과시키고, 조각 하나라도 걸리면
 * 전체를 묻습니다. 스크립트 파일 안의 동작까지는 알 수 없습니다(ADR 0030).
 */
export function classifyCommand(source: string, shell: Shell): CommandClass {
  let commands: ShellCommand[];
  try {
    commands = shell === 'bash' ? parseBash(source) : parsePowerShell(source);
  } catch (error) {
    if (error instanceof UnreadableCommandError) return { care: 'hidden' };
    throw error;
  }
  const paths: PathUse[] = [];
  const reasons = commands.flatMap((command) => classifyPart(command, shell, paths) ?? []);
  // 모르는 것보다 분명한 이유를 먼저 보여 줍니다.
  const care = reasons.find((reason) => reason !== 'unknown') ?? reasons[0];
  return care ? { care } : { paths };
}

/** 앞에 붙여도 다른 프로그램을 실행하게 만들지 않는 환경 변수입니다. */
const HARMLESS_VARIABLE =
  /^(NODE_ENV|CI|FORCE_COLOR|NO_COLOR|DEBUG|TZ|LANG|LC_ALL|PYTHONIOENCODING|PYTHONUTF8)=/;
const ASSIGNMENT = /^[A-Za-z_]\w*(\[.*\])?\+?=/;

function classifyPart(
  { words, reads, writes, appends, stdin }: ShellCommand,
  shell: Shell,
  paths: PathUse[],
): CareReason | undefined {
  const add = (word: Word, kind: PathUse['kind']) => {
    for (const path of pathsIn(word, shell)) paths.push({ path, kind, isGlob: word.isGlob });
  };
  const files = [...reads, ...writes, ...appends];
  if (files.some(({ isDynamic }) => isDynamic)) return 'unknown';
  for (const word of reads) add(word, 'use');
  for (const word of writes) if (!isNowhere(word)) add(word, 'create');
  for (const word of appends) if (!isNowhere(word)) add(word, 'append');

  const run = (parts: readonly Word[]): CareReason | undefined => {
    const program = parts.find(({ text }) => !ASSIGNMENT.test(text));
    const start = program ? parts.indexOf(program) : parts.length;
    const variables = shell === 'bash' ? parts.slice(0, start) : [];
    if (variables.some(({ text, isDynamic }) => isDynamic || !HARMLESS_VARIABLE.test(text))) {
      return 'hidden';
    }
    if (!program) return undefined;
    if (program.isDynamic || program.isGlob) return 'hidden';
    const args = parts.slice(start + 1);
    const isLocal = isLocalScript(program.text);
    const rule = isLocal ? localScript(program) : ruleOf(program.text, shell);
    if (!rule) return 'unknown';
    if (isLocal) add(program, 'use');
    const handled = new Set<Word>();
    const care = rule(args, {
      stdin,
      text: (...texts) => texts.forEach((word) => handled.add(word)),
      creates: (...targets) => {
        for (const word of targets) {
          handled.add(word);
          add(word, 'create');
        }
      },
      enters: (word) => {
        handled.add(word);
        add(word, 'enter');
      },
      runs: (nested) => {
        for (const word of nested) handled.add(word);
        return run(nested);
      },
      mentions: (mentioned) => {
        for (const path of mentioned) paths.push({ path, kind: 'use', isGlob: false });
      },
    });
    for (const word of args) {
      if (handled.has(word)) continue;
      if (word.isDynamic) return care ?? 'unknown';
      if (!isNowhere(word)) add(word, 'use');
    }
    return care;
  };
  return words.length === 0 ? undefined : run(words);
}

/** 작업 폴더에 있는 스크립트를 위치로 부른 것입니다. */
const isLocalScript = (name: string) => /[\\/]/.test(name);

/** 프로젝트에 설치한 도구를 위치로 부르면 그 도구의 규칙을 씁니다. */
function localScript(program: Word): ProgramRule | undefined {
  const tool = /[\\/]?node_modules[\\/]\.bin[\\/]([\w-]+)(\.cmd|\.ps1)?$/.exec(program.text)?.[1];
  if (/node_modules/.test(program.text)) return lookUp(projectTools, tool ?? '');
  return (args) => riskyTask([program, ...args]);
}

const showVersion: ProgramRule = ([only, ...rest]) =>
  only?.text === '--version' && rest.length === 0 ? undefined : 'unknown';

function ruleOf(name: string, shell: Shell): ProgramRule | undefined {
  const plain = name.toLowerCase();
  const short = plain.replace(/\.(exe|cmd|bat)$/, '');
  const programs = shell === 'bash' ? bashPrograms : powershellPrograms;
  const rule = lookUp(programs, plain) ?? lookUp(programs, short);
  if (!rule) return lookUp(carefulPrograms, short);
  const isTool = lookUp(developerPrograms, short) !== undefined;
  return (args, scope) =>
    isTool && showVersion(args, scope) === undefined ? undefined : rule(args, scope);
}

const isNowhere = ({ text }: Word) =>
  /^(\/dev\/(null|stdout|stderr|stdin)|\$null|nul)$/i.test(text);

/** 낱말 하나에서 파일 위치일 수 있는 부분을 모두 꺼냅니다. */
function pathsIn({ text }: Word, shell: Shell): string[] {
  if (/^https?:\/\//.test(text)) return [];
  const value = text.startsWith('-') ? valueOf(text) : text;
  // PowerShell은 맥에서도 `\`를 경로 구분자로 읽습니다.
  const listed = shell === 'powershell' ? value.replaceAll('\\', '/').split(',') : [value];
  return listed.flatMap((item) => {
    const drive = /^[A-Za-z]:(?=[\\/])/.exec(item)?.[0] ?? '';
    // PowerShell의 `Env:`나 `HKLM:`은 파일이 아닌 곳을 가리킵니다. 작업 폴더 밖으로 봅니다.
    if (shell === 'powershell' && item.slice(drive.length).includes(':')) return ['/'];
    // `HEAD:.env`와 `이름=파일`의 뒷부분도 파일입니다.
    const [first = '', ...rest] = item.slice(drive.length).split(/[:=]/);
    return [`${drive}${first}`, ...rest].filter((path) => path !== '');
  });
}

/** `--file=값`, `-C값`, `-Path:값`에 붙은 값입니다. */
function valueOf(option: string): string {
  const joined = /^-[^=:]*[=:](.*)$/s.exec(option)?.[1];
  if (joined !== undefined) return joined;
  return /^-[A-Za-z]((?:[\\/~.]|[A-Za-z]:[\\/]).*)$/s.exec(option)?.[1] ?? '';
}
