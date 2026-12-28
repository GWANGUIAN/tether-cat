import type { FileRef } from '@tethercat/protocol';
import { FilesCard } from '@tethercat/ui';
import { useState } from 'react';
import { FileSheet } from '../files/file-sheet.js';
import { formatBytes } from '../files/format-bytes.js';
import { showMoreLabels } from '../labels.js';
import type { CardProps } from './card-props.js';

export function FilesCardView({ card }: CardProps<'files'>) {
  const [opened, setOpened] = useState<FileRef>();
  return (
    <>
      <FilesCard
        label="파일"
        labels={showMoreLabels}
        files={card.files.map(({ blobId, name, mime, size }) => ({
          id: blobId,
          name,
          mime,
          description: formatBytes(size),
        }))}
        onOpen={(id) => setOpened(card.files.find(({ blobId }) => blobId === id))}
      />
      <FileSheet file={opened} onClose={() => setOpened(undefined)} />
    </>
  );
}
