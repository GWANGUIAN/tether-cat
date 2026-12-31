import { PlusIcon } from '@phosphor-icons/react';
import { errorMessage, TemplateForm } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import type { Template } from '@tethercat/protocol';
import {
  AlertDialog,
  AlertDialogContent,
  Button,
  Dialog,
  DialogContent,
  EmptyState,
  List,
  ListItem,
  useToast,
} from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';
import { t } from '../../../messages/index.js';

/** 입력창에서 골라 쓰는 지시를 만들고 고칩니다. */
export function TemplatesPage({ client }: { client: SyncClient }) {
  const { snapshot, synced } = useSyncExternalStore(client.subscribe, client.getState);
  const toast = useToast();
  const guard = useUnsavedGuard();
  const [editing, setEditing] = useState<Template | 'new'>();
  const [isDeleting, setIsDeleting] = useState(false);
  const template = editing === 'new' ? undefined : editing;
  const templates = snapshot?.templates ?? [];
  const remove = async ({ id }: Template) => {
    try {
      await client.deleteTemplate(id);
      setEditing(undefined);
    } catch (error) {
      toast({ title: errorMessage(error), tone: 'danger' });
    }
  };

  return (
    <>
      <p className="text-label text-text-muted">{t('templates.save-things-you-ask-for-often')}</p>
      {templates.length === 0 ? (
        <EmptyState title={t('templates.no-saved-requests')} />
      ) : (
        <List variant="card" aria-label={t('templates.saved-requests-list')}>
          {templates.map((item) => (
            <ListItem
              key={item.id}
              title={item.name}
              description={
                <span className="line-clamp-2" data-allow-clamp>
                  {item.text}
                </span>
              }
              chevron
              onSelect={() => setEditing(item)}
            />
          ))}
        </List>
      )}
      <Button
        className="self-start"
        icon={<PlusIcon weight="bold" />}
        onClick={() => setEditing('new')}
      >
        {t('templates.create-request')}
      </Button>
      <Dialog open={editing !== undefined} onOpenChange={(open) => !open && setEditing(undefined)}>
        {editing !== undefined && (
          <DialogContent
            title={template ? t('templates.edit-request') : t('templates.new-request')}
            closeLabel={t('templates.close')}
            {...guard}
          >
            <TemplateForm
              key={template?.id ?? 'new'}
              template={template}
              workspaces={snapshot?.workspaces ?? []}
              connectors={snapshot?.connectors ?? []}
              isOnline={synced}
              onSave={async (next) => {
                await client.saveTemplate(next);
                setEditing(undefined);
              }}
              {...(template && { onDelete: () => setIsDeleting(true) })}
            />
            <AlertDialog open={isDeleting} onOpenChange={setIsDeleting}>
              <AlertDialogContent
                title={t('templates.delete-this-request')}
                description={t('templates.messages-and-chats-youve-already')}
                cancelLabel={t('templates.cancel')}
                actionLabel={t('templates.delete')}
                tone="danger"
                onAction={() => template && void remove(template)}
              />
            </AlertDialog>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
