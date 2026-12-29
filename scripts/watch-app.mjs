// 설치한 PC 앱의 메모리와 중계 서버 연결을 1분마다 적습니다. 앱에는 영향을 주지 않습니다.
// 사용법: node scripts/watch-app.mjs [시간]   기본은 24시간. Ctrl+C로 멈춰도 그때까지의 요약을 보여 줍니다.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';

const INTERVAL_MS = 60_000;
const hours = Number(process.argv[2] ?? 24);
if (!(hours > 0)) {
  console.error('시간을 숫자로 적어 주세요.');
  process.exit(1);
}

// 내용이 아니라 프로세스 수, 메모리, 이어진 연결 수만 봅니다.
const probe = `
$p = @(Get-Process TetherCat -ErrorAction SilentlyContinue)
$c = @(Get-NetTCPConnection -State Established -RemotePort 443 -ErrorAction SilentlyContinue | Where-Object { $p.Id -contains $_.OwningProcess })
"$($p.Count),$([math]::Round(($p | Measure-Object WorkingSet64 -Sum).Sum / 1MB)),$($c.Count)"
`;

const directory = resolve(import.meta.dirname, '..', 'apps', 'desktop', 'release');
mkdirSync(directory, { recursive: true });
const file = join(directory, `watch-${new Date().toISOString().replaceAll(':', '-')}.csv`);
writeFileSync(file, 'time,processes,memoryMb,connections\n');

/** @type {{ processes: number; memory: number; connections: number }[]} */
const samples = [];
process.on('SIGINT', () => {
  summarize();
  process.exit(0);
});

console.log(`기록하는 중: ${file}`);
const end = Date.now() + hours * 3_600_000;
while (Date.now() < end) {
  const output = execFileSync('powershell.exe', ['-NoProfile', '-Command', probe], {
    encoding: 'utf8',
  });
  const [processes = 0, memory = 0, connections = 0] = output.trim().split(',').map(Number);
  samples.push({ processes, memory, connections });
  appendFileSync(file, `${new Date().toISOString()},${processes},${memory},${connections}\n`);
  await sleep(Math.min(INTERVAL_MS, Math.max(0, end - Date.now())));
}
summarize();

function summarize() {
  const running = samples.filter(({ processes }) => processes > 0);
  const memory = running.map((sample) => sample.memory);
  const tenth = Math.max(1, Math.floor(memory.length / 10));
  const average = (/** @type {number[]} */ values) =>
    Math.round(values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length));
  console.log(`측정 ${samples.length}번, 앱이 꺼져 있던 때 ${samples.length - running.length}번`);
  console.log(`연결이 없던 때 ${running.filter(({ connections }) => connections === 0).length}번`);
  console.log(
    `메모리: 처음 ${average(memory.slice(0, tenth))}MB, 마지막 ${average(memory.slice(-tenth))}MB, 최대 ${Math.max(0, ...memory)}MB`,
  );
}
