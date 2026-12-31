import { t } from '../messages/index.js';

/** 새 채팅에서 고르는 모델입니다. 값이 없으면 Claude가 권하는 모델을 씁니다. */
export const models = [
  {
    value: undefined,
    label: t('options.default'),
    description: t('options.model-claude-recommends'),
  },
  {
    value: 'opus',
    label: 'Opus',
    description: t('options.best-for-hard-tasks-uses'),
  },
  {
    value: 'sonnet',
    label: 'Sonnet',
    description: t('options.good-for-most-tasks'),
  },
  {
    value: 'haiku',
    label: 'Haiku',
    description: t('options.quick-for-simple-tasks'),
  },
] as const;
