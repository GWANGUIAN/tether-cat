import { errorMessage } from '../errors.js';
import { tr } from '@tethercat/i18n';
import { formatMyInfo, type MyInfoItem, myInfoLabels, readMyInfo } from '@tethercat/protocol';
import { Button, TextField } from '@tethercat/ui';
import { type ComponentProps, type SubmitEvent, useState } from 'react';

export interface MyInfoFormProps {
  item: MyInfoItem;
  value: string | undefined;
  isOnline: boolean;
  /** 값을 어디에 보관하는지와 이 기기에서 주의할 점입니다. */
  notes: readonly string[];
  onSave: (value: string) => Promise<void>;
  onDelete: () => void;
  onCancel: () => void;
}

interface FieldText {
  hint: string;
  invalid: string;
  input: Pick<ComponentProps<'input'>, 'type' | 'inputMode'>;
}

const texts: Record<MyInfoItem, FieldText> = {
  name: {
    hint: tr('예: 홍길동', 'e.g. Alex Kim'),
    invalid: tr('이름을 글자로 두 자 이상 적어 주세요.', 'Enter a name with at least two letters.'),
    input: { type: 'text' },
  },
  phone: {
    hint: tr(
      '예: 010-1234-5678. 외국 번호는 +와 국가 번호부터 적어 주세요.',
      'e.g. +1 415 555 0132. Start with + and the country code, or enter a Korean number as is.',
    ),
    invalid: tr(
      '전화번호가 맞는지 확인해 주세요. 예: 010-1234-5678',
      'Check the phone number. e.g. +1 415 555 0132',
    ),
    input: { type: 'tel', inputMode: 'tel' },
  },
  birthDate: {
    hint: tr('숫자 8자리로 적어 주세요. 예: 19900517', 'Enter 8 digits, year first. e.g. 19900517'),
    invalid: tr(
      '실제로 있는 지난 날짜를 적어 주세요. 예: 19900517',
      'Enter a real date in the past. e.g. 19900517',
    ),
    input: { type: 'text', inputMode: 'numeric' },
  },
};

/** 저장하기 전에 무엇에 쓰고 어디에 두는지 알리고, 쓸 수 없는 값은 보내지 않습니다. */
export function MyInfoForm({
  item,
  value,
  isOnline,
  notes,
  onSave,
  onDelete,
  onCancel,
}: MyInfoFormProps) {
  const [text, setText] = useState(() => (value === undefined ? '' : editable(item, value)));
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const { hint, invalid, input } = texts[item];

  const save = async (event: SubmitEvent) => {
    event.preventDefault();
    const next = readMyInfo(item, text, Date.now());
    if (next === undefined) {
      setError(invalid);
      return;
    }
    setError(undefined);
    setIsSaving(true);
    try {
      await onSave(next);
    } catch (reason) {
      setError(errorMessage(reason));
      setIsSaving(false);
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => void save(event)}>
      <TextField
        label={myInfoLabels[item]}
        hint={hint}
        value={text}
        maxLength={60}
        // 자동 완성 기록에 남기지 않습니다.
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => setText(event.target.value)}
        {...input}
        {...(error !== undefined && { error })}
      />
      <div className="flex flex-col gap-2 text-caption text-text-muted">
        <p>
          {tr(
            '예약이나 회원 가입처럼 부탁한 일에 필요할 때 씁니다.',
            'Used when a task needs it, such as a booking or a sign-up.',
          )}
        </p>
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p>
          {tr(
            '웹 양식은 PC가 직접 입력합니다. 글로 적어야 하는 일에는 값이 Claude에 전달되고 대화에 남을 수 있습니다.',
            'Your PC fills in web forms directly. When it has to be written as text, the value is sent to Claude and may stay in the chat.',
          )}
        </p>
      </div>
      <Button type="submit" block loading={isSaving} disabled={!isOnline || text.trim() === ''}>
        {tr('저장', 'Save')}
      </Button>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>
          {tr('취소', 'Cancel')}
        </Button>
        {value !== undefined && (
          <Button variant="secondary" className="flex-1" disabled={!isOnline} onClick={onDelete}>
            {tr('이 항목 지우기', 'Delete this item')}
          </Button>
        )}
      </div>
    </form>
  );
}

/** 안내한 형식 그대로 고칠 수 있게 합니다. */
const editable = (item: MyInfoItem, value: string) =>
  item === 'birthDate' ? value.replaceAll('-', '') : formatMyInfo(item, value);
