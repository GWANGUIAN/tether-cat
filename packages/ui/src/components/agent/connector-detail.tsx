import type { ReactNode } from 'react';
import { Badge } from '../badge.js';
import { Banner } from '../banner.js';
import { Spinner } from '../spinner.js';
import { ConnectorIcon } from './connector-icon.js';
import { type TileStatus, tileTones } from './tiles.js';

export interface ConnectorDetailProps {
  id: string;
  status: TileStatus;
  statusLabel: string;
  /** 상태 옆에 보일 짧은 말과 그 뜻입니다. */
  note?: { label: string; description: string } | undefined;
  description?: string | undefined;
  /** 연결한 계정입니다. */
  account?: string | undefined;
  /** 로그인을 기다리는 동안의 안내입니다. */
  waiting?: string | undefined;
  /** 연결하지 못한 이유입니다. */
  problem?: string | undefined;
  /** 연결 시험의 결과입니다. */
  result?: { ok: boolean; message: string } | undefined;
  sections: readonly { title: string; items: readonly string[] }[];
  /** 연결, 시험, 해제 버튼입니다. */
  children: ReactNode;
}

/** 연동 하나의 상태와 권한을 보여 줍니다. 폰의 판과 PC의 창에 함께 씁니다. */
export function ConnectorDetail({
  id,
  status,
  statusLabel,
  note,
  description,
  account,
  waiting,
  problem,
  result,
  sections,
  children,
}: ConnectorDetailProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-start gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <ConnectorIcon id={id} />
          <Badge tone={tileTones[status]} dot>
            {statusLabel}
          </Badge>
          {note && <Badge>{note.label}</Badge>}
          {account !== undefined && (
            <span className="text-label wrap-anywhere text-text-muted">{account}</span>
          )}
        </span>
        {description !== undefined && <p className="text-body">{description}</p>}
        {note && <p className="text-label text-text-muted">{note.description}</p>}
      </div>
      {waiting !== undefined && (
        <output className="flex items-center gap-3 text-label text-text-muted">
          <Spinner size="sm" />
          {waiting}
        </output>
      )}
      {waiting === undefined && problem !== undefined && (
        <Banner tone="accent" role="alert" title={problem} />
      )}
      {result && (
        <output>
          <Banner tone={result.ok ? 'success' : 'accent'} title={result.message} />
        </output>
      )}
      <div className="flex flex-col gap-2">{children}</div>
      {sections
        .filter(({ items }) => items.length > 0)
        .map(({ title, items }) => (
          <section key={title} className="flex flex-col gap-1.5">
            <h3 className="text-label font-semibold">{title}</h3>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-label text-text-muted">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
