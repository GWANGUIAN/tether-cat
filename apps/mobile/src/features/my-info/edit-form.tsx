import { formatMyInfo, type MyInfoItem, myInfoLabels, readMyInfo } from '@tethercat/protocol';
import { Button, TextField } from '@tethercat/ui';
import { type ComponentProps, type SubmitEvent, useState } from 'react';
import { errorMessage } from '../../lib/errors.js';

export interface EditFormProps {
  item: MyInfoItem;
  value: string | undefined;
  isOnline: boolean;
  /** 화면을 인터넷에서 받아 오는 아이폰 웹 앱입니다. */
  isFromWeb: boolean;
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
    hint: '예: 홍길동',
    invalid: '이름을 글자로 두 자 이상 적어 주세요.',
    input: { type: 'text' },
  },
  phone: {
    hint: '예: 010-1234-5678. 외국 번호는 +와 국가 번호부터 적어 주세요.',
    invalid: '전화번호가 맞는지 확인해 주세요. 예: 010-1234-5678',
    input: { type: 'tel', inputMode: 'tel' },
  },
  birthDate: {
    hint: '숫자 8자리로 적어 주세요. 예: 19900517',
    invalid: '실제로 있는 지난 날짜를 적어 주세요. 예: 19900517',
    input: { type: 'text', inputMode: 'numeric' },
  },
};

/** 저장하기 전에 무엇에 쓰고 어디에 두는지 알리고, 쓸 수 없는 값은 보내지 않습니다. */
export function EditForm({
  item,
  value,
  isOnline,
  isFromWeb,
  onSave,
  onDelete,
  onCancel,
}: EditFormProps) {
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
        // 폰의 자동 완성 기록에 남기지 않습니다.
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => setText(event.target.value)}
        {...input}
        {...(error !== undefined && { error })}
      />
      <div className="flex flex-col gap-2 text-caption text-text-muted">
        <p>예약이나 회원 가입처럼 부탁한 일에 필요할 때 씁니다.</p>
        <p>이 폰이 아니라 PC에만 암호화해서 저장합니다.</p>
        <p>
          웹 양식은 PC가 직접 입력합니다. 글로 적어야 하는 일에는 값이 Claude에 전달되고 대화에 남을
          수 있습니다.
        </p>
        {isFromWeb && (
          <p>
            아이폰은 앱의 화면을 인터넷에서 받아 옵니다. 그 서버가 해킹되면 여기에 적은 값이 새어
            나갈 수 있습니다.
          </p>
        )}
      </div>
      <Button type="submit" block loading={isSaving} disabled={!isOnline || text.trim() === ''}>
        저장
      </Button>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>
          취소
        </Button>
        {value !== undefined && (
          <Button variant="secondary" className="flex-1" disabled={!isOnline} onClick={onDelete}>
            이 항목 지우기
          </Button>
        )}
      </div>
    </form>
  );
}

/** 안내한 형식 그대로 고칠 수 있게 합니다. */
const editable = (item: MyInfoItem, value: string) =>
  item === 'birthDate' ? value.replaceAll('-', '') : formatMyInfo(item, value);
