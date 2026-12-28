import { useCallback } from 'react';

export interface BytesImageProps {
  data: Uint8Array<ArrayBuffer>;
  mime: string;
  alt: string;
  onError?: () => void;
  className?: string;
}

/** 받은 그림을 보여 줍니다. 사라지면 메모리에서도 지웁니다. */
export function BytesImage({ data, mime, alt, onError, className }: BytesImageProps) {
  const show = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(new Blob([data], { type: mime }));
      image.src = url;
      return () => URL.revokeObjectURL(url);
    },
    [data, mime],
  );
  return <img ref={show} alt={alt} onError={onError} className={className} />;
}
