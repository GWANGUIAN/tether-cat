import { type CopyAction, CopyButton } from '../copy-button.js';

export interface LoginCodeProps {
  label: string;
  code: string;
  copy: CopyAction;
}

/** 서비스의 로그인 화면에 넣을 코드입니다. 다른 기기에 옮겨 적기 쉽게 크게 보여 줍니다. */
export function LoginCode({ label, code, copy }: LoginCodeProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-md bg-surface px-4 py-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-label text-text-muted">{label}</span>
        <span className="font-mono text-title font-semibold tracking-widest select-text">
          {code}
        </span>
      </div>
      <CopyButton target={label} text={code} action={copy} />
    </div>
  );
}
