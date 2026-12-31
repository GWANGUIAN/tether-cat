import { tr } from '@tethercat/i18n';
import { AppErrorException, createAppError } from '@tethercat/protocol';

export const backupError = (message: string) =>
  new AppErrorException(createAppError('INVALID_INPUT', message));

/** 암호가 틀린 것과 파일이 바뀐 것은 구분할 수 없습니다. */
export const unreadableBackup = () =>
  backupError(
    tr(
      '백업을 열지 못했습니다. 암호가 맞는지, 파일이 손상되지 않았는지 확인해 주세요.',
      'Couldn’t open the backup. Check the password and that the file isn’t damaged.',
    ),
  );
