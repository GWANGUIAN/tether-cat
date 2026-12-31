import { errorMessage, MyInfoForm, MyInfoOverview, useMyInfo } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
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

const all = [...MY_INFO_ITEMS];
const notes = [tr('이 PC에만 암호화해서 저장합니다.', 'It’s encrypted and saved only on this PC.')];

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
              {tr('다시 읽기', 'Read again')}
            </Button>
          }
        />
      )}
      {!info && error === undefined && (
        <div className="grid place-items-center py-10">
          <Spinner label={tr('내 정보를 읽고 있어요', 'Loading your info')} />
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
          <DialogContent title={myInfoLabels[editing]} closeLabel={tr('닫기', 'Close')} {...guard}>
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
              ? tr(
                  `${myInfoLabels[deleting[0]]} 항목을 지울까요?`,
                  `Delete your ${myInfoLabels[deleting[0]].toLowerCase()}?`,
                )
              : tr('내 정보를 모두 지울까요?', 'Delete all your info?')
          }
          description={tr(
            '이 PC에 저장한 값을 지웁니다. 이미 사이트에 보냈거나 대화에 적힌 값은 지워지지 않습니다.',
            'This deletes the values saved on this PC. Values already sent to sites or written in chats aren’t deleted.',
          )}
          cancelLabel={tr('취소', 'Cancel')}
          actionLabel={tr('지우기', 'Delete')}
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
