import { t } from '../messages/index.js';

/** 명령을 묻지 않고 실행하지 않는 이유입니다. */
export type CareReason =
  | 'deletes'
  | 'overwrites'
  | 'publishes'
  | 'task'
  | 'sends'
  | 'system'
  | 'screen'
  | 'outside'
  | 'sensitive'
  | 'hidden'
  | 'unknown';

export const describeCare = (reason: CareReason): string => {
  switch (reason) {
    case 'deletes':
      return t('commands.deletes');
    case 'overwrites':
      return t('commands.overwrites');
    case 'publishes':
      return t('commands.publishes');
    case 'task':
      return t('commands.task');
    case 'sends':
      return t('commands.sends');
    case 'system':
      return t('commands.system');
    case 'screen':
      return t('commands.screen');
    case 'outside':
      return t('commands.outside');
    case 'sensitive':
      return t('commands.sensitive');
    case 'hidden':
      return t('commands.hidden');
    case 'unknown':
      return t('commands.unknown');
  }
};
