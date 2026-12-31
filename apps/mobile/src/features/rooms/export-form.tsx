import { deviceTimeZone, errorMessage, exportFileName } from '@tethercat/chat';
import type { SyncClient } from '@tethercat/client';
import { tr } from '@tethercat/i18n';
import type { RoomSummary } from '@tethercat/protocol';
import { Banner, Button, Spinner, useToast } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { usePlatform } from '../../lib/platform-context.js';

export interface ExportFormProps {
  client: SyncClient;
  room: RoomSummary;
  onDone: () => void;
}

/**
 * 대화를 Markdown 파일로 내보냅니다. 아이폰은 누른 직후에만 공유 창을 열 수 있으므로 파일을 먼저 만들어
 * 둡니다.
 */
export function ExportForm({ client, room, onDone }: ExportFormProps) {
  const platform = usePlatform();
  const toast = useToast();
  const [text, setText] = useState<string>();
  const [error, setError] = useState<string>();
  const [isSaving, setIsSaving] = useState(false);
  const { id, title } = room;

  useEffect(() => {
    let isCurrent = true;
    client.exportRoom(id, deviceTimeZone()).then(
      (exported) => isCurrent && setText(exported.text),
      (reason: unknown) => isCurrent && setError(errorMessage(reason)),
    );
    return () => {
      isCurrent = false;
    };
  }, [client, id]);

  const save = async (content: string) => {
    setIsSaving(true);
    const file = {
      name: exportFileName(title),
      mime: 'text/markdown',
      data: new TextEncoder().encode(content),
    };
    try {
      if (!platform.saveFile) await platform.shareFile(file);
      else if (await platform.saveFile(file)) toast({ title: tr('저장했습니다', 'Saved') });
      onDone();
    } catch {
      toast({ title: tr('내보내지 못했습니다.', 'Couldn’t export.'), tone: 'danger' });
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      <p className="text-label text-text-muted">
        {tr(
          '대화를 글로 저장해요. 대화에 적힌 개인 정보도 그대로 들어가니 다른 사람에게 보낼 때 확인해 주세요. 첨부 파일은 이름만 적혀요.',
          'Saves the chat as text. It includes any personal information in the chat, so check it before sharing. Only the names of attachments are included.',
        )}
      </p>
      {error !== undefined && <Banner tone="danger" role="alert" title={error} />}
      {text === undefined && error === undefined && (
        <div className="grid place-items-center py-6">
          <Spinner label={tr('PC에서 대화를 받고 있어요', 'Getting the chat from your PC')} />
        </div>
      )}
      {text !== undefined && (
        <Button block loading={isSaving} onClick={() => void save(text)}>
          {platform.saveFile
            ? tr('파일로 저장', 'Save as file')
            : tr('저장하거나 공유', 'Save or share')}
        </Button>
      )}
    </div>
  );
}
