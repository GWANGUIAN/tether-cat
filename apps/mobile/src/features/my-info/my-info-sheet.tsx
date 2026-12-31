import { errorMessage, MyInfoForm, MyInfoOverview, useMyInfo } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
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

export interface MyInfoSheetProps {
  client: SyncClient;
  isOpen: boolean;
  onClose: () => void;
}

const all = [...MY_INFO_ITEMS];
const storageNote = tr(
  '이 폰이 아니라 PC에만 암호화해서 저장합니다.',
  'It’s encrypted and saved only on your PC, not on this phone.',
);
/** 화면을 인터넷에서 받아 오는 아이폰 웹 앱에만 보입니다. */
const webNote = tr(
  '아이폰은 앱의 화면을 인터넷에서 받아 옵니다. 그 서버가 해킹되면 여기에 적은 값이 새어 나갈 수 있습니다.',
  'On iPhone, the app’s screens are loaded from the internet. If that server is hacked, the values you enter here could leak.',
);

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
        title={editing === undefined ? tr('내 정보', 'My info') : myInfoLabels[editing]}
        closeLabel={tr('닫기', 'Close')}
      >
        <div className="flex flex-col gap-5 pb-2">
          {!isOnline && (
            <Banner
              tone="accent"
              title={tr(
                'PC와 연결되지 않아 바꿀 수 없어요',
                'Can’t change this while your PC isn’t connected',
              )}
            >
              {tr(
                '내 정보는 PC에만 저장합니다. PC가 켜져 있고 인터넷에 연결됐는지 확인해 주세요.',
                'My info is saved only on your PC. Check that your PC is on and connected to the internet.',
              )}
            </Banner>
          )}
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
          {!info && isOnline && error === undefined && (
            <div className="grid place-items-center py-10">
              <Spinner label={tr('내 정보를 읽고 있어요', 'Loading your info')} />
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
                ? tr(
                    `${myInfoLabels[deleting[0]]} 항목을 지울까요?`,
                    `Delete your ${myInfoLabels[deleting[0]].toLowerCase()}?`,
                  )
                : tr('내 정보를 모두 지울까요?', 'Delete all your info?')
            }
            description={tr(
              'PC에 저장한 값을 지웁니다. 이미 사이트에 보냈거나 대화에 적힌 값은 지워지지 않습니다.',
              'This deletes the values saved on your PC. Values already sent to sites or written in chats aren’t deleted.',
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
      </SheetContent>
    </Sheet>
  );
}
