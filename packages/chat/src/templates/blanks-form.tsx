import { fillTemplate, type Template, templateBlanks } from '@tethercat/protocol';
import { Button, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState } from 'react';
import { t } from '../messages/index.js';

export interface BlanksFormProps {
  template: Template;
  onFill: (text: string) => void;
}

/** 저장한 지시의 빈칸을 채웁니다. 채운 글을 미리 보여 줍니다. */
export function BlanksForm({ template, onFill }: BlanksFormProps) {
  const [values, setValues] = useState<Record<string, string>>({});
  const text = fillTemplate(template.text, values);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    onFill(text);
  };
  return (
    <form className="flex flex-col gap-4 pb-2" onSubmit={submit}>
      {templateBlanks(template.text).map((name) => (
        <TextField
          key={name}
          label={name}
          value={values[name] ?? ''}
          onChange={(event) => setValues({ ...values, [name]: event.target.value })}
        />
      ))}
      <p className="squircle rounded-card bg-surface p-4 text-label whitespace-pre-wrap">{text}</p>
      <Button type="submit" block>
        {t('templates.add-to-message')}
      </Button>
    </form>
  );
}
