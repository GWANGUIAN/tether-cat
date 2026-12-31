import { BlanksForm } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { type Template, templateBlanks } from '@tethercat/protocol';
import { EmptyState, List, ListItem, Sheet, SheetContent } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { t } from '../../messages/index.js';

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
        title={picked?.name ?? t('templates.saved-requests')}
        closeLabel={t('templates.close')}
      >
        {picked ? (
          <BlanksForm key={picked.id} template={picked} onFill={(text) => use(picked, text)} />
        ) : templates.length === 0 ? (
          <EmptyState
            title={t('templates.no-saved-requests')}
            description={t('templates.create-them-in-settings-under')}
          />
        ) : (
          <List aria-label={t('templates.choose-request')}>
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
