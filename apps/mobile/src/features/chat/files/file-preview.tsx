import type { FileRef } from '@tethercat/protocol';
import { Markdown } from '@tethercat/ui';
import { useCallback, useMemo, useState } from 'react';
import { useChatActions } from '../chat-actions.js';
import { markdownLabels } from '../labels.js';

/** 긴 글을 한 번에 그리면 화면이 멈춥니다. 나머지는 저장해서 봅니다. */
const MAX_PREVIEW_CHARS = 50_000;

export function FilePreview({ file, data }: { file: FileRef; data: Uint8Array<ArrayBuffer> }) {
  if (file.mime.startsWith('image/')) return <ImagePreview file={file} data={data} />;
  if (/^text\/|json|xml/.test(file.mime)) return <TextPreview file={file} data={data} />;
  return <NoPreview />;
}

const NoPreview = () => (
  <p className="py-8 text-center text-label text-text-muted">
    여기서는 미리 볼 수 없어요. 저장하거나 다른 앱으로 공유해 주세요.
  </p>
);

function ImagePreview({ file, data }: { file: FileRef; data: Uint8Array<ArrayBuffer> }) {
  const [isBroken, setIsBroken] = useState(false);
  const show = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(new Blob([data], { type: file.mime }));
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [data, file.mime],
  );
  if (isBroken) return <NoPreview />;
  return (
    <img
      ref={show}
      alt={file.name}
      onError={() => setIsBroken(true)}
      className="mx-auto max-h-[60dvh] rounded-md object-contain"
    />
  );
}

/** HTML도 글자로만 보여 줍니다. 파일에 든 코드를 실행하지 않습니다. */
function TextPreview({ file, data }: { file: FileRef; data: Uint8Array<ArrayBuffer> }) {
  const { openLink } = useChatActions();
  const text = useMemo(() => new TextDecoder().decode(data), [data]);
  const visible = text.slice(0, MAX_PREVIEW_CHARS);
  return (
    <div className="select-text">
      {file.mime === 'text/markdown' ? (
        <Markdown labels={markdownLabels} onOpenLink={openLink}>
          {visible}
        </Markdown>
      ) : (
        <pre className="text-label wrap-anywhere whitespace-pre-wrap">{visible}</pre>
      )}
      {visible.length < text.length && (
        <p className="pt-3 text-caption text-text-muted">
          앞부분만 보여 드려요. 전체를 보려면 저장해 주세요.
        </p>
      )}
    </div>
  );
}
