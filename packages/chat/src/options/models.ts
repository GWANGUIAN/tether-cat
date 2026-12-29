/** 새 채팅에서 고르는 모델입니다. 값이 없으면 Claude가 권하는 모델을 씁니다. */
export const models = [
  { value: undefined, label: '기본', description: 'Claude가 권하는 모델' },
  { value: 'opus', label: 'Opus', description: '어려운 일에 알맞고 한도를 많이 써요' },
  { value: 'sonnet', label: 'Sonnet', description: '대부분의 일에 알맞아요' },
  { value: 'haiku', label: 'Haiku', description: '간단한 일을 빠르게 해요' },
] as const;
