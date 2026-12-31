import { BlanksForm } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import { type Template, templateBlanks } from '@tethercat/protocol';
import { EmptyState, List, ListItem, Sheet, SheetContent } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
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
      <SheetContent
        title={picked?.name ?? tr('자주 쓰는 지시', 'Saved requests')}
        closeLabel={tr('닫기', 'Close')}
      >
        {picked ? (
          <BlanksForm key={picked.id} template={picked} onFill={(text) => use(picked, text)} />
        ) : templates.length === 0 ? (
          <EmptyState
            title={tr('저장한 지시가 없어요', 'No saved requests')}
            description={tr(
              '설정의 자주 쓰는 지시에서 만들 수 있어요.',
              'Create them in Settings under Saved requests.',
            )}
          />
        ) : (
          <List aria-label={tr('지시 고르기', 'Choose a request')}>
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
