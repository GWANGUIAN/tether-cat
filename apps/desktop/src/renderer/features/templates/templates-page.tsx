import { PlusIcon } from '@phosphor-icons/react';
import { errorMessage, TemplateForm } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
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
      <p className="text-label text-text-muted">
        {tr(
          '자주 부탁하는 일을 저장해 두면 채팅의 첨부 버튼에서 골라 쓸 수 있습니다. 폰에서도 같은 목록을 씁니다.',
          'Save the things you ask for often, then pick them with the attach button in a chat. Your phone uses the same list.',
        )}
      </p>
      {templates.length === 0 ? (
        <EmptyState title={tr('저장한 지시가 없어요', 'No saved requests')} />
      ) : (
        <List variant="card" aria-label={tr('자주 쓰는 지시 목록', 'Saved requests')}>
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
        {tr('지시 만들기', 'Create request')}
      </Button>
      <Dialog open={editing !== undefined} onOpenChange={(open) => !open && setEditing(undefined)}>
        {editing !== undefined && (
          <DialogContent
            title={template ? tr('지시 수정', 'Edit request') : tr('새 지시', 'New request')}
            closeLabel={tr('닫기', 'Close')}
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
                title={tr('이 지시를 삭제할까요?', 'Delete this request?')}
                description={tr(
                  '이미 보낸 메시지와 대화는 그대로 남아요.',
                  'Messages and chats you’ve already sent stay.',
                )}
                cancelLabel={tr('취소', 'Cancel')}
                actionLabel={tr('삭제', 'Delete')}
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
