import { errorMessage, MyInfoForm, MyInfoOverview, useMyInfo } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { MY_INFO_ITEMS, type MyInfoItem, myInfoLabels } from '@tethercat/protocol';
import {
  AlertDialog,
  AlertDialogContent,
  Banner,
  Button,
  Sheet,
  SheetContent,
  Spinner,
  useToast,
} from '@tethercat/ui';
import { useState } from 'react';
import { useBack } from '../../lib/back-stack.js';
import { usePlatform } from '../../lib/platform-context.js';
import { t } from '../../messages/index.js';

export interface MyInfoSheetProps {
  client: SyncClient;
  isOpen: boolean;
  onClose: () => void;
}

const all = [...MY_INFO_ITEMS];
const storageNote = t('my-info.its-encrypted-and-saved-only');
/** 화면을 인터넷에서 받아 오는 아이폰 웹 앱에만 보입니다. */
const webNote = t('my-info.on-i-phone-apps-screens');

/** 이름, 전화번호, 생년월일을 등록해 두고 에이전트가 쓸 수 있는지 정합니다. */
export function MyInfoSheet({ client, isOpen, onClose }: MyInfoSheetProps) {
  const { info, error, isOnline, change, reload } = useMyInfo(client, isOpen);
  const { secretInput } = usePlatform();
  const [editing, setEditing] = useState<MyInfoItem>();
  const [deleting, setDeleting] = useState<MyInfoItem[]>();
  const toast = useToast();
  const close = () => {
    setEditing(undefined);
    setDeleting(undefined);
    onClose();
  };
  useBack(isOpen, close);
  useBack(editing !== undefined, () => setEditing(undefined));
  useBack(deleting !== undefined, () => setDeleting(undefined));

  const run = (work: () => Promise<void>) => {
    change(work).catch((reason: unknown) => toast({ title: errorMessage(reason), tone: 'danger' }));
  };

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && close()}>
      <SheetContent
        title={editing === undefined ? t('my-info.my-info') : myInfoLabels[editing]}
        closeLabel={t('my-info.close')}
      >
        <div className="flex flex-col gap-5 pb-2">
          {!isOnline && (
            <Banner tone="accent" title={t('my-info.cant-change-this-while')}>
              {t('my-info.my-info-is-saved-only')}
            </Banner>
          )}
          {error !== undefined && isOnline && (
            <Banner
              tone="danger"
              role="alert"
              title={error}
              action={
                <Button variant="secondary" size="sm" onClick={reload}>
                  {t('my-info.read-again')}
                </Button>
              }
            />
          )}
          {!info && isOnline && error === undefined && (
            <div className="grid place-items-center py-10">
              <Spinner label={t('my-info.loading-your-info')} />
            </div>
          )}
          {info && editing !== undefined && (
            <MyInfoForm
              key={editing}
              item={editing}
              value={info.values[editing]}
              isOnline={isOnline}
              notes={secretInput === 'always' ? [storageNote] : [storageNote, webNote]}
              onSave={async (value) => {
                await change(() => client.saveMyInfo({ [editing]: value }));
                setEditing(undefined);
              }}
              onDelete={() => setDeleting([editing])}
              onCancel={() => setEditing(undefined)}
            />
          )}
          {info && editing === undefined && (
            <MyInfoOverview
              info={info}
              isOnline={isOnline}
              onEdit={setEditing}
              onDeleteAll={() => setDeleting(all)}
              onEnabledChange={(enabled) => run(() => client.setMyInfoEnabled(enabled))}
              onForgetSite={(site) => run(() => client.forgetMyInfoSite(site))}
            />
          )}
        </div>
        <AlertDialog
          open={deleting !== undefined}
          onOpenChange={(open) => !open && setDeleting(undefined)}
        >
          <AlertDialogContent
            title={
              deleting?.length === 1 && deleting[0]
                ? t('my-info.delete-your-item', { item: myInfoLabels[deleting[0]].toLowerCase() })
                : t('my-info.delete-all-your-info')
            }
            description={t('my-info.this-deletes-values-saved')}
            cancelLabel={t('my-info.cancel')}
            actionLabel={t('my-info.delete')}
            tone="danger"
            onAction={() => {
              const items = deleting ?? [];
              setEditing(undefined);
              run(() => client.deleteMyInfo(items));
            }}
          />
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}
