import { developerPrograms } from './developer-programs.js';
import {
  harmless,
  hasOption,
  isOption,
  onlyOptions,
  operands,
  type ProgramRule,
  type ProgramRules,
  riskyTask,
  sameRule,
  unless,
} from './program-rule.js';
import type { Word } from './shell-command.js';

/** 모든 인자가 글입니다. */
const textOnly: ProgramRule = (args, scope) => {
  scope.text(...args);
  return undefined;
};

/** 첫 인자가 파일이 아니라 찾을 글입니다. */
const searching: ProgramRule = (args, scope) => {
  const patterns = args.filter(
    (arg, index) =>
      /^(-e|--regexp|-g|--glob|--iglob|-t|--type)$/.test(args[index - 1]?.text ?? '') ||
      /^--(regexp|glob|iglob|include|exclude|exclude-dir|type)=/.test(arg.text),
  );
  const first = args.find((arg) => !isOption(arg));
  scope.text(...patterns);
  if (first && !hasOption(args, '-e', '--regexp', '-f', '--file', '--files')) scope.text(first);
  return undefined;
};

/** 줄을 고르거나 바꿔 보여 주기만 하는 `sed` 식입니다. 파일을 쓰거나 명령을 실행하는 식은 받지 않습니다. */
const SAFE_SED =
  /^(\d+|\$|\/[^/]*\/)?(,(\d+|\$|\/[^/]*\/))?([pdq=]|s([/|#,])(?:(?!\5)[^\\]|\\.)*\5(?:(?!\5)[^\\]|\\.)*\5[gpiI\d]*)$/;

const sed: ProgramRule = (args, scope) => {
  if (hasOption(args, '--in-place', '-i')) return 'overwrites';
  if (
    args.some(
      (arg) => isOption(arg) && !/^(-[nErsuz]+|--quiet|--regexp-extended|-e)$/.test(arg.text),
    )
  ) {
    return 'unknown';
  }
  const marked = args.filter((_, index) => args[index - 1]?.text === '-e');
  const scripts = marked.length > 0 ? marked : operands(args).slice(0, 1);
  scope.text(...scripts);
  return scripts.every(
    ({ text, isDynamic }) =>
      !isDynamic && text.split(/\s*;\s*/).every((part) => SAFE_SED.test(part)),
  )
    ? undefined
    : 'unknown';
};

const awk: ProgramRule = (args, scope) => {
  const index = args.findIndex(
    (arg, at) => !isOption(arg) && !/^(-F|-v)$/.test(args[at - 1]?.text ?? ''),
  );
  const script = args[index];
  if (
    !script ||
    script.isDynamic ||
    hasOption(args.slice(0, index), '-f', '-i', '-l', '-E', '--file')
  ) {
    return 'unknown';
  }
  scope.text(script, ...args.slice(0, index));
  // `>`는 비교일 수도 있지만 파일에 쓰는 기호이기도 합니다.
  return /system|getline|[|>@]|ENVIRON/.test(script.text) ? 'unknown' : undefined;
};

const find: ProgramRule = (args, scope) => {
  if (args.some(({ text }) => text === '-delete')) return 'deletes';
  if (
    args.some(({ text }) =>
      /^-(exec|ok|execdir|okdir|fprint|fprintf|fprint0|fls|files0-from)$/.test(text),
    )
  ) {
    return 'hidden';
  }
  scope.text(
    ...args.filter((_, index) =>
      /^-i?(name|path|regex|wholename)$/.test(args[index - 1]?.text ?? ''),
    ),
  );
  return undefined;
};

/** 마지막 인자에 만듭니다. */
const copying: ProgramRule = (args, scope) => {
  const paths = operands(args);
  const target = paths.at(-1);
  if (!target || paths.length < 2) return 'unknown';
  scope.creates(target);
  return undefined;
};

const shellScript: ProgramRule = ([script]) =>
  script && !isOption(script) ? riskyTask([script]) : 'hidden';

const tar: ProgramRule = (args, scope) => {
  const [mode, archive] = args;
  if (/^-?[zjJv]*t[zjJv]*f$/.test(mode?.text ?? '') && args.length === 2) return undefined;
  if (!/^-?[zjJv]*c[zjJv]*f$/.test(mode?.text ?? '') || !archive) return 'overwrites';
  scope.creates(archive);
  return onlyOptions(/^(--exclude=.*|-C)$/)(args.slice(2), scope);
};

export const bashPrograms: ProgramRules = {
  ...developerPrograms,
  ...sameRule(
    'ls cat head tail wc file stat du df pwd diff cmp cut tr nl rev tac basename dirname ' +
      'realpath readlink md5sum sha1sum sha256sum shasum cksum od hexdump strings column ' +
      'type whoami uname uptime true false test [ sleep seq mkdir touch ps free jobs wait comm join ' +
      'paste fold expand unexpand',
    harmless,
  ),
  ...sameRule('tree base64', unless('overwrites', ['-o', '--output'])),
  ...sameRule('echo printf', textOnly),
  ...sameRule('grep egrep fgrep', searching),
  rg: unless('hidden', ['--pre', '--hostname-bin', '--search-zip', '-z'], searching),
  fd: unless('hidden', ['--exec', '--exec-batch', '-x', '-X'], searching),
  sort: unless('overwrites', ['--output', '-o'], unless('hidden', ['--compress-program'])),
  // 두 번째 인자에 결과를 씁니다.
  ...sameRule('uniq xxd', (args) => (operands(args).length > 1 ? 'overwrites' : undefined)),
  date: unless('system', ['--set', '-s'], (args, scope) => {
    scope.text(...args);
    // 그 밖의 인자는 PC의 시각을 바꿉니다.
    const isShowing = (arg: Word, index: number) =>
      isOption(arg) ||
      arg.text.startsWith('+') ||
      /^(-d|--date)$/.test(args[index - 1]?.text ?? '');
    return args.every(isShowing) ? undefined : 'system';
  }),
  jq: unless('unknown', ['--from-file', '-f', '-L'], (args, scope) => {
    const [filter] = operands(args);
    if (filter) scope.text(filter);
    // 환경 변수에는 로그인 값이 있을 수 있습니다.
    const isReadingMore = args.some(({ text }) => /\benv\b|\$ENV|\b(include|import)\b/.test(text));
    return isReadingMore ? 'unknown' : undefined;
  }),
  sed,
  ...sameRule('awk gawk', awk),
  find,
  ...sameRule('cp mv', copying),
  tee: (args, scope) => {
    if (hasOption(args, '--append', '-a')) return undefined;
    scope.creates(...operands(args));
    return undefined;
  },
  tar,
  unzip: (args) => (args[0]?.text === '-l' ? undefined : 'overwrites'),
  ...sameRule('sh bash zsh', shellScript),
  ...sameRule('cd pushd', ([folder, ...rest], scope) => {
    // 인자 없이 쓰거나 `-`를 쓰면 어디로 가는지 알 수 없습니다.
    if (!folder || isOption(folder) || folder.text === '-' || rest.length > 0) return 'outside';
    scope.enters(folder);
    return undefined;
  }),
  timeout: ([limit, ...command], scope) =>
    limit && /^\d+[smh]?$/.test(limit.text) ? scope.runs(command) : 'unknown',
  time: (args, scope) => scope.runs(args),
};
