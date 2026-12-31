import { AppErrorException, createAppError } from '@tethercat/protocol';
import { t } from '../../messages/index.js';

export const backupError = (message: string) =>
  new AppErrorException(createAppError('INVALID_INPUT', message));

/** 암호가 틀린 것과 파일이 바뀐 것은 구분할 수 없습니다. */
export const unreadableBackup = () => backupError(t('backup.couldnt-open-backup-check-password'));
