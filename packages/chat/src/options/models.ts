import { tr } from '@tethercat/protocol';

/** 새 채팅에서 고르는 모델입니다. 값이 없으면 Claude가 권하는 모델을 씁니다. */
export const models = [
  {
    value: undefined,
    label: tr('기본', 'Default'),
    description: tr('Claude가 권하는 모델', 'The model Claude recommends'),
  },
  {
    value: 'opus',
    label: 'Opus',
    description: tr(
      '어려운 일에 알맞고 한도를 많이 써요',
      'Best for hard tasks; uses more of your limit',
    ),
  },
  {
    value: 'sonnet',
    label: 'Sonnet',
    description: tr('대부분의 일에 알맞아요', 'Good for most tasks'),
  },
  {
    value: 'haiku',
    label: 'Haiku',
    description: tr('간단한 일을 빠르게 해요', 'Quick for simple tasks'),
  },
] as const;
