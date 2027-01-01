import type { CareReason } from './care-reason.js';
import type { Word } from './shell-command.js';

/** 명령 하나를 확인하는 동안 규칙이 알아낸 것을 모읍니다. */
export interface CallScope {
  /** 명령에 직접 적어 표준 입력으로 넘긴 글입니다. */
  stdin: string | undefined;
  /** 파일 위치가 아닌 글입니다. 나머지 인자는 모두 작업 폴더 안인지 확인합니다. */
  text(...words: readonly Word[]): void;
  /** 이 위치에 파일을 만듭니다. 이미 있으면 묻습니다. */
  creates(...words: readonly Word[]): void;
  /** 이 폴더로 옮겨 갑니다. */
  enters(word: Word): void;
  /** 다른 프로그램을 대신 실행합니다. */
  runs(words: readonly Word[]): CareReason | undefined;
  /** 코드에 적힌 파일 위치입니다. */
  mentions(paths: readonly string[]): void;
}

/** 프로그램 하나의 규칙입니다. 묻지 않아도 되면 아무것도 돌려주지 않습니다. */
export type ProgramRule = (args: readonly Word[], scope: CallScope) => CareReason | undefined;
export type ProgramRules = Readonly<Record<string, ProgramRule>>;

/** 인자에 적힌 파일만 확인하면 되는 프로그램입니다. */
export const harmless: ProgramRule = () => undefined;

export const isOption = ({ text }: Word): boolean => text.startsWith('-') && text !== '-';
export const operands = (args: readonly Word[]): Word[] => args.filter((arg) => !isOption(arg));

/**
 * 옵션을 썼는지 봅니다. `--out`처럼 줄여 쓰거나 `-xo`처럼 붙여 쓴 것도 찾습니다. 헷갈리면 쓴 것으로 봅니다.
 */
export function hasOption(args: readonly Word[], ...options: readonly string[]): boolean {
  return args.some(({ text }) => {
    if (!text.startsWith('-')) return false;
    const given = text.split('=', 1)[0] ?? '';
    return options.some((option) => {
      if (option.startsWith('--')) return given.length > 2 && option.startsWith(given);
      // `-exec`처럼 붙임표 하나에 낱말이 오는 프로그램도 있습니다.
      if (option.length > 2) return given === option;
      return /^-[^-]/.test(given) && given.includes(option.slice(1));
    });
  });
}

/** 이 옵션이 있으면 묻습니다. */
export const unless =
  (reason: CareReason, options: readonly string[], rule: ProgramRule = harmless): ProgramRule =>
  (args, scope) =>
    hasOption(args, ...options) ? reason : rule(args, scope);

/** 이 옵션만 받습니다. 나머지 옵션이 있으면 묻습니다. */
export const onlyOptions =
  (pattern: RegExp, rule: ProgramRule = harmless): ProgramRule =>
  (args, scope) =>
    args.some((arg) => isOption(arg) && !pattern.test(arg.text)) ? 'unknown' : rule(args, scope);

/** 첫 인자로 할 일을 고르는 프로그램입니다. 표에 없는 일은 묻습니다. */
export const subcommands =
  (rules: ProgramRules): ProgramRule =>
  ([first, ...rest], scope) => {
    if (!first) return undefined;
    const rule = lookUp(rules, first.text);
    return rule ? rule(rest, scope) : 'unknown';
  };

export const lookUp = (rules: ProgramRules, name: string): ProgramRule | undefined =>
  Object.hasOwn(rules, name) ? rules[name] : undefined;

/** 이름마다 같은 규칙을 씁니다. */
export const sameRule = (names: string, rule: ProgramRule): ProgramRules =>
  Object.fromEntries(names.split(/\s+/).map((name) => [name, rule]));

export const always =
  (reason: CareReason): ProgramRule =>
  () =>
    reason;

const RISKY_WORDS =
  'deploy|publish|release|push|ship|upload|submit|send|promote|clean|reset|drop|prune|delete|remove|' +
  'destroy|purge|wipe|uninstall|migrate|rollback|login|logout';
/** `db:reset`, `predeploy`, `buildAndDeploy`에서 찾습니다. */
const RISKY_TASK = new RegExp(`(^|[^a-z])(pre|post)?(${RISKY_WORDS})`, 'i');
const RISKY_CAMEL = new RegExp(
  `[a-z](${RISKY_WORDS.replace(/\b[a-z]/g, (letter) => letter.toUpperCase())})`,
);

/** 밖에 반영하거나 지우는 일로 보이는 이름입니다. 스크립트와 작업의 이름에 씁니다. */
export const riskyTask = (names: readonly Word[]): CareReason | undefined =>
  names.some(({ text }) => {
    const name = text.split(/[\\/]/).at(-1) ?? '';
    return RISKY_TASK.test(name) || RISKY_CAMEL.test(name);
  })
    ? 'task'
    : undefined;
