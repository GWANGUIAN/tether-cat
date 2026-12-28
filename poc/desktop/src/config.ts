import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface Config {
  dataDir: string;
  /** Claude 로그인과 대화 기록 폴더 */
  claudeDir: string;
  port: number;
  /** 기본값은 LAN 전체. 테스트는 127.0.0.1만 사용한다. */
  bindHost: string;
  /** 에이전트가 방문하고 입력할 수 있는 도메인 (하위 도메인 포함) */
  allowedDomains: string[];
  model: string;
  maxTurns: number;
  inputTimeoutMs: number;
  headless: boolean;
  pcName: string;
}

// %APPDATA%는 패키지 앱 가상화의 영향을 받을 수 있어 홈 폴더 아래를 사용한다.
export function loadConfig(overrides: Partial<Config> = {}): Config {
  const dataDir = overrides.dataDir ?? process.env.TETHERCAT_DATA_DIR ?? path.join(os.homedir(), '.tethercat-poc');
  fs.mkdirSync(dataDir, { recursive: true });
  let file: Partial<Config> = {};
  const p = path.join(dataDir, 'config.json');
  if (fs.existsSync(p)) file = JSON.parse(fs.readFileSync(p, 'utf8'));
  return {
    claudeDir: path.join(dataDir, 'claude'),
    port: 8765,
    bindHost: '0.0.0.0',
    allowedDomains: ['practice.expandtesting.com'],
    model: 'claude-sonnet-5-6',
    maxTurns: 40,
    inputTimeoutMs: 10 * 60_000,
    headless: false,
    pcName: os.hostname(),
    ...file,
    ...overrides,
    dataDir,
  };
}
