import {
  always,
  harmless,
  hasOption,
  isOption,
  onlyOptions,
  operands,
  type ProgramRule,
  type ProgramRules,
  sameRule,
  subcommands,
  unless,
} from './program-rule.js';
import type { Word } from './shell-command.js';

/** 기록을 보는 명령도 파일을 쓰거나 다른 프로그램을 실행하는 옵션이 있습니다. */
const viewing = unless(
  'overwrites',
  ['--output'],
  unless('hidden', ['--ext-diff', '--textconv', '--open-files-in-pager', '-O']),
);

/** 원격 저장소의 프로그램을 바꾸는 옵션입니다. */
const fetching = unless('hidden', ['--upload-pack', '--exec', '--config'], (args) =>
  args.some(({ text }) => text.includes('::')) ? 'hidden' : undefined,
);

const MESSAGE = /^(-[a-z]*m|--message|--author|--date|--grep|--format|--pretty)$/;

/** 커밋 메시지는 파일 위치가 아닙니다. */
const withMessage =
  (rule: ProgramRule): ProgramRule =>
  (args, scope) => {
    const messages = args.filter(
      ({ text }, index) =>
        /^--(message|author|date|grep|format|pretty)=/.test(text) ||
        (index > 0 && MESSAGE.test(args[index - 1]?.text ?? '')),
    );
    scope.text(...messages);
    return rule(
      args.filter((arg) => !messages.includes(arg)),
      scope,
    );
  };

const gitRules: ProgramRules = {
  ...sameRule(
    'status log show diff blame shortlog describe rev-parse rev-list ls-files ls-tree cat-file ' +
      'name-rev merge-base show-ref for-each-ref count-objects whatchanged cherry check-ignore grep',
    withMessage(viewing),
  ),
  ...sameRule('add init version', unless('unknown', ['--template'])),
  commit: withMessage(unless('unknown', ['--template', '-t'])),
  ...sameRule('fetch pull', fetching),
  clone: unless('hidden', ['-c', '-u'], (args, scope) => {
    const [source] = operands(args);
    return source && /^(https:\/\/|git@)/.test(source.text) ? fetching(args, scope) : 'unknown';
  }),
  ...sameRule(
    'merge cherry-pick revert',
    withMessage(unless('overwrites', ['--abort', '--quit', '--skip'])),
  ),
  rebase: unless('hidden', ['--exec', '-x'], unless('overwrites', ['--abort', '--quit', '--skip'])),
  switch: unless('overwrites', ['--force', '--discard-changes', '--force-create', '-f', '-C']),
  // 이름만 적으면 브랜치인지 파일인지 알 수 없고, 파일이면 고친 내용이 사라집니다.
  checkout: (args) => (args[0]?.text === '-b' && args.length <= 3 ? undefined : 'overwrites'),
  restore: (args) =>
    hasOption(args, '--staged', '-S') && !hasOption(args, '--worktree', '-W')
      ? undefined
      : 'overwrites',
  reset: unless('deletes', ['--hard', '--merge', '--keep']),
  rm: (args) => (hasOption(args, '--cached') ? undefined : 'deletes'),
  clean: (args) =>
    hasOption(args, '--dry-run', '-n') && !hasOption(args, '--force', '-f') ? undefined : 'deletes',
  mv: unless('overwrites', ['--force', '-f']),
  branch: unless('deletes', ['--delete', '--force', '-d', '-D', '-f', '-M', '-C']),
  tag: withMessage(unless('deletes', ['--delete', '--force', '-d', '-f'])),
  reflog: (args) =>
    args[0] === undefined || isOption(args[0]) || args[0].text === 'show' ? undefined : 'deletes',
  stash: (args, scope) => {
    const [first] = args;
    return first === undefined || isOption(first) ? undefined : stash(args, scope);
  },
  remote: (args) =>
    args.every((arg) => isOption(arg)) || args[0]?.text === 'get-url' ? undefined : 'system',
  push: always('publishes'),
  'send-email': always('sends'),
};

const stash = subcommands({
  ...sameRule('list show apply pop', harmless),
  push: withMessage(harmless),
  ...sameRule('drop clear', always('deletes')),
});

const runSubcommand = subcommands(gitRules);

export const git: ProgramRule = (args, scope) => {
  let index = 0;
  for (; index < args.length; index += 1) {
    const text = args[index]?.text ?? '';
    // `-c`는 설정을 바꿔 다른 프로그램을 실행할 수 있어 받지 않습니다.
    if (text === '-C') index += 1;
    else if (!/^(--no-pager|--version|--help)$/.test(text)) break;
  }
  const rest = args.slice(index);
  return rest[0] && isOption(rest[0]) ? 'unknown' : runSubcommand(rest, scope);
};

const reading = sameRule('view list status diff checks watch', harmless);
const PERSONAL_TOKEN = ['--show-token', '--web', '-w'];

/** GitHub의 내용을 보기만 하는 명령입니다. */
export const gh: ProgramRule = unless(
  'unknown',
  PERSONAL_TOKEN,
  subcommands({
    ...sameRule('pr issue run release repo workflow', (args, scope) =>
      subcommands(reading)(args, scope) === undefined && args.length > 0 ? undefined : 'publishes',
    ),
    search: (args, scope) => {
      scope.text(...args);
      return undefined;
    },
    api: (args, scope) => {
      const [path, ...rest] = args;
      // 값을 더하면 저절로 쓰는 요청이 됩니다.
      if (!path || isOption(path)) return 'publishes';
      const isReading = onlyOptions(/^(--jq|-q|--paginate|--slurp)(=|$)/)(rest, scope);
      if (isReading !== undefined) return 'publishes';
      scope.text(path, ...jqFilters(rest));
      return undefined;
    },
  }),
);

const jqFilters = (args: readonly Word[]) =>
  args.filter((_, index) => /^(--jq|-q)$/.test(args[index - 1]?.text ?? ''));
