import { homedir, hostname } from 'node:os';
import { windowsPathRules } from '@tethercat/core';
import type { Platform } from '../platform.js';
import { realPathOf } from '../real-paths.js';
import { startConsoleLogin } from './console-login.js';

export const windows: Platform = {
  id: 'windows',
  pathRules: windowsPathRules,
  protectedFolders: (data) => ({
    system: [realPathOf(process.env['SystemRoot'] ?? 'C:\\Windows')],
    home: realPathOf(homedir()),
    personal: [],
    mounts: [],
    drives: [],
    data: realPathOf(data),
  }),
  computerName: hostname,
  claudeFile: 'claude.exe',
  login: { console: startConsoleLogin },
  prepareEnvironment: async () => {},
  releaseFile: 'windows',
  closeOnlyHides: false,
  messages: {
    encryptionUnavailable:
      'Windows의 암호화 기능을 쓸 수 없어 기기 키를 저장하지 않았습니다. PC를 다시 시작한 뒤 시도해 주세요.',
    folderDenied: '이 폴더를 볼 권한이 없습니다. PC에서 폴더의 권한을 확인해 주세요.',
    folderUnanswered: '폴더가 응답하지 않습니다. PC에서 폴더가 열리는지 확인해 주세요.',
  },
};
