import type { SyncClient } from '@tethercat/client';
import type { RoomSummary } from '@tethercat/protocol';
import { Banner, Button, Spinner, useToast } from '@tethercat/ui';
import { useEffect, useState } from 'react';
import { errorMessage } from '../../lib/errors.js';
import { usePlatform } from '../../lib/platform-context.js';
import { phoneTimeZone } from '../../lib/time-zone.js';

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
    client.exportRoom(id, phoneTimeZone()).then(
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
      name: `${fileName(title)}.md`,
      mime: 'text/markdown',
      data: new TextEncoder().encode(content),
    };
    try {
      if (!platform.saveFile) await platform.shareFile(file);
      else if (await platform.saveFile(file)) toast({ title: '저장했습니다' });
      onDone();
    } catch {
      toast({ title: '내보내지 못했습니다.', tone: 'danger' });
      setIsSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-2">
      <p className="text-label text-text-muted">
        대화를 글로 저장해요. 대화에 적힌 개인 정보도 그대로 들어가니 다른 사람에게 보낼 때 확인해
        주세요. 첨부 파일은 이름만 적혀요.
      </p>
      {error !== undefined && <Banner tone="danger" role="alert" title={error} />}
      {text === undefined && error === undefined && (
        <div className="grid place-items-center py-6">
          <Spinner label="PC에서 대화를 받고 있어요" />
        </div>
      )}
      {text !== undefined && (
        <Button block loading={isSaving} onClick={() => void save(text)}>
          {platform.saveFile ? '파일로 저장' : '저장하거나 공유'}
        </Button>
      )}
    </div>
  );
}

/** 파일 이름에 쓸 수 없는 글자를 뺍니다. */
function fileName(title: string): string {
  const name = title
    .replaceAll(/[\p{Cc}\\/:*?"<>|]/gu, ' ')
    .replaceAll(/\s+/gu, ' ')
    .trim()
    .replace(/^\.+/u, '');
  return name.slice(0, 60).trim() || '대화';
}
