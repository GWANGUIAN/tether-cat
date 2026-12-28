import { FileIcon } from '@phosphor-icons/react';
import type { FileRef } from '@tethercat/protocol';
import { useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { BytesImage } from './bytes-image.js';
import { FileSheet } from './file-sheet.js';
import { formatBytes } from './format-bytes.js';
import { useDownload } from './use-download.js';

/** 메시지에 첨부한 사진과 파일입니다. 누르면 크게 보거나 저장할 수 있습니다. */
export function SentAttachments({ files }: { files: readonly FileRef[] }) {
  const [opened, setOpened] = useState<FileRef>();
  return (
    <>
      <ul aria-label="첨부한 파일" className="flex max-w-full flex-wrap justify-end gap-1.5">
        {files.map((file) => (
          <li key={file.blobId} className="max-w-full">
            {file.mime.startsWith('image/') ? (
              <Photo file={file} onOpen={() => setOpened(file)} />
            ) : (
              <button
                type="button"
                className="pressable focus-ring squircle flex max-w-full items-center gap-2.5 rounded-card bg-user-bubble px-4 py-2.5 text-left"
                onClick={() => setOpened(file)}
              >
                <FileIcon weight="fill" aria-hidden className="size-6 shrink-0 text-text-muted" />
                <span className="flex min-w-0 flex-col">
                  <span className="text-label font-medium wrap-anywhere">{file.name}</span>
                  <span className="text-caption text-text-muted">{formatBytes(file.size)}</span>
                </span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <FileSheet file={opened} onClose={() => setOpened(undefined)} />
    </>
  );
}

/** 받는 동안에도 같은 크기로 자리를 지켜 대화가 밀리지 않습니다. */
function Photo({ file, onOpen }: { file: FileRef; onOpen: () => void }) {
  const { client } = useChatActions();
  const { download } = useDownload(client, file);
  return (
    <button
      type="button"
      aria-label={`${file.name} 보기`}
      className="pressable focus-ring squircle block size-32 overflow-hidden rounded-card bg-surface-strong"
      onClick={onOpen}
    >
      {download.status === 'ready' && (
        <BytesImage
          data={download.data}
          mime={file.mime}
          alt=""
          className="size-full object-cover"
        />
      )}
    </button>
  );
}
