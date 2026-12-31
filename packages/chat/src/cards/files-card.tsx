import { tr } from '@tethercat/protocol';
import { FilesCard } from '@tethercat/ui';
import { useChatActions } from '../chat-actions.js';
import { formatBytes } from '../files/format-bytes.js';
import { showMoreLabels } from '../labels.js';
import type { CardProps } from './card-props.js';

export function FilesCardView({ card }: CardProps<'files'>) {
  const { openFile } = useChatActions();
  return (
    <FilesCard
      label={tr('파일', 'Files')}
      labels={showMoreLabels}
      files={card.files.map(({ blobId, name, mime, size }) => ({
        id: blobId,
        name,
        mime,
        description: formatBytes(size),
      }))}
      onOpen={(id) => {
        const file = card.files.find(({ blobId }) => blobId === id);
        if (file) openFile(file);
      }}
    />
  );
}
