import { errorMessage, MyInfoForm, MyInfoOverview, useMyInfo } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { MY_INFO_ITEMS, type MyInfoItem, myInfoLabels } from '@tethercat/protocol';
import {
  AlertDialog,
  AlertDialogContent,
  Banner,
  Button,
  Dialog,
  DialogContent,
  Spinner,
  useToast,
} from '@tethercat/ui';
import { useState } from 'react';
import { useUnsavedGuard } from '../../lib/use-unsaved-guard.js';
import { t } from '../../../messages/index.js';

const all = [...MY_INFO_ITEMS];
const notes = [t('my-info.its-encrypted-and-saved-only')];

/** 이름, 전화번호, 생년월일을 등록해 두고 에이전트가 쓸 수 있는지 정합니다. */
export function MyInfoPage({ client }: { client: SyncClient }) {
  const { info, error, isOnline, change, reload } = useMyInfo(client, true);
  const guard = useUnsavedGuard();
  const [editing, setEditing] = useState<MyInfoItem>();
  const [deleting, setDeleting] = useState<MyInfoItem[]>();
  const toast = useToast();
  const run = (work: () => Promise<void>) => {
    change(work).catch((reason: unknown) => toast({ title: errorMessage(reason), tone: 'danger' }));
  };

  return (
    <>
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
      {!info && error === undefined && (
        <div className="grid place-items-center py-10">
          <Spinner label={t('my-info.loading-your-info')} />
        </div>
      )}
      {info && (
        <MyInfoOverview
          info={info}
          isOnline={isOnline}
          onEdit={setEditing}
          onDeleteAll={() => setDeleting(all)}
          onEnabledChange={(enabled) => run(() => client.setMyInfoEnabled(enabled))}
          onForgetSite={(site) => run(() => client.forgetMyInfoSite(site))}
        />
      )}
      <Dialog
        open={info !== undefined && editing !== undefined}
        onOpenChange={(open) => !open && setEditing(undefined)}
      >
        {info && editing !== undefined && (
          <DialogContent title={myInfoLabels[editing]} closeLabel={t('my-info.close')} {...guard}>
            <MyInfoForm
              key={editing}
              item={editing}
              value={info.values[editing]}
              isOnline={isOnline}
              notes={notes}
              onSave={async (value) => {
                await change(() => client.saveMyInfo({ [editing]: value }));
                setEditing(undefined);
              }}
              onDelete={() => setDeleting([editing])}
              onCancel={() => setEditing(undefined)}
            />
          </DialogContent>
        )}
      </Dialog>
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
    </>
  );
}
