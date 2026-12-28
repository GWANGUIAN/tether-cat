// 공식 Claude Code 실행 파일의 로그인을 TetherCat 전용 설정 폴더로 실행한다. 로그인은 사용자가 직접 한다.
import { spawnSync } from 'node:child_process';
import { agentEnv, claudeExecutable } from '../src/agent.js';
import { loadConfig } from '../src/config.js';

const env = agentEnv(loadConfig().claudeDir) as NodeJS.ProcessEnv;
const args = process.argv.includes('--status') ? ['auth', 'status'] : ['auth', 'login', '--claudeai'];
process.exit(spawnSync(claudeExecutable(), args, { env, stdio: 'inherit' }).status ?? 1);
