import type { ReactNode } from 'react';
import { showsHost } from '../lib/safe-url.js';

/** 링크를 앱의 방식으로 엽니다. 없으면 새 창에서 엽니다. */
export type OpenLink = (url: string) => void;

export function ExternalLink({
  url,
  text,
  onOpenLink,
  children,
}: {
  url: URL;
  /** `children`의 글입니다. 실제 도메인과 같으면 도메인을 따로 붙이지 않습니다. */
  text: string;
  onOpenLink?: OpenLink | undefined;
  children: ReactNode;
}) {
  return (
    <a
      href={url.href}
      target="_blank"
      rel="noopener noreferrer"
      className="focus-ring rounded-xs font-medium text-primary-strong underline decoration-current/40 underline-offset-3 hover:decoration-current"
      {...(onOpenLink && {
        onClick: (event) => {
          event.preventDefault();
          onOpenLink(url.href);
        },
      })}
    >
      {children}
      {!showsHost(text, url) && (
        <span className="ml-1 text-caption font-normal text-text-muted">({url.host})</span>
      )}
    </a>
  );
}
