import { ArrowLeftIcon, PlusIcon } from '@phosphor-icons/react';
import { errorMessage, TemplateForm } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import type { Template } from '@tethercat/protocol';
import {
  AlertDialog,
  AlertDialogContent,
  Banner,
  Button,
  EmptyState,
  IconButton,
  List,
  ListItem,
  Sheet,
  SheetContent,
  useToast,
} from '@tethercat/ui';
import { useState, useSyncExternalStore } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { useSynced } from '../../lib/online.js';
import { t } from '../../messages/index.js';

export interface TemplatesPageProps {
  client: SyncClient;
  onClose: () => void;
}

/** 입력창에서 골라 쓰는 지시를 만들고 고칩니다. */
export function TemplatesPage({ client, onClose }: TemplatesPageProps) {
  const { snapshot } = useSyncExternalStore(client.subscribe, client.getState);
  const isOnline = useSynced(client);
  const toast = useToast();
  const [editing, setEditing] = useState<Template | 'new'>();
  const [deleting, setDeleting] = useState<Template>();
  const template = editing === 'new' ? undefined : editing;
  useBack(true, onClose);
  useBack(editing !== undefined, () => setEditing(undefined));
  useBack(deleting !== undefined, () => setDeleting(undefined));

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
    <div className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-1 px-2 py-2">
        <IconButton
          label={t('templates.close-saved-requests')}
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={onClose}
        />
        <h1 className="flex-1 text-title font-bold">{t('templates.saved-requests')}</h1>
        <IconButton
          label={t('templates.create-request')}
          icon={<PlusIcon weight="bold" />}
          onClick={() => setEditing('new')}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {!isOnline && (
          <Banner tone="accent" title={t('templates.cant-change-this-while')}>
            {t('templates.showing-what-was-saved')}
          </Banner>
        )}
        {templates.length === 0 ? (
          <EmptyState
            title={t('templates.no-saved-requests')}
            description={t('templates.save-things-you-ask')}
            action={
              <Button onClick={() => setEditing('new')}>{t('templates.create-request')}</Button>
            }
          />
        ) : (
          <List variant="card" aria-label={t('templates.saved-requests-list')}>
            {templates.map((item) => (
              <ListItem
                key={item.id}
                title={item.name}
                description={<span className="line-clamp-2">{item.text}</span>}
                chevron
                onSelect={() => setEditing(item)}
              />
            ))}
          </List>
        )}
      </div>
      <Sheet open={editing !== undefined} onOpenChange={(open) => !open && setEditing(undefined)}>
        {editing !== undefined && (
          <SheetContent
            title={template ? t('templates.edit-request') : t('templates.new-request')}
            closeLabel={t('templates.close')}
          >
            <TemplateForm
              key={template?.id ?? 'new'}
              template={template}
              workspaces={snapshot?.workspaces ?? []}
              connectors={snapshot?.connectors ?? []}
              isOnline={isOnline}
              onSave={async (next) => {
                await client.saveTemplate(next);
                setEditing(undefined);
              }}
              {...(template && { onDelete: () => setDeleting(template) })}
            />
            <AlertDialog
              open={deleting !== undefined}
              onOpenChange={(open) => !open && setDeleting(undefined)}
            >
              <AlertDialogContent
                title={t('templates.delete-this-request')}
                description={t('templates.messages-and-chats-youve-already')}
                cancelLabel={t('templates.cancel')}
                actionLabel={t('templates.delete')}
                tone="danger"
                onAction={() => deleting && void remove(deleting)}
              />
            </AlertDialog>
          </SheetContent>
        )}
      </Sheet>
    </div>
  );
}
