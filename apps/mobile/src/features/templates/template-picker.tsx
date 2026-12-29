import type { SyncClient } from '@tethercat/client';
import { fillTemplate, type Template, templateBlanks } from '@tethercat/protocol';
import { Button, EmptyState, List, ListItem, Sheet, SheetContent, TextField } from '@tethercat/ui';
import { type SubmitEvent, useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';

export interface TemplatePickerProps {
  client: SyncClient;
  isOpen: boolean;
  onClose: () => void;
  /** 빈칸을 채운 글입니다. 보내지 않고 입력창에 넣습니다. */
  onUse: (template: Template, text: string) => void;
}

/** 저장해 둔 지시를 고르고 빈칸을 채웁니다. */
export function TemplatePicker({ client, isOpen, onClose, onUse }: TemplatePickerProps) {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const [picked, setPicked] = useState<Template>();
  const templates = snapshot?.templates ?? [];
  const close = () => {
    setPicked(undefined);
    onClose();
  };
  useBack(isOpen, close);
  useBack(picked !== undefined, () => setPicked(undefined));
  const use = (template: Template, text: string) => {
    close();
    onUse(template, text);
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
      <SheetContent title={picked?.name ?? '자주 쓰는 지시'} closeLabel="닫기">
        {picked ? (
          <BlanksForm key={picked.id} template={picked} onFill={(text) => use(picked, text)} />
        ) : templates.length === 0 ? (
          <EmptyState
            title="저장한 지시가 없어요"
            description="설정의 자주 쓰는 지시에서 만들 수 있어요."
          />
        ) : (
          <List aria-label="지시 고르기">
            {templates.map((template) => (
              <ListItem
                key={template.id}
                title={template.name}
                description={<span className="line-clamp-2">{template.text}</span>}
                onSelect={() => {
                  if (templateBlanks(template.text).length === 0) use(template, template.text);
                  else setPicked(template);
                }}
              />
            ))}
          </List>
        )}
      </SheetContent>
    </Sheet>
  );
}

function BlanksForm({ template, onFill }: { template: Template; onFill: (text: string) => void }) {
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
        입력창에 넣기
      </Button>
    </form>
  );
}
