import { BlanksForm } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import { type Template, templateBlanks } from '@tethercat/protocol';
import { Button, Dialog, DialogContent, EmptyState, List, ListItem } from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { openSettings } from '../../lib/navigation.js';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';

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
  const guard = useUnsavedGuard();
  const templates = snapshot?.templates ?? [];
  const close = () => {
    setPicked(undefined);
    onClose();
  };
  const use = (template: Template, text: string) => {
    close();
    onUse(template, text);
  };
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && close()}>
      <DialogContent
        title={picked?.name ?? tr('자주 쓰는 지시', 'Saved requests')}
        closeLabel={tr('닫기', 'Close')}
        {...guard}
      >
        {picked ? (
          <BlanksForm key={picked.id} template={picked} onFill={(text) => use(picked, text)} />
        ) : templates.length === 0 ? (
          <EmptyState
            title={tr('저장한 지시가 없어요', 'No saved requests')}
            description={tr(
              '자주 부탁하는 일을 저장해 두고 골라 쓸 수 있어요.',
              'Save the things you ask for often and pick them from here.',
            )}
            action={
              <Button
                onClick={() => {
                  close();
                  openSettings('templates');
                }}
              >
                {tr('지시 만들기', 'Create request')}
              </Button>
            }
          />
        ) : (
          <List aria-label={tr('지시 고르기', 'Choose a request')}>
            {templates.map((template) => (
              <ListItem
                key={template.id}
                title={template.name}
                description={
                  <span className="line-clamp-2" data-allow-clamp>
                    {template.text}
                  </span>
                }
                onSelect={() => {
                  if (templateBlanks(template.text).length === 0) use(template, template.text);
                  else setPicked(template);
                }}
              />
            ))}
          </List>
        )}
      </DialogContent>
    </Dialog>
  );
}
