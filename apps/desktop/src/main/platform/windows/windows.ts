import { homedir, hostname } from 'node:os';
import { windowsPathRules } from '@tethercat/core';
import type { Platform } from '../platform.js';
import { realPathOf } from '../real-paths.js';
import { startConsoleLogin } from './console-login.js';
import { t } from '../../../messages/index.js';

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
    encryptionUnavailable: t('platform.device-key-wasnt-saved-because-windows'),
    folderDenied: t('platform.you-dont-have-permission'),
    folderUnanswered: t('platform.folder-isnt-responding-check'),
  },
};
