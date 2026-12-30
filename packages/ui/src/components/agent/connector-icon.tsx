import { PlugsIcon } from '@phosphor-icons/react';
import { cn } from '../../lib/cn.js';

interface IconFile {
  src: string;
  /** 바탕까지 그려진 아이콘입니다. 아니면 둘레에 여백을 둡니다. */
  isFull?: boolean;
}

/**
 * 연동 `id`마다 각 서비스가 배포한 원본입니다. 모양과 색을 바꾸지 않습니다. 받은 곳과 조건은
 * `docs/guides/connectors/README.md`에 있습니다.
 */
const icons = new Map<string, IconFile>([
  [
    'google-gmail',
    { src: new URL('../../../assets/connectors/google-gmail.svg', import.meta.url).href },
  ],
  [
    'google-calendar',
    { src: new URL('../../../assets/connectors/google-calendar.svg', import.meta.url).href },
  ],
  [
    'google-drive',
    { src: new URL('../../../assets/connectors/google-drive.svg', import.meta.url).href },
  ],
  [
    'notion',
    { src: new URL('../../../assets/connectors/notion.png', import.meta.url).href, isFull: true },
  ],
  [
    'slack',
    { src: new URL('../../../assets/connectors/slack.png', import.meta.url).href, isFull: true },
  ],
  [
    'kakaotalk',
    {
      src: new URL('../../../assets/connectors/kakaotalk.png', import.meta.url).href,
      isFull: true,
    },
  ],
  [
    'linear',
    { src: new URL('../../../assets/connectors/linear.svg', import.meta.url).href, isFull: true },
  ],
  ['atlassian', { src: new URL('../../../assets/connectors/atlassian.svg', import.meta.url).href }],
  ['asana', { src: new URL('../../../assets/connectors/asana.png', import.meta.url).href }],
  [
    'todoist',
    { src: new URL('../../../assets/connectors/todoist.svg', import.meta.url).href, isFull: true },
  ],
  [
    'airtable',
    { src: new URL('../../../assets/connectors/airtable.png', import.meta.url).href, isFull: true },
  ],
  [
    'github',
    { src: new URL('../../../assets/connectors/github.svg', import.meta.url).href, isFull: true },
  ],
  ['vercel', { src: new URL('../../../assets/connectors/vercel.svg', import.meta.url).href }],
  [
    'cloudflare',
    {
      src: new URL('../../../assets/connectors/cloudflare.svg', import.meta.url).href,
      isFull: true,
    },
  ],
  ['supabase', { src: new URL('../../../assets/connectors/supabase.svg', import.meta.url).href }],
  ['sentry', { src: new URL('../../../assets/connectors/sentry.svg', import.meta.url).href }],
  [
    'figma',
    { src: new URL('../../../assets/connectors/figma.svg', import.meta.url).href, isFull: true },
  ],
  [
    'canva',
    { src: new URL('../../../assets/connectors/canva.webp', import.meta.url).href, isFull: true },
  ],
  [
    'stripe',
    { src: new URL('../../../assets/connectors/stripe.svg', import.meta.url).href, isFull: true },
  ],
]);

export const hasConnectorIcon = (id: string): boolean => icons.has(id);

export interface ConnectorIconProps {
  id: string;
  size?: 'sm' | 'md';
}

/**
 * 서비스의 공식 아이콘입니다. 어두운 화면에서도 원본의 색 그대로 밝은 바탕에 둡니다. 직접 추가한 연동은
 * 플러그로 보입니다. 옆에 이름을 함께 적습니다.
 */
export function ConnectorIcon({ id, size = 'md' }: ConnectorIconProps) {
  const icon = icons.get(id);
  return (
    <span
      aria-hidden
      className={cn(
        'squircle relative flex shrink-0 items-center justify-center overflow-hidden',
        size === 'md' ? 'size-11 rounded-md' : 'size-6 rounded-sm',
        icon
          ? 'bg-brand-plate after:absolute after:inset-0 after:rounded-[inherit] after:[corner-shape:inherit] after:inset-ring after:inset-ring-line'
          : 'bg-surface-strong text-text-muted',
      )}
    >
      {icon ? (
        <img
          src={icon.src}
          alt=""
          draggable={false}
          className={cn('object-contain', icon.isFull ? 'size-full' : 'size-[64%]')}
        />
      ) : (
        <PlugsIcon weight="fill" className="size-[55%]" />
      )}
    </span>
  );
}
