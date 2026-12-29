import { ChoiceChips } from '@tethercat/ui';
import { useChatActions } from '../chat-actions.js';
import type { CardProps } from './card-props.js';

/** 누르면 사용자의 메시지로 보냅니다. 메시지가 대화에 나타나는 즉시 지난 선택지가 됩니다. */
export function ChoicesCardView({ card, isLatest }: CardProps<'choices'>) {
  const { sendText } = useChatActions();
  return (
    <ChoiceChips
      prompt={card.prompt}
      options={card.options.map(({ label }, index) => ({ id: String(index), label }))}
      disabled={!isLatest}
      onChoose={(id) => {
        const option = card.options[Number(id)];
        if (option) sendText(option.message);
      }}
    />
  );
}
