import { errorMessage } from '../errors.js';
import { formatMyInfo, type MyInfoItem, myInfoLabels, readMyInfo } from '@tethercat/protocol';
import { Button, TextField } from '@tethercat/ui';
import { type ComponentProps, type SubmitEvent, useState } from 'react';
import { t } from '../messages/index.js';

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
    hint: t('my-info.e-g-alex-kim'),
    invalid: t('my-info.enter-name-with-at-least'),
    input: { type: 'text' },
  },
  phone: {
    hint: t('my-info.phone-number-example'),
    invalid: t('my-info.check-phone-number-e-g'),
    input: { type: 'tel', inputMode: 'tel' },
  },
  birthDate: {
    hint: t('my-info.enter-8-digits-year-first'),
    invalid: t('my-info.enter-real-date-in-past'),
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
        <p>{t('my-info.used-when-task-needs')}</p>
        {notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <p>{t('my-info.your-pc-fills-in-web')}</p>
      </div>
      <Button type="submit" block loading={isSaving} disabled={!isOnline || text.trim() === ''}>
        {t('my-info.save')}
      </Button>
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={onCancel}>
          {t('my-info.cancel')}
        </Button>
        {value !== undefined && (
          <Button variant="secondary" className="flex-1" disabled={!isOnline} onClick={onDelete}>
            {t('my-info.delete-this-item')}
          </Button>
        )}
      </div>
    </form>
  );
}

/** 안내한 형식 그대로 고칠 수 있게 합니다. */
const editable = (item: MyInfoItem, value: string) =>
  item === 'birthDate' ? value.replaceAll('-', '') : formatMyInfo(item, value);
