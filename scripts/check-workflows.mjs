// 공개 저장소에서 위험한 워크플로를 막습니다. 설치 파일을 Release나 Actions 결과물로 올리는 것,
// 외부 PR에 비밀 값을 여는 것, 요금이 붙는 실행 환경을 찾습니다. 규칙이 실제로 잡는지도 함께 시험합니다.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dir = resolve(import.meta.dirname, '../.github/workflows');
const freeRunners = ['ubuntu-latest', 'windows-latest', 'macos-latest'];
/** 배포할 때만 켜는 맥북입니다. 외부 코드가 실행되지 않게 PR에서 시작하는 워크플로에는 쓰지 않습니다. */
const macRunner = "${{ vars.MAC_RUNNER || 'macos-latest' }}";

/** 줄마다 찾습니다. */
const forbidden = [
  [
    /\b(pull_request_target|workflow_run)\b/,
    '외부 PR의 코드에 비밀 값이 열릴 수 있는 실행 조건입니다.',
  ],
  [/upload-artifact|upload-pages-artifact/, 'Actions 결과물은 누구나 받을 수 있습니다.'],
  [
    /gh release|\/releases\b.*(-X|--method)|(gh|github|upload)-release/i,
    'GitHub Release는 누구나 받을 수 있습니다.',
  ],
  [/(:\s*write\b|write-all)/, '워크플로에 쓰기 권한을 주지 않습니다.'],
  [/toJSON\(\s*secrets\s*\)|secrets\[/i, '비밀 값은 이름을 적어 하나씩 씁니다.'],
];

/** 주석을 뺀 줄입니다. 글자 수가 아니라 줄 번호만 맞으면 됩니다. */
const withoutComment = (line) => line.replace(/(^|\s)#.*$/, '');

/** `jobs:` 아래를 작업별로 나눕니다. 이 저장소의 형식(prettier, 두 칸 들여쓰기)만 다룹니다. */
function readJobs(lines) {
  const jobs = [];
  for (const line of lines.slice(lines.indexOf('jobs:') + 1)) {
    const name = /^ {2}([\w-]+):\s*$/.exec(line)?.[1];
    if (name) jobs.push({ name, text: '' });
    else if (jobs.length > 0) jobs.at(-1).text += `${line}\n`;
  }
  return jobs;
}

/** @returns {string[]} 문제 목록 */
function findProblems(source) {
  const lines = source.split(/\r?\n/).map(withoutComment);
  const problems = [];
  lines.forEach((line, index) => {
    for (const [pattern, reason] of forbidden) {
      if (pattern.test(line)) problems.push(`${index + 1}번째 줄: ${reason}`);
    }
    const action = /\buses:\s*(\S+)/.exec(line)?.[1];
    if (action && !action.startsWith('./') && !/@[0-9a-f]{40}$/.test(action)) {
      problems.push(`${index + 1}번째 줄: ${action}을 커밋 해시로 고정하지 않았습니다.`);
    }
  });
  const jobs = lines.includes('jobs:') ? readJobs(lines) : [];
  if (jobs.length === 0) problems.push('작업을 찾지 못했습니다.');
  // 작업 밖의 env에 두면 모든 작업에 열립니다.
  const header = lines.slice(0, lines.indexOf('jobs:')).join('\n');
  if (/\bsecrets\./.test(header)) problems.push('비밀 값을 작업 밖에서 씁니다.');
  if (!/^permissions:\s*\n {2}contents: read\s*$/m.test(header)) {
    problems.push('permissions를 contents: read로 정하지 않았습니다.');
  }
  for (const { name, text } of jobs) {
    if (/\bsecrets\./.test(text) && !/^ {4}environment: deploy\s*$/m.test(text)) {
      problems.push(`${name}: 비밀 값을 쓰는 작업은 environment: deploy여야 합니다.`);
    }
    const runner = /^ {4}runs-on:\s*(.*?)\s*$/m.exec(text)?.[1];
    if (runner === macRunner) {
      if (/\bpull_request\b/.test(header))
        problems.push(`${name}: PR의 코드를 맥북에서 실행합니다.`);
    } else if (runner !== undefined && !freeRunners.includes(runner)) {
      problems.push(`${name}: 무료 표준 실행 환경이 아닙니다(${runner}).`);
    }
  }
  return problems;
}

const sample = ({ on = 'push', permission = 'read', job = '', step = 'run: echo 1' }) =>
  `on: ${on}\npermissions:\n  contents: ${permission}\njobs:\n  a:\n    runs-on: ubuntu-latest\n${job}    steps:\n      - ${step}\n`;
const hash = 'a'.repeat(40);

const bad = {
  pull_request_target: sample({ on: 'pull_request_target' }),
  workflow_run: sample({ on: 'workflow_run' }),
  결과물: sample({ step: `uses: actions/upload-artifact@${hash}` }),
  Release: sample({ step: 'run: gh release create v1 app.exe' }),
  'Release 액션': sample({ step: `uses: softprops/action-gh-release@${hash}` }),
  '쓰기 권한': sample({ permission: 'write' }),
  '고정하지 않은 액션': sample({ step: 'uses: actions/checkout@v7' }),
  '환경 없는 비밀 값': sample({ step: 'run: echo ${{ secrets.TOKEN }}' }),
  '큰 실행 환경': sample({}).replace('ubuntu-latest', 'macos-latest-xlarge'),
  '직접 적은 맥북': sample({}).replace('ubuntu-latest', 'tethercat-mac'),
  'PR에서 쓰는 맥북': sample({ on: 'pull_request' }).replace('ubuntu-latest', () => macRunner),
};
const good = {
  기본: sample({ step: `uses: actions/checkout@${hash} # v7` }),
  '환경이 있는 비밀 값': sample({
    job: '    environment: deploy\n',
    step: 'run: echo ${{ secrets.TOKEN }}',
  }),
  '배포에서 쓰는 맥북': sample({}).replace('ubuntu-latest', () => macRunner),
};

const failures = [];
for (const [name, source] of Object.entries(bad)) {
  if (findProblems(source).length === 0) failures.push(`검사 규칙이 잡지 못했습니다: ${name}`);
}
for (const [name, source] of Object.entries(good)) {
  const problems = findProblems(source);
  if (problems.length > 0)
    failures.push(`검사 규칙이 잘못 잡았습니다: ${name} (${problems.join(' ')})`);
}
const files = readdirSync(dir).filter((name) => /\.ya?ml$/.test(name));
for (const file of files) {
  for (const problem of findProblems(readFileSync(join(dir, file), 'utf8'))) {
    failures.push(`${file}: ${problem}`);
  }
}
if (failures.length > 0) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log(`워크플로 ${files.length}개를 확인했습니다.`);
