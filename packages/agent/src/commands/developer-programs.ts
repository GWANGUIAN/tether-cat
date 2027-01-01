import { gh, git } from './git-rules.js';
import { scanInlineCode } from './inline-code.js';
import {
  always,
  type CallScope,
  harmless,
  hasOption,
  isOption,
  lookUp,
  onlyOptions,
  operands,
  type ProgramRule,
  type ProgramRules,
  riskyTask,
  sameRule,
  subcommands,
  unless,
} from './program-rule.js';
import type { CareReason } from './care-reason.js';
import type { Word } from './shell-command.js';

/** 작업의 이름만 보고 위험한지 정하는 도구입니다. */
const tasks: ProgramRule = (args) => riskyTask(args);

/** 프로젝트에 설치해 쓰는 개발 도구입니다. `npx`로도 실행합니다. */
export const projectTools: ProgramRules = {
  ...sameRule(
    'tsc eslint oxlint prettier biome stylelint vitest jest mocha ava tap c8 knip madge depcruise ' +
      'rollup esbuild tsup swc babel sass postcss tailwindcss svelte-check vue-tsc astro-check attw publint playwright cypress',
    harmless,
  ),
  ...sameRule('vite next nuxt astro webpack parcel storybook turbo nx lerna', tasks),
  ...sameRule('tsx ts-node', (args, scope) => scriptFile(args, scope)),
};

/** 작업 폴더의 스크립트를 실행합니다. 옵션은 뜻을 모두 알 수 없어 받지 않습니다. */
const scriptFile: ProgramRule = ([script]) => {
  if (!script || script.text === '-') return 'hidden';
  return isOption(script) ? 'unknown' : riskyTask([script]);
};

function inlineCode(code: string, scope: CallScope): CareReason | undefined {
  const { care, paths } = scanInlineCode(code);
  scope.mentions(paths);
  return care;
}

/** 명령에 적은 코드나 표준 입력으로 넘긴 코드, 작업 폴더의 스크립트를 실행합니다. */
const interpreter =
  (evaluates: RegExp, flags: RegExp, others?: ProgramRule): ProgramRule =>
  (args, scope) => {
    const index = args.findIndex(({ text }) => !flags.test(text));
    const first = args[index];
    if (!first || first.text === '-') {
      if (args.length > 0 && !first && args.some(({ text }) => /^(-v|-V|--version)$/.test(text))) {
        return undefined;
      }
      return scope.stdin === undefined ? 'hidden' : inlineCode(scope.stdin, scope);
    }
    if (evaluates.test(first.text)) {
      const code = args[index + 1];
      if (!code || code.isDynamic) return 'hidden';
      scope.text(code);
      return inlineCode(code.text, scope);
    }
    const rest = args.slice(index);
    return others && isOption(first) ? others(rest, scope) : scriptFile(rest, scope);
  };

const pip = subcommands({
  ...sameRule('list show freeze check', harmless),
  install: unless(
    'unknown',
    [
      '--index-url',
      '--extra-index-url',
      '--find-links',
      '--trusted-host',
      '--global-option',
      '-i',
      '-f',
    ],
    (args) => (args.some(({ text }) => text.includes('://')) ? 'unknown' : undefined),
  ),
  uninstall: always('deletes'),
});

const pythonModules: ProgramRules = {
  ...sameRule(
    'pytest unittest venv black ruff mypy flake8 isort compileall json.tool build',
    harmless,
  ),
  pip,
};

const python = interpreter(
  /^-c$/,
  /^(-[uBVsE]|-v|--version)$/,
  ([option, module, ...rest], scope) => {
    if (option?.text !== '-m' || !module) return 'unknown';
    const rule = lookUp(pythonModules, module.text);
    return rule ? rule(rest, scope) : 'unknown';
  },
);

const node = interpreter(
  /^(-e|-p|-pe|--eval|--print)$/,
  /^(-v|--version|--no-warnings|--enable-source-maps|--experimental-strip-types)$/,
  onlyOptions(/^(--test(-[\w-]+)?|--check|-c|--watch)(=|$)/),
);

/** 스크립트 이름을 명령처럼 바로 쓸 수 있는 도구에서, 다른 프로그램의 이름일 수 없는 것입니다. */
const SCRIPT_NAME =
  /^(check|test|build|lint|format|typecheck|type-check|e2e|dev|start|coverage)([:.-][\w:.-]+)?$/;
/** 바로 뒤에 값이 오는 옵션입니다. */
const TAKES_VALUE = /^(--filter|-F|-C|--dir|--prefix|--workspace|--cwd)$/;
const LEADING_FLAG =
  /^(-r|--recursive|--silent|-s|--if-present|--workspaces|--version|-v|--help)$|^--(filter|workspace|dir|prefix|cwd)=/;

const registryOptions = [
  '--global',
  '-g',
  '--location',
  '--registry',
  '--script-shell',
  '--node-options',
  '--call',
  '-c',
  '--package',
  '-p',
];

const installing = unless('system', registryOptions, (args) =>
  args.some(({ text }) => /:\/\/|^git|^file:|^link:/.test(text)) ? 'unknown' : undefined,
);

const runScript: ProgramRule = (args) => riskyTask(operands(args).slice(0, 1));

const runTool: ProgramRule = (args, scope) => {
  const words = args[0]?.text === '--' ? args.slice(1) : args;
  const [name, ...rest] = words.filter(
    ({ text }, index) => index > 0 || !/^(-y|--yes)$/.test(text),
  );
  const rule = name && lookUp(projectTools, name.text);
  return rule ? rule(rest, scope) : 'unknown';
};

const packageManagerRules: ProgramRules = {
  ...sameRule('install i ci add update up upgrade dedupe rebuild', installing),
  ...sameRule('run run-script', runScript),
  ...sameRule('t start', harmless),
  ...sameRule('ls list outdated why explain audit view info pack root bin licenses', (args) =>
    hasOption(args, '--fix') ? 'unknown' : undefined,
  ),
  ...sameRule('exec x', runTool),
  ...sameRule('remove rm uninstall un', unless('system', registryOptions)),
  ...sameRule('publish unpublish deploy deprecate dist-tag access owner', always('publishes')),
  ...sameRule('login logout adduser token config set', always('system')),
};

const packageManager: ProgramRule = (args, scope) => {
  let index = 0;
  for (; index < args.length; index += 1) {
    const text = args[index]?.text ?? '';
    if (TAKES_VALUE.test(text)) index += 1;
    // pnpm의 `-w`는 값이 없고 npm의 `-w`는 값이 있습니다. 헷갈리면 모르는 일이 되어 묻습니다.
    else if (text !== '-w' && !LEADING_FLAG.test(text)) break;
  }
  const [task, ...rest] = args.slice(index);
  if (!task) return undefined;
  if (SCRIPT_NAME.test(task.text)) return riskyTask([task]);
  const rule = lookUp(packageManagerRules, task.text);
  // pnpm과 yarn은 스크립트를 이름만으로도 실행합니다.
  return rule ? rule(rest, scope) : (riskyTask([task]) ?? 'unknown');
};

const goRules = subcommands({
  ...sameRule(
    'test vet fmt list version mod doc get',
    unless('hidden', ['-exec', '-toolexec', '-vettool']),
  ),
  ...sameRule('build run', unless('hidden', ['-exec', '-toolexec'])),
  env: unless('system', ['-w', '-u']),
});

/** 운영체제와 셸이 달라도 같은 개발 도구입니다. */
export const developerPrograms: ProgramRules = {
  ...projectTools,
  git,
  gh,
  ...sameRule('npm pnpm yarn bun', packageManager),
  ...sameRule('npx bunx', runTool),
  node,
  ...sameRule('python python3 py', python),
  ...sameRule('pip pip3', pip),
  ...sameRule('pytest ruff black mypy flake8 isort', harmless),
  ...sameRule('ruby perl php', (args, scope) =>
    /^(-v|--version)$/.test(args[0]?.text ?? '') ? undefined : scriptFile(args, scope),
  ),
  ...sameRule('java javac', onlyOptions(/^(-version|--version|-jar|-cp|-classpath|-d)$/)),
  ...sameRule('make gmake just ninja gradle gradlew mvn mvnw rake', (args) =>
    // `SHELL=…`처럼 실행할 프로그램을 바꿀 수 있습니다.
    args.some(({ text }) => /=|:/.test(text.replace(/^-D[\w.]+=/, '')))
      ? 'unknown'
      : riskyTask(args),
  ),
  cargo: unless(
    'hidden',
    ['--config'],
    subcommands({
      ...sameRule(
        'build b test t check c clippy fmt run r add doc tree update bench new init',
        harmless,
      ),
      publish: always('publishes'),
      clean: always('deletes'),
    }),
  ),
  go: goRules,
  dotnet: (args, scope) =>
    args[0] && isOption(args[0])
      ? onlyOptions(/^--(version|info|list-sdks|list-runtimes)$/)(args, scope)
      : subcommands(sameRule('build test restore run format new list', harmless))(args, scope),
  ...sameRule(
    'flutter dart',
    subcommands(sameRule('analyze test build format doctor run', harmless)),
  ),
  ...sameRule('cmake', unless('unknown', ['-E', '-P'], tasks)),
  ...sameRule('ctest rustc gcc g++ clang clang++ swiftc', unless('hidden', ['-B', '--config'])),
  docker: (args, scope) =>
    subcommands(sameRule('ps images logs version info inspect', harmless))(args, scope) ===
    undefined
      ? undefined
      : 'system',
  ...sameRule('which where', (args, scope) => {
    scope.text(...args.filter((arg: Word) => !isOption(arg)));
    return undefined;
  }),
  ffprobe: harmless,
  curl: (args, scope) => curl(args, scope),
  ffmpeg: (args, scope) => {
    if (hasOption(args, '-y')) return 'overwrites';
    const output = args.at(-1);
    if (output && !isOption(output)) scope.creates(output);
    return undefined;
  },
};

const isUrl = ({ text }: Word) => /^https?:\/\//.test(text);

/** 주소의 내용을 받기만 합니다. 로그인 값, 데이터, 설정 파일을 넘기는 옵션은 받지 않습니다. */
const curl: ProgramRule = (args, scope) => {
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg) break;
    const value = args[index + 1];
    if (/^(-[sSLfIk]*o|--output)$/.test(arg.text) && value) {
      scope.creates(value);
      index += 1;
    } else if (
      /^(-m|--max-time|--connect-timeout|--retry|-w|--write-out)$/.test(arg.text) &&
      value
    ) {
      if (/^@|%output/.test(value.text)) return 'unknown';
      scope.text(value);
      index += 1;
    } else if (isUrl(arg)) {
      scope.text(arg);
      if (arg.isDynamic) return 'sends';
    } else if (
      !/^(-[sSLfIi]+|--silent|--show-error|--location|--fail|--head|--include|--compressed|--version)$/.test(
        arg.text,
      )
    ) {
      return 'sends';
    }
  }
  return undefined;
};

/** 이름만으로 묻는 이유를 알 수 있는 프로그램입니다. 표에 없으면 모르는 프로그램이라고 알립니다. */
export const carefulPrograms: ProgramRules = {
  ...sameRule('rm rmdir unlink shred del erase rd srm trash truncate dd', always('deletes')),
  ...sameRule('ssh scp sftp rsync ftp nc ncat netcat telnet mail sendmail wget', always('sends')),
  ...sameRule(
    'vercel netlify wrangler firebase aws gcloud az terraform kubectl helm heroku fly flyctl twine',
    always('publishes'),
  ),
  ...sameRule(
    'sudo su doas runas reg regedit sc net netsh schtasks crontab at launchctl systemctl service ' +
      'shutdown reboot halt kill pkill killall taskkill chmod chown chgrp icacls takeown attrib setx ' +
      'winget choco scoop brew apt apt-get yum dnf pacman port defaults diskpart format mkfs mount ' +
      'umount security cmdkey certutil msiexec wmic bcdedit',
    always('system'),
  ),
  ...sameRule(
    'osascript xdotool cliclick autohotkey ahk open start explorer xdg-open',
    always('screen'),
  ),
  ...sameRule(
    'eval exec source . cmd powershell pwsh sh bash zsh dash ksh fish wsl xargs env nohup parallel ' +
      'rundll32 mshta wscript cscript regsvr32',
    always('hidden'),
  ),
};
