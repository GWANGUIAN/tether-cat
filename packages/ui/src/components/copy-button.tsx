import { CheckIcon, CopyIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { IconButton } from './icon-button.js';

/** 값을 복사하는 방법입니다. 클립보드는 앱이 다룹니다. */
export interface CopyAction {
  /** 무엇을 복사하는지 넣어 버튼 이름을 만듭니다. 예: "접수번호 복사" */
  getLabel: (target: string) => string;
  copiedLabel: string;
  /** 복사했으면 `true`로 끝냅니다. */
  onCopy: (text: string) => Promise<boolean>;
}

const copiedDuration = 2000;

export function CopyButton({
  target,
  text,
  action,
  className,
}: {
  target: string;
  text: string;
  action: CopyAction;
  className?: string;
}) {
  const [isCopied, setIsCopied] = useState(false);

  useEffect(() => {
    if (!isCopied) return;
    const timer = setTimeout(() => {
      setIsCopied(false);
    }, copiedDuration);
    return () => {
      clearTimeout(timer);
    };
  }, [isCopied]);

  const copy = async () => {
    setIsCopied(await action.onCopy(text));
  };

  return (
    <>
      <IconButton
        size="sm"
        label={action.getLabel(target)}
        icon={isCopied ? <CheckIcon weight="bold" /> : <CopyIcon />}
        className={className}
        onClick={() => void copy()}
      />
      <output className="sr-only">{isCopied && action.copiedLabel}</output>
    </>
  );
}
