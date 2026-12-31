import { DownloadSimpleIcon } from '@phosphor-icons/react';
import { FileContent, formatBytes, useChatActions, useDownload } from '@tethercat/chat';
import { tr } from '@tethercat/i18n';
import type { FileRef } from '@tethercat/protocol';
import { Button, Dialog, DialogContent } from '@tethercat/ui';
import { useState } from 'react';
import { desktop } from '../../lib/desktop.js';
import { useSave } from '../../lib/save-file.js';

/** 파일을 미리 보고 저장합니다. 앱이 파일을 열거나 실행하지 않습니다. */
export function FileDialog({ file, onClose }: { file: FileRef | undefined; onClose: () => void }) {
  return (
    <Dialog open={file !== undefined} onOpenChange={(open) => !open && onClose()}>
      {file && <OpenedFile file={file} />}
    </Dialog>
  );
}

function OpenedFile({ file }: { file: FileRef }) {
  const { client } = useChatActions();
  const { download, restart, cancel } = useDownload(client, file);
  const save = useSave();
  const [isSaving, setIsSaving] = useState(false);
  const start = async () => {
    setIsSaving(true);
    await save(desktop.saveFile({ blobId: file.blobId, name: file.name }));
    setIsSaving(false);
  };
  return (
    <DialogContent
      title={<span className="wrap-anywhere">{file.name}</span>}
      description={formatBytes(file.size)}
      closeLabel={tr('닫기', 'Close')}
      className="max-w-2xl"
      footer={
        <Button
          icon={<DownloadSimpleIcon weight="bold" />}
          loading={isSaving}
          onClick={() => void start()}
        >
          {tr('다른 이름으로 저장', 'Save as')}
        </Button>
      }
    >
      <FileContent file={file} download={download} onCancel={cancel} onRestart={restart} />
    </DialogContent>
  );
}
