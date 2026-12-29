import { ArrowLeftIcon, PlusIcon } from '@phosphor-icons/react';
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
import { errorMessage } from '../../lib/errors.js';
import { useSynced } from '../../lib/online.js';
import { TemplateForm } from './template-form.js';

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
      toast({ title: '삭제했어요' });
    } catch (error) {
      toast({ title: errorMessage(error), tone: 'danger' });
    }
  };

  return (
    <div className="fixed inset-0 z-10 flex flex-col bg-bg pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-1 px-2 py-2">
        <IconButton
          label="자주 쓰는 지시 닫기"
          icon={<ArrowLeftIcon weight="bold" />}
          onClick={onClose}
        />
        <h1 className="flex-1 text-title font-bold">자주 쓰는 지시</h1>
        <IconButton
          label="지시 만들기"
          icon={<PlusIcon weight="bold" />}
          onClick={() => setEditing('new')}
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        {!isOnline && (
          <Banner tone="accent" title="PC와 연결되지 않아 바꿀 수 없어요">
            저장된 내용을 보여 주고 있어요.
          </Banner>
        )}
        {templates.length === 0 ? (
          <EmptyState
            title="저장한 지시가 없어요"
            description="자주 부탁하는 일을 저장해 두면 채팅의 클립 버튼에서 골라 쓸 수 있어요."
            action={<Button onClick={() => setEditing('new')}>지시 만들기</Button>}
          />
        ) : (
          <List variant="card" aria-label="자주 쓰는 지시 목록">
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
          <SheetContent title={template ? '지시 수정' : '새 지시'} closeLabel="닫기">
            <TemplateForm
              key={template?.id ?? 'new'}
              template={template}
              workspaces={snapshot?.workspaces ?? []}
              connectors={snapshot?.connectors ?? []}
              isOnline={isOnline}
              onSave={async (next) => {
                await client.saveTemplate(next);
                setEditing(undefined);
                toast({ title: '저장했어요' });
              }}
              {...(template && { onDelete: () => setDeleting(template) })}
            />
            <AlertDialog
              open={deleting !== undefined}
              onOpenChange={(open) => !open && setDeleting(undefined)}
            >
              <AlertDialogContent
                title="이 지시를 삭제할까요?"
                description="이미 보낸 메시지와 대화는 그대로 남아요."
                cancelLabel="취소"
                actionLabel="삭제"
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
