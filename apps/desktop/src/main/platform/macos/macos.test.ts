// 실제 macOS의 폴더와 셸로 확인하므로 맥에서만 실행합니다.
import { spawn } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { LoginCommand } from '@tethercat/agent';
import { checkFolder, macPathRules } from '@tethercat/core';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { startBrowserLogin } from './browser-login.js';
import { macos } from './macos.js';
import { readShellPath } from './shell-path.js';
import { loginScript } from './terminal-login.js';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'tethercat-macos-')));
afterAll(() => rmSync(root, { recursive: true, force: true }));

function writeProgram(name: string, script: string): string {
  const file = join(root, name);
  writeFileSync(file, `#!/bin/sh\n${script}\n`);
  chmodSync(file, 0o700);
  return file;
}
const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe.runIf(process.platform === 'darwin')('맥의 폴더 보호', () => {
  const folders = macos.protectedFolders(join(homedir(), '.tethercat'));
  const check = (path: string) => checkFolder(realpathSync.native(path), folders, macPathRules);

  it('링크, 대소문자, 다른 표기로도 막을 폴더를 등록할 수 없습니다', () => {
    const link = join(root, '설정'.normalize('NFD'));
    symlinkSync('/etc', link);
    const blocked = [
      '/',
      '/tmp',
      '/private/tmp',
      '/etc',
      '/var',
      '/usr/bin',
      '/Library',
      '/library',
      '/System',
      '/System/Volumes/Data',
      `/System/Volumes/Data${homedir()}`,
      '/Applications',
      '/Volumes',
      '/Volumes/Macintosh HD',
      '/Users',
      homedir(),
      join(homedir(), 'Library'),
      join(homedir(), 'library'),
      `/.nofollow${homedir()}/Library`,
      link,
      join(root, '설정'.normalize('NFC')),
    ].filter(existsSync);
    expect(blocked.length).toBeGreaterThan(15);
    expect(blocked.filter((path) => check(path) === undefined)).toEqual([]);
  });

  it('사용자 폴더 안의 평범한 폴더는 등록할 수 있습니다', () => {
    expect(checkFolder(join(homedir(), 'work'), folders, macPathRules)).toBeUndefined();
  });
});

describe.runIf(process.platform === 'darwin')('맥의 Claude 로그인', () => {
  const pidFile = join(root, 'login-pid');
  const command = (script: string): LoginCommand => ({
    executable: writeProgram("it's claude", script),
    args: ['auth', 'login'],
    env: { PATH: '/usr/bin:/bin', CLAUDE_CONFIG_DIR: join(root, "data's") },
  });

  it('로그인이 끝난 결과를 알리고, 취소하면 실행 파일까지 끝냅니다', async () => {
    expect(await startBrowserLogin(command('exit 0')).finished).toBe(true);
    expect(await startBrowserLogin(command('exit 3')).finished).toBe(false);
    const login = startBrowserLogin(command(`echo $$ > '${pidFile}'; exec sleep 60`));
    await vi.waitFor(() => expect(readFileSync(pidFile, 'utf8').trim()).not.toBe(''));
    const pid = Number(readFileSync(pidFile, 'utf8'));
    expect(isRunning(pid)).toBe(true);
    login.cancel();
    expect(await login.finished).toBe(false);
    await vi.waitFor(() => expect(isRunning(pid)).toBe(false));
  });

  it('터미널의 다른 Claude 설정을 빼고, 결과만 파일에 남깁니다', async () => {
    const seen = join(root, 'seen');
    const files = { pid: join(root, 'pid'), exit: join(root, 'exit') };
    const script = loginScript(command(`/usr/bin/env > '${seen}'; echo "$@" >> '${seen}'`), files);
    const file = writeProgram('login.command', script);
    const child = spawn(file, {
      env: {
        PATH: '/usr/bin:/bin',
        TERM: 'dumb',
        CLAUDE_CODE_OAUTH_TOKEN: 'other-token',
        anthropic_api_key: 'other-key',
        CLAUDE_CONFIG_DIR: 'other-folder',
      },
      stdio: 'ignore',
    });
    await new Promise((resolve) => child.once('exit', resolve));
    const env = readFileSync(seen, 'utf8');
    expect(env).not.toMatch(/other-/);
    expect(env).toContain(`CLAUDE_CONFIG_DIR=${join(root, "data's")}\n`);
    expect(env).toContain('\nauth login\n');
    expect(readFileSync(files.exit, 'utf8').trim()).toBe('0');
    expect(Number(readFileSync(files.pid, 'utf8'))).toBe(child.pid);
  });
});

describe.runIf(process.platform === 'darwin')('셸의 PATH', () => {
  it('셸 설정이 다른 글을 출력해도 PATH만 읽고, 이상하면 쓰지 않습니다', async () => {
    const run = 'shift; /bin/sh -c "$1"';
    expect(
      await readShellPath(
        writeProgram('shell', `echo 환영합니다; export PATH=/opt/a:/bin; ${run}`),
      ),
    ).toBe('/opt/a:/bin');
    expect(await readShellPath(writeProgram('shell', 'exit 1'))).toBeUndefined();
    expect(await readShellPath(join(root, 'missing'))).toBeUndefined();
  });
});
