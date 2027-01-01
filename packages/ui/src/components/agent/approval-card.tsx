import {
  ClockIcon,
  CreditCardIcon,
  CursorClickIcon,
  IdentificationCardIcon,
  MegaphoneIcon,
  PaperPlaneTiltIcon,
  PencilSimpleIcon,
  PlugsIcon,
  TerminalWindowIcon,
  TrashIcon,
  WarningIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import type { Tone } from '../../lib/variants.js';
import { Button } from '../button.js';
import type { CopyAction } from '../copy-button.js';
import { FactList, type FactItem } from './fact-list.js';
import { RequestCard } from './request-card.js';

export type ApprovalRisk =
  | 'edit'
  | 'command'
  | 'interact'
  | 'send'
  | 'payment'
  | 'delete'
  | 'publish'
  | 'personal'
  | 'change'
  | 'schedule'
  | 'unknown';

/** `checking`은 저장된 요청이 아직 유효한지 PC에 확인하는 중입니다. */
export type ApprovalState =
  'pending' | 'checking' | 'allowing' | 'denying' | 'allowed' | 'denied' | 'cancelled' | 'expired';

export interface ApprovalCardProps {
  risk: ApprovalRisk;
  /** 예: "메일 보내기" */
  riskLabel: string;
  title: string;
  facts?: readonly FactItem[];
  /** 메일 본문이나 명령입니다. 확인하고 승인하도록 줄이거나 접지 않습니다. */
  body?: string | undefined;
  /** `DiffView`처럼 따로 그린 미리보기입니다. */
  children?: ReactNode;
  state: ApprovalState;
  /** 남은 시간이나 결과입니다. 예: "9분 안에 답해 주세요", "승인했습니다" */
  statusText: string;
  /** `allow`에는 "보내기"처럼 일어날 일을 적습니다. */
  labels: { allow: string; deny: string };
  onAllow: () => void;
  onDeny: () => void;
  /** 허용과 거절 말고 고를 수 있는 답입니다. */
  actions?: readonly { label: string; allows?: boolean; onSelect: () => void }[];
  copy?: CopyAction | undefined;
  className?: string;
}

const riskStyle = {
  edit: { Icon: PencilSimpleIcon, tone: 'primary' },
  command: { Icon: TerminalWindowIcon, tone: 'accent' },
  interact: { Icon: CursorClickIcon, tone: 'primary' },
  send: { Icon: PaperPlaneTiltIcon, tone: 'accent' },
  payment: { Icon: CreditCardIcon, tone: 'danger' },
  delete: { Icon: TrashIcon, tone: 'danger' },
  publish: { Icon: MegaphoneIcon, tone: 'accent' },
  personal: { Icon: IdentificationCardIcon, tone: 'accent' },
  change: { Icon: PlugsIcon, tone: 'primary' },
  schedule: { Icon: ClockIcon, tone: 'primary' },
  unknown: { Icon: WarningIcon, tone: 'danger' },
} satisfies Record<ApprovalRisk, { Icon: unknown; tone: Tone }>;

export function ApprovalCard({
  risk,
  riskLabel,
  title,
  facts = [],
  body,
  children,
  state,
  statusText,
  labels,
  onAllow,
  onDeny,
  actions = [],
  copy,
  className,
}: ApprovalCardProps) {
  const { Icon, tone } = riskStyle[risk];
  const isOpen =
    state === 'pending' || state === 'checking' || state === 'allowing' || state === 'denying';
  const isResponding = state === 'allowing' || state === 'denying';
  return (
    <RequestCard
      tone={isOpen ? tone : 'neutral'}
      icon={<Icon weight="fill" />}
      eyebrow={riskLabel}
      title={title}
      statusText={statusText}
      className={className}
      footer={
        isOpen && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              className="flex-1 compact:flex-none"
              loading={state === 'denying'}
              disabled={state === 'checking' || (isResponding && state !== 'denying')}
              onClick={onDeny}
            >
              {labels.deny}
            </Button>
            <Button
              variant={tone === 'danger' ? 'danger' : 'primary'}
              className="flex-1 compact:flex-none"
              loading={state === 'allowing'}
              disabled={state === 'checking' || (isResponding && state !== 'allowing')}
              data-allows
              onClick={onAllow}
            >
              {labels.allow}
            </Button>
            {actions.map(({ label, allows, onSelect }) => (
              <Button
                key={label}
                variant="ghost"
                className="w-full compact:w-auto"
                disabled={state !== 'pending'}
                data-allows={allows}
                onClick={onSelect}
              >
                {label}
              </Button>
            ))}
          </div>
        )
      }
    >
      {facts.length > 0 && <FactList facts={facts} copy={copy} />}
      {body !== undefined && body !== '' && (
        <p
          className={
            risk === 'command'
              ? 'rounded-md bg-surface-strong px-3.5 py-3 font-mono text-caption wrap-anywhere whitespace-pre-wrap'
              : 'rounded-md bg-surface-strong px-3.5 py-3 text-label whitespace-pre-wrap'
          }
        >
          {body}
        </p>
      )}
      {children}
    </RequestCard>
  );
}
